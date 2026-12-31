-- Amigos: cada bloque falla con una excepción si alguien puede ver o hacer de más.
\set ON_ERROR_STOP on
insert into auth.users select ('dddddddd-0000-4000-8000-00000000000' || n)::uuid from generate_series(1, 3) n;
create function public.yo(n int) returns void language sql as $$ select set_config('request.jwt.claim.sub', 'dddddddd-0000-4000-8000-00000000000' || n, false) $$;
create function public.p(n int) returns uuid language sql immutable as $$ select ('dddddddd-0000-4000-8000-00000000000' || n)::uuid $$;
do $$ begin assert not has_function_privilege('anon', 'habitos.circle()', 'execute') and not has_function_privilege('authenticated', 'habitos.are_friends(uuid,uuid)', 'execute') and not has_function_privilege('authenticated', 'habitos.who()', 'execute'), 'una función interna quedó abierta'; end $$;
set role authenticated;
do $$
declare c1 text; c2 text; c jsonb; id1 uuid := gen_random_uuid(); id2 uuid := gen_random_uuid();
begin
  perform yo(1); perform habitos.join_friends(' Ana '); c1 := habitos.circle() -> 'me' ->> 'code'; assert c1 ~ '^[A-HJ-NP-Z2-9]{8}$', 'ID con otra forma';
  perform habitos.join_friends('Ana'); assert habitos.circle() -> 'me' ->> 'code' = c1, 'el ID cambió solo'; assert habitos.circle() -> 'me' ->> 'name' = 'Ana', 'nombre';
  perform yo(2); perform habitos.join_friends('Beto'); c2 := habitos.circle() -> 'me' ->> 'code'; perform yo(3); perform habitos.join_friends('Caro');
  begin perform 1 from habitos.people; raise exception 'FALLO: se lee la lista de personas'; exception when insufficient_privilege then null; end;
  begin perform 1 from habitos.notes; raise exception 'FALLO: se leen las notas directamente'; exception when insufficient_privilege then null; end;

  perform yo(1); assert habitos.ask_friend('ZZZZZZZZ') = 'none' and habitos.ask_friend(c1) = 'self', 'ID inexistente o propio';
  assert habitos.ask_friend(c2) = 'sent' and habitos.ask_friend(c2) = 'sent', 'solicitud'; perform habitos.answer_friend(p(2), true); assert habitos.circle() #>> '{friends,0,state}' = 'sent', 'aceptó su propia solicitud';
  begin perform habitos.share_with(p(2), '{}', '{}'); raise exception 'FALLO: compartió sin ser amigos'; exception when raise_exception then if sqlerrm like 'FALLO%' then raise; end if; end;
  begin perform habitos.send_note(id1, p(2), '', 'hola', null); raise exception 'FALLO: escribió sin ser amigos'; exception when raise_exception then if sqlerrm like 'FALLO%' then raise; end if; end;
  perform yo(2); assert habitos.circle() #>> '{friends,0,state}' = 'asks' and habitos.circle() #>> '{friends,0,name}' = 'Ana', 'no llega la solicitud'; perform habitos.answer_friend(p(1), true);
  assert habitos.circle() #>> '{friends,0,state}' = 'friend', 'no se aceptó';

  perform yo(1); perform habitos.share_with(p(2), '{"a":1}', '{"b":2}'); assert habitos.circle() #>> '{friends,0,mine,a}' = '1', 'no recuerda lo elegido';
  perform yo(2); assert habitos.circle() #>> '{friends,0,shares,b}' = '2' and habitos.circle() #> '{friends,0,mine}' = 'null', 'no llega lo compartido o se ve lo elegido';
  perform yo(3); assert habitos.circle() -> 'friends' = '[]' and habitos.circle() -> 'notes' = '[]', 'una tercera persona ve algo';

  perform yo(1); perform habitos.send_note(id1, p(2), 'Secreto', 'texto', now() + interval '1 day'); perform habitos.send_note(id2, p(2), 'Hoy', 'para hoy', now() - interval '9 days'); perform habitos.send_note(id2, p(2), 'Otra', 'cambiada', null);
  perform yo(2); c := habitos.circle() -> 'notes'; assert jsonb_array_length(c) = 2 and c::text not like '%Secreto%' and c::text not like '%texto%', 'se adelanta el contenido';
  begin perform habitos.read_note(id1); raise exception 'FALLO: se abrió antes de tiempo'; exception when raise_exception then if sqlerrm like 'FALLO%' then raise; end if; end;
  assert habitos.read_note(id2) = 'para hoy', 'no se lee la nota de hoy';
  perform yo(3); begin perform habitos.read_note(id2); raise exception 'FALLO: se leyó una nota ajena'; exception when raise_exception then if sqlerrm like 'FALLO%' then raise; end if; end;
  perform habitos.drop_note(id2); perform yo(1); assert habitos.read_note(id1) = 'texto', 'quien la escribió no la lee'; assert not (select bool_or(x ? 'opened' and x -> 'opened' <> 'null') from jsonb_array_elements(habitos.circle() -> 'notes') x), 'se avisa que la leyó';
  perform habitos.drop_note(id2); assert jsonb_array_length(habitos.circle() -> 'notes') = 1, 'no se quitó de su lado'; perform yo(2); assert habitos.read_note(id2) = 'para hoy', 'la borró del otro lado';

  perform habitos.leave_friend(p(1)); c := habitos.circle(); assert c -> 'friends' = '[]' and jsonb_array_length(c -> 'notes') = 1, 'al terminar la amistad queda algo de más';
  perform yo(1); assert habitos.circle() -> 'friends' = '[]' and habitos.circle() -> 'notes' = '[]', 'sigue compartido';
  assert habitos.ask_friend(c2) = 'sent', 'no se puede volver a pedir'; perform yo(2); assert habitos.ask_friend(c1) = 'friend', 'dos solicitudes cruzadas no se aceptan'; assert habitos.circle() #> '{friends,0,shares}' = 'null', 'volvió lo compartido antes';
  perform habitos.join_friends('Beto', true); perform yo(3); assert habitos.ask_friend(c2) = 'none', 'el ID anterior sigue sirviendo';
  for i in 1..29 loop perform habitos.ask_friend('ZZZZZZZZ'); end loop; assert habitos.ask_friend(c1) = 'many', 'se pueden probar códigos sin límite';
end $$;
-- Retos: 1 y 2 son amigos; 3 no conoce a nadie.
do $$
declare r uuid := gen_random_uuid(); r2 uuid := gen_random_uuid(); c jsonb; d date := current_date;
begin
  perform yo(1); begin perform habitos.start_race(r, 'Reto', d, d + 7, 'all', array[p(2), p(3)]); raise exception 'FALLO: retó a quien no es su amigo'; exception when raise_exception then if sqlerrm like 'FALLO%' then raise; end if; end;
  assert habitos.circle() -> 'races' = '[]', 'quedó un reto a medias';
  perform habitos.start_race(r, 'Reto', d, d + 7, 'secreto', array[p(2)]); perform habitos.score_race(r, '{"best":3}');
  perform yo(2); c := habitos.circle() #> '{races,0}'; assert not (c ->> 'joined')::boolean and jsonb_array_length(c -> 'people') = 2 and c::text not like '%best%' and c::text not like '%secreto%', 'se ve de más antes de aceptar';
  perform habitos.score_race(r, '{"best":99}'); perform habitos.join_race(r, 'mio'); c := habitos.circle() #> '{races,0}'; assert c::text like '%"best": 3%' and c::text not like '%99%' and c::text not like '%secreto%', 'no se ve al otro, o se ve lo que eligió';
  perform habitos.score_race(r, '{"best":5}'); perform yo(1); assert (habitos.circle() #> '{races,0}')::text like '%"best": 5%', 'no llega el resultado';
  perform yo(3); assert habitos.circle() -> 'races' = '[]', 'una tercera persona ve el reto'; perform habitos.score_race(r, '{"best":1}');
  begin perform habitos.join_race(r, 'x'); raise exception 'FALLO: entró sin invitación'; exception when raise_exception then if sqlerrm like 'FALLO%' then raise; end if; end;
  begin perform 1 from habitos.racers; raise exception 'FALLO: se leen los retos directamente'; exception when insufficient_privilege then null; end;
  perform yo(2); perform habitos.leave_race(r); assert habitos.circle() -> 'races' = '[]', 'no pudo salir'; perform yo(1); assert jsonb_array_length(habitos.circle() #> '{races,0,people}') = 1, 'sigue en la lista'; perform habitos.leave_race(r); assert habitos.circle() -> 'races' = '[]', 'quedó un reto vacío';
  assert habitos.circle() -> 'races' = '[]'; perform habitos.start_race(r2, 'Otro', d, d + 7, 'all', array[p(2)], 'meta'); assert habitos.circle() #>> '{races,0,kind}' = 'meta', 'no guarda de qué es la competencia'; perform yo(2); perform habitos.join_race(r2, 'all'); perform habitos.leave_friend(p(1)); assert habitos.circle() -> 'races' = '[]', 'sigue en el reto de quien ya no es su amigo';
end $$;
reset role; insert into auth.mfa_factors (user_id, status) values (p(1), 'verified'); set role authenticated;
do $$ begin perform yo(1); begin perform habitos.circle(); raise exception 'FALLO: amigos sin el segundo paso'; exception when insufficient_privilege then null; end; end $$;
reset role; delete from auth.users where id = p(1);
do $$ begin assert not exists (select 1 from habitos.friends) and not exists (select 1 from habitos.notes), 'al borrar la cuenta queda algo'; end $$;
select 'Amigos: todas las comprobaciones pasaron';
