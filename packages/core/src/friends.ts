import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays, dayOf, diffDays, type DayKey } from './dates';
import { CLOUD_SCHEMA } from './cloud-supabase';
import { stable } from './cloud';
import { goalProgress } from './goals';
import { activeDayStreak, consistency, dayIntensity, progressOn, statusOn, streakOf } from './habits';
import { digest } from './obsidian';
import { plainWords } from './quick';
import { logIndex, type AppState, type Store } from './store';

// Lo que cada quien decide mostrar -----------------------------------------------------
/** Nada se comparte hasta que la persona lo enciende, amigo por amigo. El diario, el ánimo y las cartas propias no están entre las opciones. */
export const choiceSchema = z.object({ summary: z.boolean().catch(false), sleep: z.boolean().catch(false), habits: z.array(z.string()).max(100).catch([]), goals: z.array(z.string()).max(100).catch([]) });
export type Choice = z.infer<typeof choiceSchema>;
export const NOTHING: Choice = { summary: false, sleep: false, habits: [], goals: [] };
export const sharesNothing = (c: Choice) => !c.summary && !c.sleep && !c.habits.length && !c.goals.length;
const pct = z.number().min(0).max(100), count = z.number().int().min(0).max(100_000), name = z.string().max(120);
/** Viene de otra persona: se valida todo antes de mostrarlo. */
export const sharedSchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  summary: z.object({ pct: pct.nullable(), streak: count }).optional(), sleep: z.number().min(0).max(24).optional(),
  habits: z.array(z.object({ name, icon: z.string().max(40), pct: pct.nullable(), streak: count, unit: z.enum(['días', 'semanas', 'meses']), /** Los últimos siete días, de 0 a 1; -1 si no tocaba. */ week: z.array(z.number().min(-1).max(1)).length(7) })).max(100),
  goals: z.array(z.object({ name, pct })).max(100),
});
export type Shared = z.infer<typeof sharedSchema>;

const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
/** La copia que recibe un amigo: solo lo elegido y solo resultados, sin registros ni textos. */
export function sharedOf(s: AppState, choice: Choice, today: DayKey): Shared {
  const idx = logIndex(s), active = s.habits.filter((h) => !h.archived), from = addDays(today, -29), nights = s.sleep.filter((n) => n.day > addDays(today, -7) && n.day <= today).map((n) => n.hours);
  const rates = choice.summary ? active.map((h) => consistency(h, idx, from, today, today)) : [], due = rates.reduce((a, r) => a + r.due, 0), done = rates.reduce((a, r) => a + r.done, 0);
  return {
    day: today, ...(choice.summary && { summary: { pct: due ? Math.round((done / due) * 100) : null, streak: activeDayStreak(active, idx, today).current } }), ...(choice.sleep && nights.length > 0 && { sleep: Math.round(mean(nights) * 10) / 10 }),
    habits: active.filter((h) => choice.habits.includes(h.id)).map((h) => { const k = streakOf(h, idx, today); return { name: h.name, icon: h.icon, pct: consistency(h, idx, from, today, today).pct, streak: k.current, unit: k.unit, week: Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => { const st = statusOn(h, idx, d, today); return st === 'completed' ? 1 : st === 'rest' || st === 'paused' || st === 'none' ? -1 : Math.round(progressOn(h, idx, d) * 100) / 100; }) }; }),
    goals: s.goals.filter((g) => choice.goals.includes(g.id)).map((g) => ({ name: g.name, pct: Math.max(0, Math.min(100, goalProgress(g, s.habits, idx, today).pct)) })),
  };
}
/** Todo lo propio, para ponerlo junto a lo del amigo. No sale del dispositivo. */
export const ownShared = (s: AppState, today: DayKey) => sharedOf(s, { summary: true, sleep: true, habits: s.habits.map((h) => h.id), goals: s.goals.map((g) => g.id) }, today);
const norm = (s: string) => plainWords(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Lo propio que se llama igual, si existe. */
export const twin = <T extends { name: string }>(list: T[], x: { name: string }): T | undefined => { const k = norm(x.name); return k ? list.find((y) => norm(y.name) === k) : undefined; };

// Competencias --------------------------------------------------------------------------
/** Qué cuenta para quien participa: cualquier hábito del día, o el identificador de uno suyo. */
export const ANY = 'todos';
export const scoreSchema = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), run: count, best: count });
export type Score = z.infer<typeof scoreSchema>;
export interface Racer { id: string; name: string; me: boolean; joined: boolean; score?: Score }
/** `racha`: más días seguidos. `meta`: cada quien con una meta suya, y cuenta cuánto avanza de lo que le faltaba al entrar. */
export type RaceKind = 'racha' | 'meta';
export interface Race { id: string; name: string; kind: RaceKind; starts: DayKey; ends: DayKey; by: string; joined: boolean; pick?: string; people: Racer[] }
const GOAL = 'meta:';
/** La meta con la que se entra y dónde iba en ese momento, para que nadie empiece con ventaja. */
export const goalPick = (s: AppState, id: string, today: DayKey) => { const g = s.goals.find((x) => x.id === id); return `${GOAL}${id}:${g ? Math.round(Math.min(1, Math.max(0, goalProgress(g, s.habits, logIndex(s), today).ratio)) * 1e4) / 1e4 : 0}`; };
export const pickedGoal = (pick?: string) => (pick?.startsWith(GOAL) ? pick.slice(GOAL.length, pick.lastIndexOf(':')) : undefined);
/** Solo se compite con metas que todavía no se cumplen. */
export const openGoals = (s: AppState, today: DayKey) => { const idx = logIndex(s); return s.goals.filter((g) => !goalProgress(g, s.habits, idx, today).done); };
/** De lo que faltaba al entrar, qué parte ya se avanzó, de 0 a 100. */
function goalScore(s: AppState, pick: string, last: DayKey): Score | null {
  const g = s.goals.find((x) => x.id === pickedGoal(pick)), base = Number(pick.slice(pick.lastIndexOf(':') + 1)) || 0; if (!g) return null;
  // Lo anotado a mano después del final no cuenta.
  const late = Object.entries(g.days ?? {}).reduce((a, [d, n]) => a + (d > last ? n : 0), 0), now = Math.min(1, goalProgress({ ...g, manual: Math.max(0, g.manual - late) }, s.habits, logIndex(s), last).ratio), n = base >= 1 ? 0 : Math.max(0, Math.floor(((now - base) / (1 - base)) * 100 + 1e-6));
  return { day: last, run: n, best: n };
}
/** Días seguidos dentro del reto. Igual que en el resto de la app: descansos, pausas y lo pendiente de hoy no rompen la racha ni la aumentan. null si ese hábito ya no existe. */
export function raceScore(s: AppState, pick: string, r: Pick<Race, 'starts' | 'ends'>, today: DayKey): Score | null {
  if (pickedGoal(pick)) return goalScore(s, pick, r.ends < today ? r.ends : today);
  const idx = logIndex(s), h = s.habits.find((x) => x.id === pick), active = s.habits.filter((x) => !x.archived), last = r.ends < today ? r.ends : today; if (pick !== ANY && !h) return null;
  let run = 0, best = 0;
  for (let d = r.starts; d <= last; d = addDays(d, 1)) {
    const st = h ? statusOn(h, idx, d, today) : null, v = h ? (st === 'completed' ? 1 : st === 'missed' || st === 'partial' ? 0 : null) : dayIntensity(active, idx, d, today);
    if (v) best = Math.max(best, ++run); else if (v === 0 && d !== today) run = 0;
  }
  return { day: last, run, best };
}
/** Lo propio, al momento: no espera a que el servidor lo devuelva. */
export const withMine = (list: Race[], s: AppState, today: DayKey): Race[] => list.map((r) => { const mine = r.joined && r.pick && r.ends >= today ? raceScore(s, r.pick, r, today) : null; return mine ? { ...r, people: r.people.map((p) => (p.me ? { ...p, score: mine } : p)) } : r; });
/** La competencia en marcha en la que está esta meta. */
export const raceOfGoal = (list: Race[], id: string, today: DayKey) => list.find((r) => r.joined && r.ends >= today && pickedGoal(r.pick) === id);
/** De la mejor racha a la menor; con el mismo resultado se comparte el lugar. */
export function standings(r: Race): (Racer & { place: number })[] {
  const list = r.people.filter((p) => p.joined).sort((a, b) => (b.score?.best ?? 0) - (a.score?.best ?? 0) || (b.score?.run ?? 0) - (a.score?.run ?? 0) || a.name.localeCompare(b.name, 'es'));
  return list.map((p) => ({ ...p, place: 1 + list.filter((x) => (x.score?.best ?? 0) > (p.score?.best ?? 0)).length }));
}
export const raceOver = (r: Pick<Race, 'ends'>, today: DayKey) => r.ends < today;
const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
export const raceTime = (r: Pick<Race, 'ends'>, today: DayKey) => (raceOver(r, today) ? 'Terminó' : r.ends === today ? 'Termina hoy' : diffDays(r.ends, today) === 1 ? 'Falta un día' : `Faltan ${diffDays(r.ends, today)} días`);
/** Cuánto lleva alguien, con su unidad. */
export const raceAmount = (r: Pick<Race, 'kind'>, n: number) => (r.kind === 'meta' ? `${n}%` : days(n));
/** Una línea sobre cómo va. Habla de quien va adelante, nunca de quien va atrás. */
export function raceText(r: Race, today: DayKey): string {
  const all = standings(r), first = all.filter((p) => p.place === 1), best = first[0]?.score?.best ?? 0, over = raceOver(r, today), names = (l: Racer[]) => l.map((p) => (p.me ? 'tú' : p.name)).join(' y ');
  if (!best && r.kind === 'meta') return over ? 'Terminó sin avances' : 'Todavía nadie avanza';
  if (!best) return over ? 'Terminó sin rachas registradas' : 'Todavía nadie empieza su racha';
  if (first.length === all.length && all.length > 1) return `Empate, con ${raceAmount(r, best)}`;
  if (first.length > 2) return `${first.length} personas comparten el primer lugar, con ${raceAmount(r, best)}`;
  if (first.length === 2) return `${over ? 'Ganaron' : 'Van adelante'} ${names(first)}, con ${raceAmount(r, best)}`;
  return first[0]!.me ? `${over ? 'Ganaste' : 'Vas adelante'}, con ${raceAmount(r, best)}` : `${over ? 'Ganó' : 'Va adelante'} ${first[0]!.name}, con ${raceAmount(r, best)}`;
}
/** Primero las invitaciones, luego los que siguen y al final los terminados. */
export const racesOf = (list: Race[], today: DayKey) => { const rank = (r: Race) => (raceOver(r, today) ? 2 : r.joined ? 1 : 0); return list.filter((r) => r.joined || !raceOver(r, today)).sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? (a.ends < b.ends ? 1 : -1) : a.ends < b.ends ? -1 : 1)); };
export const raceInvites = (list: Race[], today: DayKey) => list.filter((r) => !r.joined && !raceOver(r, today));
export const GOAL_SPANS = [{ label: '1 mes', days: 30 }, { label: '3 meses', days: 90 }, { label: '6 meses', days: 180 }, { label: '1 año', days: 365 }];
export const RACE_SPANS = [{ label: '1 semana', days: 7 }, { label: '2 semanas', days: 14 }, { label: '1 mes', days: 30 }, { label: '3 meses', days: 90 }];

// ID ------------------------------------------------------------------------------------
/** Como se muestra: K7MP-2QXR. */
export const showCode = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);
/** Lo que la persona escribió o pegó, ya limpio; null si no puede ser un ID. */
export function readCode(text: string): string | null { const all = text.toUpperCase().match(/(?<![A-Z0-9])[A-HJ-NP-Z2-9]{4}[-\s]?[A-HJ-NP-Z2-9]{4}(?![A-Z0-9])/g), c = all?.at(-1)?.replace(/[-\s]/g, ''); return c?.length === 8 ? c : null; }
export const inviteText = (code: string) => `Agrégame en Habitos. Mi ID es ${showCode(code)}`;

// Lo que entrega el servidor --------------------------------------------------------------
export interface Friend { id: string; name: string; state: 'friend' | 'sent' | 'asks'; mine: Choice; shares?: Shared }
/** `title` llega vacío mientras no se pueda abrir. El texto se pide aparte. */
export interface FriendNote { id: string; with: string; name: string; mine: boolean; title: string; opens: string; sent: string; ready: boolean; opened?: string }
export interface Circle { me: { code: string; name: string } | null; friends: Friend[]; notes: FriendNote[]; races: Race[] }
export type AskResult = 'sent' | 'friend' | 'already' | 'self' | 'none' | 'many';
export const askText: Record<AskResult, string> = { sent: 'Solicitud enviada. Cuando la acepte aparecerá aquí.', friend: 'Ya son amigos.', already: 'Ya son amigos.', self: 'Ese es tu propio ID.', none: 'No encontramos ese ID. Revisa que esté completo.', many: 'Hiciste muchos intentos hoy. Prueba de nuevo mañana.' };
export interface FriendApi {
  join(name: string, fresh?: boolean): Promise<void>;
  circle(): Promise<unknown>;
  ask(code: string): Promise<AskResult>;
  answer(id: string, yes: boolean): Promise<void>;
  leave(id: string): Promise<void>;
  share(id: string, choice: Choice | null, data: Shared | null): Promise<void>;
  /** Sin `opens`, se puede abrir en cuanto llega. */
  send(n: { id: string; to: string; title: string; text: string; opens?: string }): Promise<void>;
  read(id: string): Promise<string>;
  drop(id: string): Promise<void>;
  race(r: { id: string; name: string; kind: RaceKind; starts: DayKey; ends: DayKey; pick: string; people: string[] }): Promise<void>;
  joinRace(id: string, pick: string): Promise<void>;
  score(id: string, s: Score): Promise<void>;
  leaveRace(id: string): Promise<void>;
}
const circleSchema = z.object({
  me: z.object({ code: z.string().max(20), name: z.string().max(60) }).nullable(),
  friends: z.array(z.object({ id: z.string(), name: z.string().max(60), state: z.enum(['friend', 'sent', 'asks']), mine: choiceSchema.nullish().catch(null), shares: sharedSchema.nullish().catch(null) })),
  notes: z.array(z.object({ id: z.string(), with: z.string(), name: z.string().max(60), mine: z.boolean(), title: z.string().max(120), opens: z.string(), sent: z.string(), ready: z.boolean(), opened: z.string().nullish() })),
  races: z.array(z.object({ id: z.string(), name: z.string().max(60), kind: z.enum(['racha', 'meta']).default('racha'), starts: z.string(), ends: z.string(), by: z.string().max(60), joined: z.boolean(), pick: z.string().nullish(), people: z.array(z.object({ id: z.string(), name: z.string().max(60), me: z.boolean(), joined: z.boolean(), score: scoreSchema.nullish().catch(null) })) })).default([]),
});
export const readCircle = (v: unknown): Circle => { const c = circleSchema.parse(v), who = (n: string) => n.trim() || 'Sin nombre'; return { me: c.me, friends: c.friends.map((f) => ({ ...f, name: who(f.name), mine: f.mine ?? NOTHING, shares: f.shares ?? undefined })), notes: c.notes.map((n) => ({ ...n, name: who(n.name), opened: n.opened ?? undefined })), races: c.races.map((r) => ({ ...r, by: who(r.by), pick: r.pick ?? undefined, people: r.people.map((p) => ({ ...p, name: who(p.name), score: p.score ?? undefined })) })) }; };

export function supabaseFriends(sb: SupabaseClient): FriendApi {
  const db = sb.schema(CLOUD_SCHEMA);
  async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error, status } = await db.rpc(fn, args).retry(false); if (!error) return data as T;
    // Estos avisos los escribe nuestra migración, en español.
    if (error.code === 'P0001') throw new Error(error.message);
    if (status === 401 || error.code === '42501') throw new Error('Tu sesión venció. Entra de nuevo.');
    throw new Error('No se pudo completar. Revisa tu conexión y vuelve a intentarlo.');
  }
  return {
    join: (my_name, fresh = false) => call('join_friends', { my_name, fresh }), circle: () => call('circle'), ask: (their_code) => call('ask_friend', { their_code }), answer: (them, yes) => call('answer_friend', { them, yes }), leave: (them) => call('leave_friend', { them }),
    share: (them, picked, content) => call('share_with', { them, picked, content }), send: (n) => call('send_note', { note: n.id, them: n.to, note_title: n.title, note_body: n.text, opens_at: n.opens ?? null }), read: (note) => call('read_note', { note }), drop: (note) => call('drop_note', { note }),
    race: (r) => call('start_race', { race_id: r.id, race_name: r.name, first_day: r.starts, last_day: r.ends, my_pick: r.pick, invited: r.people, race_kind: r.kind }), joinRace: (race_id, my_pick) => call('join_race', { race_id, my_pick }), score: (race_id, result) => call('score_race', { race_id, result }), leaveRace: (race_id) => call('leave_race', { race_id }),
  };
}

// Enlace con la pantalla ------------------------------------------------------------------
/** Medianoche de ese día donde está quien escribe. */
export const opensAt = (d: DayKey) => { const [y, m, n] = d.split('-').map(Number) as [number, number, number]; return new Date(y, m - 1, n).toISOString(); };
export const noteDay = (n: Pick<FriendNote, 'opens'>) => dayOf(new Date(n.opens));
/** Recibidas: primero las que se pueden abrir y no se han leído, luego las que esperan y al final las leídas. */
export function notesIn(list: FriendNote[]): FriendNote[] { const rank = (n: FriendNote) => (n.opened ? 2 : n.ready ? 0 : 1); return list.filter((n) => !n.mine).sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? (a.opens < b.opens ? -1 : 1) : a.sent < b.sent ? 1 : -1)); }
export interface FriendStatus { on: boolean; busy: boolean; circle: Circle | null; error?: string }
/** `safe` es falso mientras los datos de aquí no sean, completos, los de esta cuenta: entonces no se manda nada a los amigos. */
export function createFriendLink(store: Store, kv: { get(k: string): string | null; set(k: string, v: string): void }, o: { now?: () => Date; safe?: () => boolean; wait?: number } = {}) {
  const KEY = 'habitos.amigos', subs = new Set<() => void>(), today = () => dayOf((o.now ?? (() => new Date()))()), off: FriendStatus = { on: false, busy: false, circle: null };
  let status = off, api: FriendApi | null = null, owner = '', turn = 0, timer: ReturnType<typeof setTimeout> | undefined, sent: Record<string, string> = {}, line: Promise<unknown> = Promise.resolve();
  const set = (p: Partial<FriendStatus>) => { status = { ...status, ...p }; subs.forEach((f) => f()); };
  const keep = () => kv.set(KEY, JSON.stringify({ owner, circle: status.circle, sent }));
  /** De una en una: así una respuesta vieja no pisa a una nueva. */
  function queue<T>(f: (a: FriendApi, live: () => boolean) => Promise<T>): Promise<T> {
    const mine = turn, run = line.then(async () => { const a = api; if (!a || mine !== turn) throw new Error('Entra a tu cuenta para usar Amigos.'); set({ busy: true }); try { return await f(a, () => mine === turn); } finally { if (mine === turn) set({ busy: false }); } });
    line = run.catch(() => {}); return run;
  }
  async function load(a: FriendApi, live: () => boolean): Promise<void> { const c = readCircle(await a.circle()); if (live()) { set({ circle: c, error: undefined }); keep(); } }
  /** Pone al día lo que cada amigo puede ver, solo si cambió. */
  async function publish(a: FriendApi, live: () => boolean): Promise<void> {
    if (o.safe && !o.safe()) return;
    for (const f of status.circle?.friends ?? []) {
      if (f.state !== 'friend' || sharesNothing(f.mine)) continue;
      const data = sharedOf(store.getState(), f.mine, today()), print = digest(stable(data)); if (sent[f.id] === print) continue;
      await a.share(f.id, f.mine, data); if (!live()) return; sent[f.id] = print; keep();
    }
    let moved = false;
    for (const r of status.circle?.races ?? []) {
      if (!r.joined || !r.pick || diffDays(today(), r.ends) > 1) continue;
      const score = raceScore(store.getState(), r.pick, r, today()), had = r.people.find((p) => p.me)?.score; if (!score || (had && had.run === score.run && had.best === score.best && had.day === score.day)) continue;
      await a.score(r.id, score); if (!live()) return; moved = true;
    }
    if (moved) await load(a, live);
  }
  const act = <T,>(f: (a: FriendApi) => Promise<T>) => queue(async (a, live) => { const r = await f(a); try { await load(a, live); } catch { /* lo pedido sí se hizo; la lista se pone al día después */ } return r; });
  const refresh = () => (api ? queue(async (a, live) => { try { const name = store.getState().settings.name; if (!status.circle?.me || status.circle.me.name !== name.trim()) await a.join(name); await load(a, live); await publish(a, live); } catch (x) { if (live()) set({ error: (x as Error).message }); } }).catch(() => {}) : Promise.resolve());
  const later = () => { clearTimeout(timer); if (api) timer = setTimeout(() => void refresh(), o.wait ?? 15_000); };
  let last = store.getState(); store.subscribe(() => { const s = store.getState(); if (s !== last) { last = s; later(); } });
  return {
    get status() { return status; }, subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }, refresh,
    async start(a: FriendApi, user: string) {
      if (!api || owner !== user) {
        turn++; api = a; owner = user; sent = {}; let circle: Circle | null = null;
        try { const m = JSON.parse(kv.get(KEY) ?? 'null') as { owner: string; circle: unknown; sent: Record<string, string> } | null; if (m?.owner === user) { circle = readCircle(m.circle); sent = m.sent ?? {}; } } catch { /* se pide de nuevo */ }
        set({ ...off, on: true, circle });
      }
      await refresh();
    },
    stop() { turn++; clearTimeout(timer); api = null; owner = ''; set(off); },
    /** Al quitar los datos de este dispositivo. */
    forget() { this.stop(); kv.set(KEY, 'null'); },
    ask: (code: string) => act((a) => a.ask(code)), answer: (id: string, yes: boolean) => act((a) => a.answer(id, yes)), newCode: () => act((a) => a.join(store.getState().settings.name, true)),
    leave: (id: string) => act(async (a) => { await a.leave(id); delete sent[id]; }),
    share: (id: string, c: Choice) => { if (o.safe && !o.safe() && !sharesNothing(c)) return Promise.reject(new Error('Espera a que termine de sincronizarse tu cuenta.')); return act(async (a) => { const none = sharesNothing(c), data = none ? null : sharedOf(store.getState(), c, today()); await a.share(id, none ? null : c, data); if (data) sent[id] = digest(stable(data)); else delete sent[id]; }); },
    send: (n: Parameters<FriendApi['send']>[0]) => act((a) => a.send(n)), read: (id: string) => act((a) => a.read(id)), drop: (id: string) => act((a) => a.drop(id)),
    race: async (r: Parameters<FriendApi['race']>[0]) => { await act((a) => a.race(r)); await refresh(); }, joinRace: async (id: string, pick: string) => { await act((a) => a.joinRace(id, pick)); await refresh(); }, leaveRace: (id: string) => act((a) => a.leaveRace(id)),
  };
}
export type FriendLink = ReturnType<typeof createFriendLink>;
