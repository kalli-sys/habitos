-- Esquema de Habitos (sección 21.2 de la especificación).
-- Reglas comunes:
--   * El cliente genera los id, así que reintentar un guardado con upsert no duplica registros.
--   * Las relaciones incluyen user_id: una fila no puede apuntar a hábitos, metas, entradas ni archivos de otra persona.
--   * deleted_at es borrado lógico, para poder deshacer y sincronizar eliminaciones.

create type public.habit_kind as enum ('check','quantity','duration','accumulate','abstain','limit','frequency','progressive','reduction');
create type public.goal_kind as enum ('quantity','time','frequency','learning','percent','stages','experience','custom');

-- Cuenta ---------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  avatar_path text,
  time_zone text not null default 'America/Mexico_City'
);
create table public.user_preferences (
  user_id uuid primary key references auth.users on delete cascade,
  theme text not null default 'dark' check (theme in ('dark','light')),
  motion text not null default 'system' check (motion in ('system','reduced')),
  settings jsonb not null default '{}'
);
create table public.user_consents (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  purpose text not null check (purpose in ('ai_processing','ai_journal','ai_handwriting','camera','microphone','location','photos','health','notifications')),
  granted boolean not null, decided_at timestamptz not null default now()
);

-- Hábitos --------------------------------------------------------------
create table public.categories (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 60), icon text, color text, position int not null default 0,
  unique (id, user_id)
);
create table public.habits (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade,
  category_id uuid, name text not null check (char_length(name) between 1 and 80),
  description text not null default '', motivation text not null default '' check (char_length(motivation) <= 500),
  icon text not null default 'check', area text not null default 'habits', kind public.habit_kind not null default 'check',
  unit text not null default '', step numeric not null default 1 check (step > 0),
  start_on date not null, end_on date check (end_on >= start_on), archived boolean not null default false,
  unique (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);
-- Cada cambio de frecuencia es una fila nueva; así el historial conserva la regla que tenía entonces.
create table public.habit_schedules (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, habit_id uuid not null,
  effective_from date not null, rule jsonb not null check (rule->>'type' in ('daily','weekdays','perWeek','perMonth')),
  target numeric not null check (target > 0), ramp jsonb, reminders time[] not null default '{}',
  unique (habit_id, effective_from), foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create table public.habit_logs (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, habit_id uuid not null,
  day date not null, value numeric not null check (value >= 0), logged_at timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual','routine','assistant','widget','health','import')),
  external_id text, note text, deleted_at timestamptz,
  -- Impide importar dos veces la misma actividad desde un dispositivo de salud.
  unique (user_id, source, external_id), unique (id, user_id),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create table public.habit_pauses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, habit_id uuid not null,
  from_day date not null, to_day date not null check (to_day >= from_day), reason text,
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create table public.routines (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade,
  name text not null, icon text, color text, starts_at time, position int not null default 0, deleted_at timestamptz, unique (id, user_id)
);
create table public.routine_habits (
  routine_id uuid not null, habit_id uuid not null, user_id uuid not null references auth.users on delete cascade,
  position int not null default 0, timer_seconds int check (timer_seconds > 0), primary key (routine_id, habit_id),
  foreign key (routine_id, user_id) references public.routines (id, user_id) on delete cascade,
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);

-- Metas ----------------------------------------------------------------
create table public.goals (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, category_id uuid,
  name text not null check (char_length(name) between 1 and 120), description text not null default '', motivation text not null default '',
  icon text, color text, kind public.goal_kind not null default 'quantity', unit text not null default '', target numeric check (target > 0),
  start_on date not null, due_on date check (due_on >= start_on), completed_at timestamptz, deleted_at timestamptz,
  unique (id, user_id), foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);
create table public.goal_habits (
  goal_id uuid not null, habit_id uuid not null, user_id uuid not null references auth.users on delete cascade,
  factor numeric not null default 1 check (factor > 0), primary key (goal_id, habit_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade,
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
create table public.goal_milestones (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, goal_id uuid not null,
  name text not null, position int not null default 0, done_at timestamptz,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create table public.goal_progress (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, goal_id uuid not null,
  day date not null, value numeric not null, note text, deleted_at timestamptz,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create table public.mind_map_nodes (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, map_name text not null default 'Mi mapa',
  parent_id uuid, goal_id uuid, habit_id uuid, label text not null, x real not null default 0, y real not null default 0,
  size real not null default 1, color text, collapsed boolean not null default false, unique (id, user_id),
  foreign key (parent_id, user_id) references public.mind_map_nodes (id, user_id) on delete cascade,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete set null (habit_id)
);
create table public.mind_map_edges (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, source_id uuid not null, target_id uuid not null,
  unique (source_id, target_id), check (source_id <> target_id),
  foreign key (source_id, user_id) references public.mind_map_nodes (id, user_id) on delete cascade,
  foreign key (target_id, user_id) references public.mind_map_nodes (id, user_id) on delete cascade
);

-- Bienestar ------------------------------------------------------------
-- habit_log_id enlaza el registro con el hábito que lo originó, para no contarlo dos veces.
create table public.wellness_logs (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade,
  metric text not null check (metric in ('energy','weight','selfcare','breathing','symptom','steps','distance','heart_rate')),
  day date not null, value numeric, note text, logged_at timestamptz not null default now(), source text not null default 'manual',
  external_id text, deleted_at timestamptz, unique (user_id, source, external_id)
);
create table public.water_logs (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, day date not null, ml int not null check (ml > 0),
  logged_at timestamptz not null default now(), habit_log_id uuid unique,
  source text not null default 'manual', external_id text, deleted_at timestamptz, unique (user_id, source, external_id),
  foreign key (habit_log_id, user_id) references public.habit_logs (id, user_id) on delete set null (habit_log_id)
);
create table public.sleep_logs (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, day date not null,
  slept_at timestamptz, woke_at timestamptz check (woke_at > slept_at), minutes int not null check (minutes between 1 and 1440),
  quality smallint check (quality between 1 and 5), habit_log_id uuid unique,
  source text not null default 'manual', external_id text, deleted_at timestamptz, unique (user_id, source, external_id),
  foreign key (habit_log_id, user_id) references public.habit_logs (id, user_id) on delete set null (habit_log_id)
);
create table public.mood_logs (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, day date not null,
  mood smallint not null check (mood between 1 and 5), emotions text[] not null default '{}', intensity smallint check (intensity between 1 and 10),
  reasons text[] not null default '{}', activities text[] not null default '{}', note text, logged_at timestamptz not null default now(), deleted_at timestamptz
);
create table public.exercise_logs (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, day date not null, activity text not null,
  minutes numeric check (minutes > 0), distance_m numeric check (distance_m >= 0), habit_log_id uuid unique,
  source text not null default 'manual', external_id text, deleted_at timestamptz, unique (user_id, source, external_id),
  foreign key (habit_log_id, user_id) references public.habit_logs (id, user_id) on delete set null (habit_log_id)
);
create table public.meditation_logs (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, day date not null, minutes numeric not null check (minutes > 0),
  habit_log_id uuid unique,
  source text not null default 'manual', external_id text, deleted_at timestamptz, unique (user_id, source, external_id),
  foreign key (habit_log_id, user_id) references public.habit_logs (id, user_id) on delete set null (habit_log_id)
);
create table public.life_wheel (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, day date not null, reflection text, unique (id, user_id)
);
create table public.life_wheel_scores (
  wheel_id uuid not null, user_id uuid not null references auth.users on delete cascade, area text not null,
  score smallint not null check (score between 1 and 10), primary key (wheel_id, area),
  foreign key (wheel_id, user_id) references public.life_wheel (id, user_id) on delete cascade
);

-- Vision Board ---------------------------------------------------------
create table public.attachments (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, path text not null unique,
  mime text not null, bytes bigint not null check (bytes > 0), width int, height int, taken_at timestamptz, deleted_at timestamptz,
  unique (id, user_id), check (path like user_id::text || '/%')
);
create table public.vision_boards (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, name text not null, year int, background jsonb not null default '{}',
  revision int not null default 1, deleted_at timestamptz, unique (id, user_id)
);
create table public.vision_board_items (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, board_id uuid not null, goal_id uuid, attachment_id uuid,
  kind text not null check (kind in ('image','text','quote','note','ink')), content jsonb not null default '{}',
  x real not null, y real not null, width real not null check (width > 0), height real not null check (height > 0), rotation real not null default 0, z int not null default 0,
  achieved_at timestamptz,
  foreign key (board_id, user_id) references public.vision_boards (id, user_id) on delete cascade,
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  foreign key (attachment_id, user_id) references public.attachments (id, user_id) on delete set null (attachment_id)
);

-- Diario ---------------------------------------------------------------
create table public.journal_templates (
  id uuid primary key, user_id uuid references auth.users on delete cascade, -- null: plantilla incluida con la app
  name text not null, paper text not null, config jsonb not null default '{}'
);
create table public.journals (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, name text not null, cover jsonb not null default '{}',
  icon text, color text, template_id uuid references public.journal_templates on delete set null, locked boolean not null default false,
  allow_ai boolean not null default false, position int not null default 0, deleted_at timestamptz, unique (id, user_id)
);
create table public.journal_entries (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, journal_id uuid not null, day date not null,
  title text not null default '', mood smallint check (mood between 1 and 5), revision int not null default 1, deleted_at timestamptz,
  unique (id, user_id), foreign key (journal_id, user_id) references public.journals (id, user_id) on delete cascade
);
create table public.journal_pages (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, entry_id uuid not null, position int not null default 0,
  template_id uuid references public.journal_templates on delete set null, width real not null default 768, height real not null default 1024,
  revision int not null default 1, unique (id, user_id),
  foreign key (entry_id, user_id) references public.journal_entries (id, user_id) on delete cascade
);
create table public.journal_blocks (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, page_id uuid not null, kind text not null,
  content jsonb not null default '{}', position int not null default 0, frame jsonb,
  foreign key (page_id, user_id) references public.journal_pages (id, user_id) on delete cascade
);
create table public.journal_media (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, entry_id uuid not null, attachment_id uuid not null,
  caption text, position int not null default 0,
  foreign key (entry_id, user_id) references public.journal_entries (id, user_id) on delete cascade,
  foreign key (attachment_id, user_id) references public.attachments (id, user_id) on delete cascade
);
create table public.journal_locations (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, entry_id uuid not null, name text not null,
  city text, country text, lat double precision check (lat between -90 and 90), lng double precision check (lng between -180 and 180),
  foreign key (entry_id, user_id) references public.journal_entries (id, user_id) on delete cascade
);
create table public.journal_tags (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, name text not null, unique (id, user_id), unique (user_id, name)
);
create table public.journal_entry_tags (
  entry_id uuid not null, tag_id uuid not null, user_id uuid not null references auth.users on delete cascade, primary key (entry_id, tag_id),
  foreign key (entry_id, user_id) references public.journal_entries (id, user_id) on delete cascade,
  foreign key (tag_id, user_id) references public.journal_tags (id, user_id) on delete cascade
);
create table public.journal_favorites (
  entry_id uuid primary key, user_id uuid not null references auth.users on delete cascade,
  foreign key (entry_id, user_id) references public.journal_entries (id, user_id) on delete cascade
);
create table public.journal_memories (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, kind text not null, title text not null,
  from_day date not null, to_day date not null check (to_day >= from_day), entry_ids uuid[] not null default '{}', hidden boolean not null default false
);
create table public.journal_music (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, entry_id uuid not null, title text not null, artist text, url text,
  foreign key (entry_id, user_id) references public.journal_entries (id, user_id) on delete cascade
);
create table public.journal_drawings (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, page_id uuid not null, native_attachment_id uuid,
  format text not null default 'habitos.ink', format_version int not null default 1, unique (id, user_id),
  foreign key (page_id, user_id) references public.journal_pages (id, user_id) on delete cascade,
  foreign key (native_attachment_id, user_id) references public.attachments (id, user_id) on delete set null (native_attachment_id)
);
-- strokes guarda los puntos, no una imagen: [{tool,color,width,opacity,points:[[x,y,t,presión,altitud,azimut]]}]
create table public.journal_ink_layers (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, drawing_id uuid not null, position int not null default 0,
  strokes jsonb not null default '[]' check (jsonb_typeof(strokes) = 'array'), transform real[] not null default '{1,0,0,1,0,0}', revision int not null default 1,
  foreign key (drawing_id, user_id) references public.journal_drawings (id, user_id) on delete cascade
);
create table public.journal_stickers (
  id uuid primary key, user_id uuid references auth.users on delete cascade, name text not null, path text not null
);
create table public.journal_transcriptions (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, page_id uuid not null, content text not null,
  engine text not null, search tsvector generated always as (to_tsvector('spanish', content)) stored,
  foreign key (page_id, user_id) references public.journal_pages (id, user_id) on delete cascade
);
create table public.journal_versions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, entry_id uuid not null,
  revision int not null, snapshot jsonb not null, device text, unique (entry_id, revision, device),
  foreign key (entry_id, user_id) references public.journal_entries (id, user_id) on delete cascade
);
create table public.pen_presets (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, tool text not null, color text not null,
  width real not null check (width > 0), opacity real not null default 1 check (opacity between 0 and 1), position int not null default 0
);

-- Logros, inicio, avisos e informes --------------------------------------
create table public.achievements (
  id text primary key, name text not null, description text not null, icon text not null, area text not null, rule jsonb not null, position int not null default 0
);
create table public.user_achievements (
  user_id uuid not null references auth.users on delete cascade, achievement_id text not null references public.achievements,
  earned_at timestamptz not null default now(), primary key (user_id, achievement_id)
);
create table public.dashboard_widgets (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, kind text not null, size text not null default 'm' check (size in ('s','m','l')),
  position int not null default 0, config jsonb not null default '{}'
);
create table public.device_widgets (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, device_id text not null, kind text not null,
  config jsonb not null default '{}', hide_private boolean not null default true
);
create table public.notifications (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, kind text not null, habit_id uuid, routine_id uuid,
  at_time time, days smallint[] not null default '{0,1,2,3,4,5,6}', enabled boolean not null default true, hide_content boolean not null default true,
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade,
  foreign key (routine_id, user_id) references public.routines (id, user_id) on delete cascade
);
create table public.reports (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, period text not null,
  from_day date not null, to_day date not null check (to_day >= from_day), content jsonb not null
);
create table public.annual_summaries (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, year int not null, content jsonb not null,
  included text[] not null default '{}', unique (user_id, year)
);
create table public.ai_interactions (
  id uuid primary key, user_id uuid not null references auth.users on delete cascade, action text not null, proposal jsonb not null default '[]',
  status text not null default 'proposed' check (status in ('proposed','confirmed','rejected','undone')), used_private_content boolean not null default false
);

-- Fechas de control, índices y protección ---------------------------------
create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- El cliente envía la revisión que leyó. Si otro dispositivo guardó antes, el cambio se rechaza en vez de sobrescribirlo.
create function public.check_revision() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.revision <> old.revision then
    raise exception 'Otro dispositivo modificó este contenido' using errcode = '40001', hint = 'Conserva ambas versiones y vuelve a leer';
  end if;
  new.revision := old.revision + 1; return new;
end $$;

do $$
declare t record;
begin
  for t in select c.relname as name from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' loop
    execute format('alter table public.%I add column created_at timestamptz not null default now(), add column updated_at timestamptz not null default now()', t.name);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t.name);
    execute format('alter table public.%I enable row level security', t.name);
    execute format('revoke all on public.%I from anon, authenticated', t.name);
    if t.name = 'achievements' then
      execute 'grant select on public.achievements to authenticated';
      execute 'create policy catalogo on public.achievements for select to authenticated using (true)';
      continue;
    end if;
    execute format('create index on public.%I (user_id, updated_at)', t.name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t.name);
    execute format('create policy propias on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t.name);
  end loop;
end $$;
create policy incluidas on public.journal_templates for select to authenticated using (user_id is null);
create policy incluidos on public.journal_stickers for select to authenticated using (user_id is null);

do $$
declare t text;
begin
  foreach t in array array['journal_entries','journal_pages','journal_ink_layers','vision_boards'] loop
    execute format('create trigger revision before update on public.%I for each row execute function public.check_revision()', t);
  end loop;
end $$;

create index on public.habit_logs (user_id, day) where deleted_at is null;
create index on public.journal_entries (user_id, day) where deleted_at is null;
create index on public.journal_transcriptions using gin (search);
-- Índices de las relaciones, para que borrar un padre no recorra la tabla completa.
do $$
declare f record;
begin
  for f in select conrelid::regclass as tbl, (select string_agg(quote_ident(attname), ',' order by k.ord) from unnest(conkey) with ordinality k(n, ord) join pg_attribute a on a.attrelid = conrelid and a.attnum = k.n) as cols
           from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace and conkey[1] <> (select attnum from pg_attribute where attrelid = conrelid and attname = 'user_id' limit 1) loop
    execute format('create index on %s (%s)', f.tbl, f.cols);
  end loop;
end $$;

-- Cuenta nueva: crea perfil y preferencias.
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, display_name) values (new.id, left(coalesce(new.raw_user_meta_data->>'name', ''), 60));
  insert into public.user_preferences (user_id) values (new.id);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

insert into public.achievements (id, name, description, icon, area, rule, position) values
  ('primer-paso','Primer paso','Completar el primer hábito','footprints','habits','{"habits":1}',1),
  ('constancia','Constancia','Racha de 7 días','flame','goals','{"streak":7}',2),
  ('disciplina','Disciplina','Racha de 30 días','shield','habits','{"streak":30}',3),
  ('perseverancia','Perseverancia','Racha de 100 días','mountain','health','{"streak":100}',4),
  ('meta-cumplida','Meta cumplida','Finalizar un objetivo','target','goals','{"goals":1}',5),
  ('equilibrio','Equilibrio','Alcanzar una mejora personal definida','scale','wellness','{"wheel_improvement":1}',6),
  ('lector-constante','Lector constante','Cumplir una meta de lectura','book','learning','{"reading_goal":1}',7),
  ('mente-tranquila','Mente tranquila','Alcanzar una meta de meditación','flower','wellness','{"meditation_goal":1}',8),
  ('escritor','Escritor','Registrar 100 entradas','pen','journal','{"entries":100}',9),
  ('creatividad','Creatividad','Crear páginas manuscritas','brush','journal','{"ink_pages":1}',10),
  ('explorador','Explorador','Registrar recuerdos en diferentes lugares','map','water','{"places":5}',11),
  ('crecimiento','Crecimiento','Completar 1,000 hábitos','sprout','growth','{"habits":1000}',12),
  ('un-ano','Un año de evolución','Completar una revisión anual','calendar','growth','{"annual_review":1}',13);
