-- Cada bloque falla con una excepción si la protección no funciona.
\set ON_ERROR_STOP on
insert into auth.users values ('aaaaaaaa-0000-4000-8000-000000000001', '{"name":"Ana"}'), ('bbbbbbbb-0000-4000-8000-000000000002', '{}');

do $$ begin
  assert (select count(*) from public.profiles) = 2, 'el perfil no se crea con la cuenta';
  assert not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity), 'hay tablas sin RLS';
  assert not exists (select 1 from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'), 'una visita sin sesión tiene permisos';
  assert not exists (select 1 from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' and not exists (select 1 from pg_policy where polrelid = c.oid)), 'hay tablas sin políticas';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000001', false) \g /dev/null
insert into public.habits (id, user_id, name, start_on) values ('a1000000-0000-4000-8000-000000000001', auth.uid(), 'Leer', '2026-12-01');
insert into public.habit_logs (id, user_id, habit_id, day, value) values ('a2000000-0000-4000-8000-000000000001', auth.uid(), 'a1000000-0000-4000-8000-000000000001', '2026-12-24', 20);
-- Reintento del mismo registro: no debe duplicar.
insert into public.habit_logs (id, user_id, habit_id, day, value) values ('a2000000-0000-4000-8000-000000000001', auth.uid(), 'a1000000-0000-4000-8000-000000000001', '2026-12-24', 20) on conflict (id) do update set value = excluded.value;
insert into public.journals (id, user_id, name) values ('a3000000-0000-4000-8000-000000000001', auth.uid(), 'Personal');
insert into public.journal_entries (id, user_id, journal_id, day) values ('a4000000-0000-4000-8000-000000000001', auth.uid(), 'a3000000-0000-4000-8000-000000000001', '2026-12-24');
insert into storage.objects (bucket_id, name) values ('media', auth.uid() || '/foto.jpg');
do $$ begin
  assert (select count(*) from public.habit_logs) = 1, 'el reintento duplicó el registro';
  update public.journal_entries set title = 'uno', revision = 1;
  begin
    update public.journal_entries set title = 'dos', revision = 1;
    raise exception 'FALLO: se sobrescribió una versión más nueva';
  exception when serialization_failure then null; end;
  assert (select title from public.journal_entries) = 'uno', 'se perdió el primer cambio';
end $$;

select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-4000-8000-000000000002', false) \g /dev/null
do $$
declare t record; n bigint;
begin
  for t in select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname <> 'achievements' loop
    execute format('select count(*) from public.%I where user_id is distinct from auth.uid()', t.relname) into n;
    assert n = 0, 'se ven datos ajenos en ' || t.relname;
  end loop;
  assert (select count(*) from storage.objects) = 0, 'se ven archivos ajenos';
  update public.habits set name = 'robado'; get diagnostics n = row_count; assert n = 0, 'se modificó un hábito ajeno';
  delete from public.habits; get diagnostics n = row_count; assert n = 0, 'se borró un hábito ajeno';
  begin
    insert into public.habits (id, user_id, name, start_on) values (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001', 'x', '2026-12-01');
    raise exception 'FALLO: se creó un hábito a nombre de otra persona';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.habit_logs (id, user_id, habit_id, day, value) values (gen_random_uuid(), auth.uid(), 'a1000000-0000-4000-8000-000000000001', '2026-12-24', 1);
    raise exception 'FALLO: un registro apunta a un hábito ajeno';
  exception when foreign_key_violation then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('media', 'aaaaaaaa-0000-4000-8000-000000000001/x.jpg');
    raise exception 'FALLO: se subió un archivo a la carpeta de otra persona';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.achievements values ('x','x','x','x','x','{}',0);
    raise exception 'FALLO: se modificó el catálogo de logros';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

delete from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000001';
do $$ begin assert (select count(*) from public.habits) = 0 and (select count(*) from public.journal_entries) = 0, 'al borrar la cuenta quedan datos'; end $$;
select 'Base de datos: ' || count(*) || ' tablas, todas las comprobaciones pasaron' from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r';
