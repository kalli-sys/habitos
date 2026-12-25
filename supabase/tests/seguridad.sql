-- Cada bloque falla con una excepción si la protección no funciona.
\set ON_ERROR_STOP on
\set ana 'aaaaaaaa-0000-4000-8000-000000000001'
\set beto 'bbbbbbbb-0000-4000-8000-000000000002'
insert into auth.users values (:'ana'), (:'beto');
insert into public.family_members values ('x', :'ana'), ('x', :'beto'), ('otra', gen_random_uuid());
insert into public.trips (id, family, title, starts_on, ends_on, place) values ('c0000000-0000-4000-8000-000000000001', 'x', 'Oaxaca', '2026-12-12', '2026-12-15', 'Oaxaca'), ('c0000000-0000-4000-8000-000000000002', 'otra', 'Ajeno', '2026-12-12', null, null);
insert into public.trip_photos (trip_id, bucket, path) values ('c0000000-0000-4000-8000-000000000001', 'familia', 'x/1.jpg');

do $$ begin
  assert not exists (select 1 from pg_class where relnamespace = 'habitos'::regnamespace and relkind = 'r' and not relrowsecurity), 'hay tablas sin RLS';
  assert not has_schema_privilege('anon', 'habitos', 'usage'), 'una visita sin sesión puede entrar';
  assert not exists (select 1 from public.antes b join pg_class c on c.oid = b.tabla::regclass where b.permisos is distinct from c.relacl::text
    or columnas <> (select count(*) from pg_attribute a where a.attrelid = c.oid and attnum > 0) or politicas <> (select count(*) from pg_policy p where p.polrelid = c.oid)
    or disparadores <> (select count(*) from pg_trigger g where g.tgrelid = c.oid and not exists (select 1 from pg_constraint k where k.oid = g.tgconstraint and k.connamespace = 'habitos'::regnamespace))), 'la migración cambió tablas de la otra app';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', :'ana', false) \g /dev/null
do $$
declare a bigint; b bigint; n int;
begin
  select seq into a from habitos.push('[{"kind":"entry","id":"e1","data":{"text":"uno"},"base":0}]');
  assert a is not null, 'no se guardó';
  assert not exists (select 1 from habitos.push('[{"kind":"entry","id":"e1","data":{"text":"uno"},"base":0}]')), 'el reintento se tomó como nuevo';
  select seq into b from habitos.push(jsonb_build_array(jsonb_build_object('kind', 'entry', 'id', 'e1', 'data', '{"text":"dos"}'::jsonb, 'base', a)));
  assert b > a, 'el cambio no avanzó';
  assert not exists (select 1 from habitos.push(jsonb_build_array(jsonb_build_object('kind', 'entry', 'id', 'e1', 'data', '{"text":"viejo"}'::jsonb, 'base', a)))), 'se sobrescribió una versión más nueva';
  assert (select data ->> 'text' from habitos.records where id = 'e1') = 'dos', 'se perdió el cambio';
  perform habitos.push('[{"kind":"goal","id":"g1","data":{},"base":0},{"kind":"goal","id":"g2","data":null,"base":0}]');
  assert (select count(*) from habitos.records) = 3 and (select data is null from habitos.records where id = 'g2'), 'falló guardar varios';
  begin perform habitos.push('[{"kind":"otro","id":"x","data":{},"base":0}]'); raise exception 'FALLO: tipo desconocido aceptado'; exception when check_violation then null; end;
  begin perform habitos.push(jsonb_build_array(jsonb_build_object('kind', 'entry', 'id', 'x', 'data', jsonb_build_object('t', repeat('a', 4000001)), 'base', 0))); raise exception 'FALLO: registro enorme aceptado'; exception when check_violation then null; end;
  insert into storage.objects (bucket_id, name) values ('habitos', auth.uid() || '/foto');
  select count(*) into n from habitos.trips; assert (select lat is null and lng is null from habitos.trips), 'un viaje sin punto debe llegar vacío'; assert n = 1, 'se ven viajes de otra familia';
  assert (select photos -> 0 ->> 'path' from habitos.trips) = 'x/1.jpg', 'faltan las fotos del viaje';
end $$;

select set_config('request.jwt.claim.sub', :'beto', false) \g /dev/null
do $$
declare n bigint;
begin
  assert (select count(*) from habitos.records) = 0, 'se ve el diario de otra persona de la familia';
  assert (select count(*) from storage.objects) = 0, 'se ven archivos ajenos';
  assert (select count(*) from habitos.trips) = 1, 'no llega el viaje compartido';
  update habitos.records set data = '{}'; get diagnostics n = row_count; assert n = 0, 'se modificó algo ajeno';
  delete from habitos.records; get diagnostics n = row_count; assert n = 0, 'se borró algo ajeno';
  begin insert into habitos.records (user_id, kind, id, data) values ('aaaaaaaa-0000-4000-8000-000000000001', 'entry', 'z', '{}'); raise exception 'FALLO: se creó algo a nombre de otra persona'; exception when insufficient_privilege then null; end;
  begin insert into storage.objects (bucket_id, name) values ('habitos', 'aaaaaaaa-0000-4000-8000-000000000001/x'); raise exception 'FALLO: se subió un archivo a la carpeta de otra persona'; exception when insufficient_privilege then null; end;
  begin insert into storage.objects (bucket_id, name) values ('familia', 'x/2.jpg'); raise exception 'FALLO: Habitos abrió permisos en el espacio de la otra app'; exception when insufficient_privilege then null; end;
end $$;

-- Con dos pasos activados, una sesión que solo escribió la contraseña no ve nada.
reset role; insert into auth.mfa_factors (user_id, status) values (:'ana', 'verified'); set role authenticated;
select set_config('request.jwt.claim.sub', :'ana', false) \g /dev/null
do $$ begin
  assert (select count(*) from habitos.records) = 0 and (select count(*) from storage.objects) = 0, 'se lee sin el segundo paso';
  perform set_config('request.jwt.claims', '{"aal":"aal2"}', true);
  assert (select count(*) from habitos.records) = 3, 'no se lee con el segundo paso';
end $$;
reset role;

delete from auth.users where id = :'ana';
do $$ begin assert (select count(*) from habitos.records) = 0, 'al borrar la cuenta quedan datos'; end $$;
select 'Base de datos: todas las comprobaciones pasaron';
