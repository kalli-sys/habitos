-- Lo mínimo de Supabase que necesitan las migraciones, para probarlas en un PostgreSQL normal.
create role anon nologin; create role authenticated nologin;
create schema auth; create schema storage;
grant usage on schema public, auth, storage to anon, authenticated;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant all on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid, status text);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant execute on all functions in schema auth to authenticated;

-- App de familia inventada, para comprobar que Habitos no la toca.
create table public.family_members (family text, user_id uuid, primary key (family, user_id));
create table public.trips (id uuid primary key, family text, title text, starts_on date, ends_on date, place text, lat numeric, lng numeric, updated_at timestamptz default now());
create table public.trip_photos (id uuid primary key default gen_random_uuid(), trip_id uuid references public.trips, bucket text, path text, created_at timestamptz default now());
alter table public.family_members enable row level security; alter table public.trips enable row level security; alter table public.trip_photos enable row level security;
grant select on public.family_members, public.trips, public.trip_photos to authenticated;
create policy m on public.family_members for select to authenticated using (user_id = auth.uid());
create policy t on public.trips for select to authenticated using (family in (select family from public.family_members));
create policy p on public.trip_photos for select to authenticated using (trip_id in (select id from public.trips));
create table public.antes as select c.oid::regclass::text as tabla, c.relacl::text as permisos, (select count(*) from pg_attribute a where a.attrelid = c.oid and attnum > 0) as columnas, (select count(*) from pg_policy p where p.polrelid = c.oid) as politicas, (select count(*) from pg_trigger g where g.tgrelid = c.oid) as disparadores
  from pg_class c where c.relnamespace in ('public'::regnamespace, 'auth'::regnamespace) and c.relkind = 'r';
