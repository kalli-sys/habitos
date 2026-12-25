-- PLANTILLA: conecta los viajes de la app de familia con el Diario. No es una migración todavía.
-- Cambia los nombres de tablas y columnas por los reales cuando exista esa app.
-- `security_invoker` hace que se apliquen los permisos de la app de familia: cada quien recibe solo los viajes que ya puede ver allá.
-- Habitos solo lee. La app de familia no tiene acceso al esquema «habitos» ni ve lo que se escribe en el Diario.
create view habitos.trips with (security_invoker = true) as
select
  t.id::text as id,
  t.title,
  t.starts_on,
  coalesce(t.ends_on, t.starts_on) as ends_on,
  t.place,
  -- El punto en el mapa. Si la app de familia no lo guarda, déjalos vacíos: null::float8.
  t.lat::float8 as lat,
  t.lng::float8 as lng,
  coalesce((select jsonb_agg(jsonb_build_object('bucket', p.bucket, 'path', p.path) order by p.created_at) from public.trip_photos p where p.trip_id = t.id), '[]') as photos,
  t.updated_at
from public.trips t;
revoke all on habitos.trips from public, anon, authenticated;
grant select on habitos.trips to authenticated;
