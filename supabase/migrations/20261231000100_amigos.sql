-- Amigos: un ID para compartir, solicitudes, lo que cada quien decide mostrar y notas entre amigos.
-- Nadie puede leer estas tablas directamente: todo pasa por funciones que revisan quién pregunta. `habitos.records` sigue siendo solo de su dueño;
-- un amigo recibe únicamente la copia que el dispositivo del dueño preparó con lo que eligió.
create table habitos.people (
  user_id uuid primary key references auth.users on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  name text not null default '' check (char_length(name) <= 60),
  tries int not null default 0, tries_day date not null default current_date
);
-- `a` envió la solicitud a `b`.
create table habitos.friends (
  a uuid not null references habitos.people on delete cascade, b uuid not null references habitos.people on delete cascade,
  accepted boolean not null default false, at timestamptz not null default now(),
  primary key (a, b), check (a <> b)
);
create unique index on habitos.friends (least(a, b), greatest(a, b));
create index on habitos.friends (b);
create table habitos.shares (
  owner uuid not null references habitos.people on delete cascade, friend uuid not null references habitos.people on delete cascade,
  choice jsonb not null check (jsonb_typeof(choice) = 'object' and octet_length(choice::text) < 20000),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 60000),
  at timestamptz not null default now(), primary key (owner, friend)
);
create index on habitos.shares (friend);
create table habitos.notes (
  id uuid primary key, sender uuid not null references habitos.people on delete cascade, recipient uuid not null references habitos.people on delete cascade,
  title text not null check (char_length(title) <= 120), body text not null check (char_length(btrim(body)) > 0 and char_length(body) <= 50000),
  opens timestamptz not null, sent timestamptz not null default now(), opened timestamptz,
  gone_from boolean not null default false, gone_to boolean not null default false, check (sender <> recipient)
);
create index on habitos.notes (sender, sent); create index on habitos.notes (recipient, sent);
-- Competencias, de racha o de metas. Cada quien elige qué cuenta para sí (`pick`, que solo ve su dueño) y su dispositivo manda el resultado.
create table habitos.races (
  id uuid primary key, creator uuid not null references habitos.people on delete cascade, name text not null check (char_length(btrim(name)) between 1 and 60),
  kind text not null default 'racha' check (kind in ('racha', 'meta')),
  starts date not null, ends date not null, made timestamptz not null default now(), check (ends > starts and ends <= starts + 366)
);
create table habitos.racers (
  race uuid not null references habitos.races on delete cascade, person uuid not null references habitos.people on delete cascade, joined boolean not null default false,
  pick text check (char_length(pick) <= 80), score jsonb check (score is null or (jsonb_typeof(score) = 'object' and octet_length(score::text) < 500)), primary key (race, person)
);
create index on habitos.racers (person); create index on habitos.races (creator);
alter table habitos.races enable row level security; alter table habitos.racers enable row level security;
revoke all on habitos.races, habitos.racers from public, anon, authenticated;
alter table habitos.people enable row level security; alter table habitos.friends enable row level security;
alter table habitos.shares enable row level security; alter table habitos.notes enable row level security;
revoke all on habitos.people, habitos.friends, habitos.shares, habitos.notes from public, anon, authenticated;

create function habitos.who() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not habitos.verified() then raise exception 'Sin sesión' using errcode = '42501'; end if;
  return auth.uid();
end $$;
-- Ocho caracteres al azar, sin los que se confunden (I, O, 0, 1). Solo se usan bytes totalmente aleatorios del uuid.
create function habitos.new_code() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(r.b, i) & 31) + 1, 1), '') from (select uuid_send(gen_random_uuid()) as b) r, unnest(array[0,1,2,3,4,5,10,11]) i
$$;
create function habitos.are_friends(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from habitos.friends f where f.accepted and ((f.a = x and f.b = y) or (f.a = y and f.b = x)))
$$;

-- Da de alta a quien entra por primera vez y pone al día su nombre. Con `fresh` cambia el ID: el anterior deja de servir.
create function habitos.join_friends(my_name text, fresh boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  for i in 1..5 loop
    begin
      insert into habitos.people as p (user_id, code, name) values (me, habitos.new_code(), left(btrim(coalesce(my_name, '')), 60))
        on conflict (user_id) do update set name = excluded.name, code = case when fresh then excluded.code else p.code end;
      return;
    exception when unique_violation then null; end;
  end loop;
  raise exception 'Inténtalo de nuevo';
end $$;

-- Todo lo que la pantalla de amigos necesita. De una nota ajena que aún no se puede abrir solo se dice de quién es y cuándo se abre.
create function habitos.circle() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  return jsonb_build_object(
    'me', (select jsonb_build_object('code', p.code, 'name', p.name) from habitos.people p where p.user_id = me),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.name, 'state', case when f.accepted then 'friend' when f.a = me then 'sent' else 'asks' end,
        'mine', (select s.choice from habitos.shares s where s.owner = me and s.friend = p.user_id),
        'shares', case when f.accepted then (select s.data from habitos.shares s where s.owner = p.user_id and s.friend = me) end) order by f.at)
      from habitos.friends f join habitos.people p on p.user_id = case when f.a = me then f.b else f.a end where me in (f.a, f.b)), '[]'),
    'notes', coalesce((select jsonb_agg(x.note) from (
      select jsonb_build_object('id', n.id, 'with', p.user_id, 'name', p.name, 'mine', n.sender = me, 'opens', n.opens, 'sent', n.sent, 'ready', n.opens <= now(),
        'title', case when n.sender = me or n.opens <= now() then n.title else '' end, 'opened', case when n.recipient = me then n.opened end) as note
      from habitos.notes n join habitos.people p on p.user_id = case when n.sender = me then n.recipient else n.sender end
      where (n.sender = me and not n.gone_from) or (n.recipient = me and not n.gone_to) order by n.sent desc limit 1000) x), '[]'),
    -- Quien aún no acepta ve quién participa, pero no cómo va cada quien.
    'races', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'kind', r.kind, 'starts', r.starts, 'ends', r.ends, 'by', (select p.name from habitos.people p where p.user_id = r.creator), 'joined', m.joined, 'pick', m.pick,
        'people', (select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.name, 'me', p.user_id = me, 'joined', x.joined, 'score', case when m.joined and x.joined then x.score end) order by p.name) from habitos.racers x join habitos.people p on p.user_id = x.person where x.race = r.id)) order by r.ends desc)
      from habitos.racers m join habitos.races r on r.id = m.race where m.person = me), '[]'));
end $$;

-- Solicitud con el ID de la otra persona. Devuelve qué pasó; el límite diario evita que alguien pruebe códigos.
create function habitos.ask_friend(their_code text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who(); them uuid; n int; f habitos.friends;
begin
  update habitos.people p set tries = case when p.tries_day = current_date then p.tries + 1 else 1 end, tries_day = current_date where p.user_id = me returning p.tries into n;
  if n is null then return 'none'; end if;
  if n > 30 then return 'many'; end if;
  select p.user_id into them from habitos.people p where p.code = their_code;
  if them is null then return 'none'; end if;
  if them = me then return 'self'; end if;
  perform pg_advisory_xact_lock(hashtextextended('amigos/' || least(me, them) || greatest(me, them), 0));
  select * into f from habitos.friends x where (x.a = me and x.b = them) or (x.a = them and x.b = me);
  if f.accepted then return 'already'; end if;
  if f.a = me then return 'sent'; end if;
  if f.a = them then update habitos.friends x set accepted = true, at = now() where x.a = them and x.b = me; return 'friend'; end if;
  if (select count(*) from habitos.friends x where me in (x.a, x.b)) >= 200 then return 'many'; end if;
  insert into habitos.friends (a, b) values (me, them); return 'sent';
end $$;

create function habitos.answer_friend(them uuid, yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  if yes then update habitos.friends f set accepted = true, at = now() where f.a = them and f.b = me and not f.accepted;
  else delete from habitos.friends f where f.a = them and f.b = me and not f.accepted; end if;
end $$;

-- Termina la amistad o cancela la solicitud: se retira lo compartido en los dos sentidos y las notas que nadie ha abierto.
create function habitos.leave_friend(them uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  delete from habitos.friends f where (f.a = me and f.b = them) or (f.a = them and f.b = me);
  delete from habitos.shares s where (s.owner = me and s.friend = them) or (s.owner = them and s.friend = me);
  delete from habitos.notes n where n.opened is null and ((n.sender = me and n.recipient = them) or (n.sender = them and n.recipient = me));
  -- Cada quien sale de los retos que creó el otro.
  delete from habitos.racers x using habitos.races r where r.id = x.race and ((r.creator = me and x.person = them) or (r.creator = them and x.person = me));
end $$;

-- Con `picked` vacío se deja de compartir.
create function habitos.share_with(them uuid, picked jsonb, content jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  if picked is null or picked = 'null'::jsonb then delete from habitos.shares s where s.owner = me and s.friend = them; return; end if;
  perform 1 from habitos.friends f where f.accepted and ((f.a = me and f.b = them) or (f.a = them and f.b = me)) for share;
  if not found then raise exception 'Ya no son amigos' using errcode = 'P0001'; end if;
  insert into habitos.shares as s (owner, friend, choice, data) values (me, them, picked, content) on conflict (owner, friend) do update set choice = excluded.choice, data = excluded.data, at = now();
end $$;

create function habitos.send_note(note uuid, them uuid, note_title text, note_body text, opens_at timestamptz) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  perform 1 from habitos.friends f where f.accepted and ((f.a = me and f.b = them) or (f.a = them and f.b = me)) for share;
  if not found then raise exception 'Ya no son amigos' using errcode = 'P0001'; end if;
  if (select count(*) from habitos.notes n where n.sender = me and n.sent > now() - interval '1 day') >= 50 then raise exception 'Enviaste muchas notas hoy. Inténtalo mañana.' using errcode = 'P0001'; end if;
  insert into habitos.notes (id, sender, recipient, title, body, opens) values (note, me, them, btrim(note_title), btrim(note_body), greatest(coalesce(opens_at, now()), now())) on conflict (id) do nothing;
end $$;

-- El texto solo sale de aquí: para quien la escribió, o para quien la recibe cuando llega su día.
create function habitos.read_note(note uuid) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who(); n habitos.notes;
begin
  select * into n from habitos.notes x where x.id = note and ((x.sender = me and not x.gone_from) or (x.recipient = me and not x.gone_to));
  if n.id is null then raise exception 'Esta nota ya no está' using errcode = 'P0001'; end if;
  if n.recipient = me then
    if n.opens > now() then raise exception 'Todavía no se puede abrir' using errcode = 'P0001'; end if;
    update habitos.notes x set opened = coalesce(x.opened, now()) where x.id = note;
  end if;
  return n.body;
end $$;

-- Quien la envió la retira mientras nadie la abra; después, cada quien la quita solo de su lado.
create function habitos.drop_note(note uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  delete from habitos.notes n where n.id = note and n.sender = me and n.opened is null;
  update habitos.notes n set gone_from = n.gone_from or n.sender = me, gone_to = n.gone_to or n.recipient = me where n.id = note and me in (n.sender, n.recipient);
  delete from habitos.notes n where n.id = note and n.gone_from and n.gone_to;
end $$;

create function habitos.start_race(race_id uuid, race_name text, first_day date, last_day date, my_pick text, invited uuid[], race_kind text default 'racha') returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who(); them uuid;
begin
  if coalesce(cardinality(invited), 0) not between 1 and 20 then raise exception 'Elige de 1 a 20 amigos' using errcode = 'P0001'; end if;
  if first_day not between current_date - 2 and current_date + 2 then raise exception 'Fecha no válida' using errcode = 'P0001'; end if;
  if (select count(*) from habitos.races r where r.creator = me and r.ends >= current_date) >= 20 then raise exception 'Tienes muchos retos activos. Espera a que termine alguno.' using errcode = 'P0001'; end if;
  insert into habitos.races (id, creator, name, kind, starts, ends) values (race_id, me, btrim(race_name), race_kind, first_day, last_day) on conflict (id) do nothing;
  if not found then return; end if;
  insert into habitos.racers (race, person, joined, pick) values (race_id, me, true, my_pick);
  foreach them in array invited loop
    perform 1 from habitos.friends f where f.accepted and ((f.a = me and f.b = them) or (f.a = them and f.b = me)) for share;
    if not found then raise exception 'Solo puedes retar a tus amigos' using errcode = 'P0001'; end if;
    insert into habitos.racers (race, person) values (race_id, them) on conflict do nothing;
  end loop;
end $$;
create function habitos.join_race(race_id uuid, my_pick text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  update habitos.racers x set joined = true, pick = my_pick, score = null from habitos.races r where r.id = x.race and x.race = race_id and x.person = me and not x.joined and r.ends >= current_date - 1;
  if not found then raise exception 'Este reto ya no está disponible' using errcode = 'P0001'; end if;
end $$;
-- Hay dos días de margen para que llegue lo último que cada quien registró.
create function habitos.score_race(race_id uuid, result jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  update habitos.racers x set score = result from habitos.races r where r.id = x.race and x.race = race_id and x.person = me and x.joined and r.ends >= current_date - 2;
end $$;
-- Rechazar, salir o quitar de la lista. El reto se borra cuando ya no queda nadie; si sale quien lo creó, se retiran las invitaciones sin responder.
create function habitos.leave_race(race_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := habitos.who();
begin
  delete from habitos.racers x where x.race = race_id and x.person = me; if not found then return; end if;
  delete from habitos.racers x using habitos.races r where r.id = race_id and x.race = r.id and r.creator = me and not x.joined;
  delete from habitos.races r where r.id = race_id and not exists (select 1 from habitos.racers x where x.race = r.id and x.joined);
end $$;

revoke execute on all functions in schema habitos from public;
grant execute on function habitos.join_friends(text, boolean), habitos.circle(), habitos.ask_friend(text), habitos.answer_friend(uuid, boolean), habitos.leave_friend(uuid),
  habitos.share_with(uuid, jsonb, jsonb), habitos.send_note(uuid, uuid, text, text, timestamptz), habitos.read_note(uuid), habitos.drop_note(uuid),
  habitos.start_race(uuid, text, date, date, text, uuid[], text), habitos.join_race(uuid, text), habitos.score_race(uuid, jsonb), habitos.leave_race(uuid) to authenticated;
