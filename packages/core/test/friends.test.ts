import { describe, expect, it } from 'vitest';
import { createFriendLink, createStore, emptyState, ANY, noteDay, NOTHING, raceScore, raceText, racesOf, standings, type Race, notesIn, opensAt, ownShared, readCircle, readCode, sampleState, sharedOf, sharedSchema, showCode, twin, goalPick, openGoals, pickedGoal, raceOfGoal, withMine, type FriendApi } from '../src';
import { demoFriends } from '../src/friends-demo';

const box = () => { const m = new Map<string, string>(); return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) }; };
const today = '2026-12-31', now = () => new Date(2026, 11, 31, 12), full = sampleState(today);
const open = (safe = () => true) => { const kv = box(), store = createStore(box(), { uuid: () => crypto.randomUUID(), now, initial: () => full }), calls: unknown[][] = [], demo = demoFriends(kv, 'x', now), api: FriendApi = { ...demo, share: async (...a) => { calls.push(a); await demo.share(...a); } }; return { kv, store, calls, api, link: createFriendLink(store, kv, { now, safe, wait: 1 }) }; };

describe('amigos', () => {
  it('comparte solo lo elegido y nada de texto', () => {
    expect(sharedOf(full, NOTHING, today)).toEqual({ day: today, habits: [], goals: [] });
    const h = full.habits[0]!, s = sharedOf(full, { ...NOTHING, habits: [h.id] }, today); expect(s.habits.map((x) => x.name)).toEqual([h.name]); expect(s.habits[0]!.week).toHaveLength(7); expect(JSON.stringify(s)).not.toContain(h.id); expect(s.summary).toBeUndefined();
    const all = ownShared(full, today); expect(sharedSchema.parse(all)).toEqual(all); expect(JSON.stringify(all)).not.toMatch(/mood|motivation|text/); expect(sharedSchema.safeParse(ownShared(emptyState(), today)).success).toBe(true);
  });
  it('lee un ID escrito o pegado de cualquier forma', () => {
    for (const t of ['K7MP-2QXR', ' k7mp2qxr ', 'k7mp 2qxr', 'Agrégame en Habitos. Mi ID es K7MP-2QXR']) expect(readCode(t)).toBe('K7MP2QXR'); for (const t of ['', 'K7MP', 'K7MP-2QX0', 'hola', 'K7MP2QXRZ']) expect(readCode(t)).toBeNull(); expect(showCode('K7MP2QXR')).toBe('K7MP-2QXR');
  });
  it('descarta lo que un amigo mande mal formado sin perder la lista', () => {
    const c = readCircle({ me: null, friends: [{ id: 'a', name: '', state: 'friend', mine: { summary: 'sí' }, shares: { day: 'x', habits: 3 } }], notes: [] }); expect(c.friends[0]).toMatchObject({ name: 'Sin nombre', shares: undefined, mine: NOTHING });
  });
  it('compara por nombre sin importar acentos', () => { expect(twin([{ name: 'Meditación' }], { name: 'meditacion' })).toBeTruthy(); expect(twin([{ name: '🙂' }], { name: '🎈' })).toBeUndefined(); });
  it('pone al día lo compartido solo cuando cambia y nunca sin permiso', async () => {
    const { link, api, store, calls } = open(); await link.start(api, 'yo'); const sofia = link.status.circle!.friends[0]!; expect(calls).toHaveLength(0);
    await link.share(sofia.id, { ...NOTHING, habits: [full.habits[0]!.id] }); expect(calls).toHaveLength(1); expect(link.status.circle!.friends[0]!.mine.habits).toHaveLength(1);
    await link.refresh(); expect(calls).toHaveLength(1); store.setDay(full.habits[0]!.id, today, null); await link.refresh(); expect(calls).toHaveLength(2);
    await link.share(sofia.id, NOTHING); expect(calls[2]).toEqual([sofia.id, null, null]); store.setDay(full.habits[0]!.id, today, 20); await link.refresh(); expect(calls).toHaveLength(3); link.stop();
  });
  it('no manda datos de otra cuenta ni a medio sincronizar', async () => {
    let ok = true; const { link, api, store, calls } = open(() => ok); await link.start(api, 'yo'); const id = link.status.circle!.friends[0]!.id; await link.share(id, { ...NOTHING, summary: true }); ok = false;
    store.replace(emptyState()); await link.refresh(); expect(calls).toHaveLength(1); await expect(link.share(id, { ...NOTHING, sleep: true })).rejects.toThrow('sincronizarse'); link.stop(); await expect(link.ask('ABCDEFGH')).rejects.toThrow('cuenta');
  });
  it('la racha del reto cuenta solo sus días y respeta descansos y lo pendiente', () => {
    const store = createStore(box(), { uuid: () => crypto.randomUUID(), now, initial: emptyState }), base = full.habits.find((h) => h.name === 'Leer')!, h = { ...base, start: '2026-12-01', schedules: [{ ...base.schedules[0]!, from: '2026-12-01', rule: { type: 'weekdays' as const, days: [0, 1, 2, 3, 4] } }], pauses: [{ from: '2026-12-22', to: '2026-12-22' }] }; store.saveHabit(h);
    const r = { starts: '2026-12-17', ends: '2027-01-15' }, mark = (...d: number[]) => d.forEach((x) => store.setDay(h.id, `2026-12-${x}`, 99)), score = (p = h.id) => raceScore(store.getState(), p, r, today);
    mark(14, 15, 16); expect(score()).toMatchObject({ run: 0, best: 0 }); mark(17, 18, 21, 23, 24, 25); expect(score()).toMatchObject({ run: 0, best: 6 }); mark(28, 29, 30); expect(score()).toEqual({ day: today, run: 9, best: 9 }); mark(31); expect(score()).toMatchObject({ run: 10 }); expect(score(ANY)).toMatchObject({ best: 10 }); expect(score('otro')).toBeNull();
    expect(raceScore(store.getState(), h.id, { starts: '2026-12-17', ends: '2026-12-18' }, today)).toEqual({ day: '2026-12-18', run: 2, best: 2 });
  });
  it('ordena, empata y nunca señala a quien va atrás', () => {
    const p = (name: string, best: number, me = false) => ({ id: name, name, me, joined: true, score: { day: today, run: best, best } }), r = (...people: Race['people']): Race => ({ id: 'r', kind: 'racha', name: 'R', starts: '2026-12-20', ends: '2027-01-02', by: 'Ana', joined: true, people });
    expect(standings(r(p('A', 3), p('B', 5), p('C', 3), { ...p('D', 9), joined: false })).map((x) => [x.name, x.place])).toEqual([['B', 1], ['A', 2], ['C', 2]]);
    expect(raceText(r(p('Yo', 5, true), p('B', 2)), today)).toBe('Vas adelante, con 5 días'); expect(raceText(r(p('Yo', 1, true), p('B', 2)), today)).toBe('Va adelante B, con 2 días'); expect(raceText(r(p('Yo', 1, true), p('B', 1)), '2027-01-03')).toBe('Empate, con 1 día'); expect(raceText(r(p('Yo', 0, true), p('B', 0)), today)).toContain('nadie');
    expect(racesOf([{ ...r(), id: 'fin', ends: '2026-12-30' }, r(), { ...r(), id: 'inv', joined: false }, { ...r(), id: 'vieja', joined: false, ends: '2026-12-01' }], today).map((x) => x.id)).toEqual(['inv', 'r', 'fin']);
  });
  it('una competencia de metas cuenta lo que faltaba al entrar y termina en su fecha', async () => {
    const M = '00000000-0000-4000-8000-0000000000aa', { link, api, store } = open(); await link.start(api, 'yo'); const g = { ...full.goals[0]!, id: M, habitId: undefined, steps: [], target: 10, manual: 6, days: undefined }; store.saveGoal(g); const get = () => store.getState();
    expect(openGoals(get(), today).some((x) => x.id === M)).toBe(true); const pick = goalPick(get(), M, today); expect(pickedGoal(pick)).toBe(M); expect(pick.endsWith(':0.6')).toBe(true);
    await link.race({ id: 'm', kind: 'meta', name: 'Metas', starts: today, ends: '2027-03-01', pick, people: [link.status.circle!.friends[0]!.id] });
    const mine = () => raceOfGoal(withMine(link.status.circle!.races, get(), today), M, today)!; expect(mine().kind).toBe('meta'); expect(mine().people.find((p) => p.me)!.score!.best).toBe(0);
    store.saveGoal({ ...get().goals.find((x) => x.id === M)!, manual: 8 }); expect(mine().people.find((p) => p.me)!.score!.best).toBe(50); expect(raceText(mine(), today)).toBe('Vas adelante, con 50%');
    // Lo de hoy no cuenta si terminó ayer.
    expect(raceScore(get(), pick, { starts: '2026-12-01', ends: '2026-12-30' }, today)!.best).toBe(0);
    store.saveGoal({ ...get().goals.find((x) => x.id === M)!, manual: 15 }); expect(mine().people.find((p) => p.me)!.score!.best).toBe(100); expect(openGoals(get(), today).some((x) => x.id === M)).toBe(false); store.removeGoal(M); expect(raceScore(get(), pick, mine() ?? { starts: today, ends: today }, today)).toBeNull(); link.stop();
  });
  it('crea un reto, acepta otro y manda su racha', async () => {
    const { link, api, store } = open(); await link.start(api, 'yo'); const c = () => link.status.circle!, mine = (id: string) => c().races.find((r) => r.id === id)?.people.find((p) => p.me)?.score, [a, , b] = racesOf(c().races, today); expect(a!.joined).toBe(false); expect(a!.people.every((p) => !p.score)).toBe(true); expect(mine(b!.id)?.best).toBeGreaterThan(0);
    await link.joinRace(a!.id, full.habits[0]!.id); expect(mine(a!.id)?.day).toBe(today); await link.race({ id: 'n', kind: 'racha', name: 'Nuevo', starts: today, ends: '2027-01-06', pick: ANY, people: [c().friends[0]!.id] }); expect(mine('n')).toBeTruthy();
    const before = mine('n')!.run; full.habits.forEach((h) => store.setDay(h.id, today, null)); await link.refresh(); expect(mine('n')!.run).toBe(0); expect(before).toBeLessThanOrEqual(1); await link.leaveRace('n'); expect(mine('n')).toBeUndefined(); link.stop();
  });
  it('acepta, escribe, abre y retira', async () => {
    const { link, api, kv, store } = open(); await link.start(api, 'yo'); const c = () => link.status.circle!, mateo = c().friends.find((f) => f.state === 'asks')!; await link.answer(mateo.id, true);
    await link.send({ id: 'n1', to: mateo.id, title: 'Hola', text: 'Texto', opens: opensAt('2027-02-01') }); const n = c().notes.find((x) => x.id === 'n1')!; expect(noteDay(n)).toBe('2027-02-01'); expect(n.ready).toBe(false);
    const [first, second] = notesIn(c().notes); expect(second!.title).toBe(''); await expect(link.read(second!.id)).rejects.toThrow('Todavía'); expect(await link.read(first!.id)).toContain('Hola:'); expect(notesIn(c().notes).at(-1)!.opened).toBeTruthy();
    await link.drop('n1'); expect(c().notes.some((x) => x.mine)).toBe(false); await link.leave(mateo.id); expect(c().friends).toHaveLength(1);
    const again = createFriendLink(store, kv, { now }); void again.start({ ...api, circle: async () => { throw new Error('Sin conexión'); } }, 'yo'); expect(again.status.circle!.friends).toHaveLength(1); await again.refresh(); expect(again.status).toMatchObject({ error: 'Sin conexión' }); again.stop(); link.stop();
  });
});
