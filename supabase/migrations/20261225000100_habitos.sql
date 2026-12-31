-- Habitos comparte proyecto con otras apps: todo vive en su propio esquema y en su propio espacio de archivos.
-- No cambia tablas, permisos ni cuentas de nadie más. Para usarlo hay que exponer «habitos» en la API del proyecto.
create schema habitos;
revoke all on schema habitos from public;
grant usage on schema habitos to authenticated;

-- Quien activó la verificación en dos pasos debe haberla completado también para leer sus datos.
create function habitos.verified() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;
revoke execute on function habitos.verified() from public;
grant execute on function habitos.verified() to authenticated;

-- Un registro por hábito, entrada, meta, etcétera. La app valida `data` al recibirlo; null significa eliminado.
create sequence habitos.changes;
create table habitos.records (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('habit','log','sleep','checkin','entry','wheel','goal','node','routine','board','trip','notebook','paper','letter','pref')),
  id text not null check (char_length(id) between 1 and 80),
  data jsonb check (data is null or (jsonb_typeof(data) in ('object', 'array') and octet_length(data::text) < 4000000)),
  seq bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
create index on habitos.records (user_id, seq);

-- `seq` ordena los cambios de una cuenta. El candado evita que uno anterior aparezca después de uno posterior y otro dispositivo se lo salte.
create function habitos.stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('habitos/' || new.user_id::text, 0));
  new.seq := nextval('habitos.changes'); new.updated_at := now();
  return new;
end $$;
create trigger stamp before insert or update on habitos.records for each row execute function habitos.stamp();

alter table habitos.records enable row level security;
revoke all on habitos.records from public, anon, authenticated;
grant select, insert, update, delete on habitos.records to authenticated;
grant usage on sequence habitos.changes to authenticated;
create policy propios on habitos.records for all to authenticated
  using ((select auth.uid()) = user_id and (select habitos.verified()))
  with check ((select auth.uid()) = user_id and (select habitos.verified()));

-- Guarda solo si nadie cambió el registro desde la versión `base`. Devuelve los aceptados; repetir la llamada no duplica nada.
create function habitos.push(items jsonb) returns table (kind text, id text, seq bigint) language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare i record; s bigint;
begin
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 500 then raise exception 'Lista no válida' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('habitos/' || auth.uid()::text, 0));
  for i in select x ->> 'kind' as kind, x ->> 'id' as id, nullif(x -> 'data', 'null'::jsonb) as data, coalesce((x ->> 'base')::bigint, 0) as base from jsonb_array_elements(items) x loop
    s := null;
    if i.base = 0 then
      insert into habitos.records as r (kind, id, data, seq) values (i.kind, i.id, i.data, 0) on conflict do nothing returning r.seq into s;
    else
      update habitos.records as r set data = i.data where r.user_id = auth.uid() and r.kind = i.kind and r.id = i.id and r.seq = i.base returning r.seq into s;
    end if;
    if s is not null then return query select i.kind, i.id, s; end if;
  end loop;
end $$;
revoke execute on function habitos.push(jsonb), habitos.stamp() from public;
grant execute on function habitos.push(jsonb) to authenticated;

-- Fotos, audios y archivos: privados, cada persona solo en su carpeta. Se abren con direcciones temporales.
insert into storage.buckets (id, name, public, file_size_limit) values ('habitos', 'habitos', false, 52428800);
create policy "habitos: solo lo propio" on storage.objects for all to authenticated
  using (bucket_id = 'habitos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select habitos.verified()))
  with check (bucket_id = 'habitos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select habitos.verified()));
