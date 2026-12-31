import { describe, expect, it } from 'vitest';
import { createFriendLink, createStore, emptyState, noteDay, NOTHING, notesIn, opensAt, ownShared, readCircle, readCode, sampleState, sharedOf, sharedSchema, showCode, twin, type FriendApi } from '../src';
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
  it('acepta, escribe, abre y retira', async () => {
    const { link, api, kv, store } = open(); await link.start(api, 'yo'); const c = () => link.status.circle!, mateo = c().friends.find((f) => f.state === 'asks')!; await link.answer(mateo.id, true);
    await link.send({ id: 'n1', to: mateo.id, title: 'Hola', text: 'Texto', opens: opensAt('2027-02-01') }); const n = c().notes.find((x) => x.id === 'n1')!; expect(noteDay(n)).toBe('2027-02-01'); expect(n.ready).toBe(false);
    const [first, second] = notesIn(c().notes); expect(second!.title).toBe(''); await expect(link.read(second!.id)).rejects.toThrow('Todavía'); expect(await link.read(first!.id)).toContain('Hola:'); expect(notesIn(c().notes).at(-1)!.opened).toBeTruthy();
    await link.drop('n1'); expect(c().notes.some((x) => x.mine)).toBe(false); await link.leave(mateo.id); expect(c().friends).toHaveLength(1);
    const again = createFriendLink(store, kv, { now }); void again.start({ ...api, circle: async () => { throw new Error('Sin conexión'); } }, 'yo'); expect(again.status.circle!.friends).toHaveLength(1); await again.refresh(); expect(again.status).toMatchObject({ error: 'Sin conexión' }); again.stop(); link.stop();
  });
});
