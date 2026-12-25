import { beforeEach, describe, expect, it } from 'vitest';
import { cloudMemory, createCloudLink, createStore, emptyState, fixedId, newEntry, openEntries, stable, syncCloud, tripDates, tripEntryId, type Cloud, type CloudMemory, type CloudRow, type Media, type MediaData, type Trip } from '../src';

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, wait = () => new Promise((ok) => setTimeout(ok, 3));
const data = (t: string): MediaData => ({ body: new TextEncoder().encode(t).buffer as ArrayBuffer, type: 'text/plain' }), textOf = (d?: MediaData) => d && new TextDecoder().decode(d.body);
/** Servidor de mentira con las mismas reglas que la migración. jsonb no conserva el orden de las propiedades. */
function server() {
  const rows = new Map<string, CloudRow>(), files = new Map<string, MediaData>(); let seq = 0, trips: Trip[] | null = null;
  const flip = (v: unknown): unknown => (Array.isArray(v) ? v.map(flip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, flip(x)])) : v);
  const cloud: Cloud = {
    pull: async (after) => [...rows.values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, 3).map((r) => structuredClone(r)),
    push: async (list) => list.flatMap((c) => { const k = `${c.kind}/${c.id}`, old = rows.get(k); if ((old?.seq ?? 0) !== c.base) return []; rows.set(k, { kind: c.kind, id: c.id, data: flip(JSON.parse(JSON.stringify(c.data))), seq: ++seq }); return [{ kind: c.kind, id: c.id, seq }]; }),
    trips: async () => trips, tripPhoto: async (p) => (p.path === 'falta' ? null : data(p.path)),
    upload: async (id, d) => void files.set(id, d), download: async (id) => files.get(id) ?? null, removeFiles: async (ids) => ids.forEach((id) => files.delete(id)),
  };
  return { rows, files, cloud, setTrips: (t: Trip[] | null) => { trips = t; } };
}
function device(s: ReturnType<typeof server>, mem: CloudMemory = cloudMemory('ana', '2026-12-25')) {
  const kv = new Map<string, string>(), store = createStore({ get: (k) => kv.get(k) ?? null, set: (k, v) => void kv.set(k, v) }, { uuid }), files = new Map<string, MediaData>();
  const media: Media = { has: async (id) => files.has(id), read: async (id) => files.get(id) ?? null, write: async (id, _, d) => void files.set(id, d) };
  return { kv, store, files, media, mem, sync: (today = '2026-12-25') => syncCloud(store, s.cloud, media, mem, { uuid, today }), all: () => store.getState().entries };
}
const page = (ink: string) => ({ id: '00000000-0000-4000-8000-0000000000aa', paper: 'lined' as const, tone: 'dark' as const, ink });
beforeEach(() => openEntries.clear());

describe('nube', () => {
  it('lleva todo a otro dispositivo y repetir no cambia nada', async () => {
    const s = server(), a = device(s), b = device(s), id = uuid();
    a.store.saveEntry(newEntry(id, '2026-12-20', { title: 'Hola', text: 'uno', photos: ['f1'] })); a.files.set('f1', data('foto')); a.store.setSleep('2026-12-20', 7); a.store.setSettings({ name: 'Ana', theme: 'light' }); a.store.setCheckin('2026-12-20', { mood: 4 });
    expect((await a.sync()).stuck).toBe(0); await b.sync();
    expect(stable(b.store.getState())).toBe(stable(a.store.getState())); expect(textOf(b.files.get('f1'))).toBe('foto');
    expect(await a.sync()).toEqual({ got: 0, sent: 0, stuck: 0 }); expect(await b.sync()).toEqual({ got: 0, sent: 0, stuck: 0 });
  });
  it('un dispositivo nuevo no pisa las preferencias de la cuenta', async () => {
    const s = server(), a = device(s), b = device(s); a.store.setSettings({ name: 'Ana' }); await a.sync(); b.store.setSettings({ name: 'Otra' }); await b.sync(); expect(b.store.getState().settings.name).toBe('Ana');
  });
  it('eliminar llega al otro lado, pero no borra un cambio hecho allá', async () => {
    const s = server(), a = device(s), b = device(s), x = uuid(), y = uuid(); for (const id of [x, y]) a.store.saveEntry(newEntry(id, '2026-12-20', { text: id })); await a.sync(); await b.sync();
    a.store.removeEntry(x); a.store.removeEntry(y); await wait(); b.store.saveEntry({ ...b.all().find((e) => e.id === y)!, text: 'cambió' }); await a.sync(); await b.sync(); await a.sync();
    expect(a.all().map((e) => e.text)).toEqual(['cambió']); expect(b.all().map((e) => e.text)).toEqual(['cambió']);
  });
  it('dos cambios a la misma entrada: gana el último y el otro queda como versión, también lo escrito a mano', async () => {
    const s = server(), a = device(s), b = device(s), id = uuid();
    a.files.set('t', data('trazo')); a.store.saveEntry(newEntry(id, '2026-12-20', { text: 'base', pages: [page('t')] })); await a.sync(); await b.sync(); expect(textOf(b.files.get('t'))).toBe('trazo');
    a.files.set('t', data('trazo A')); a.store.saveEntry({ ...a.all()[0]!, text: 'de A' }); await wait(); b.files.set('t', data('trazo B')); b.store.saveEntry({ ...b.all()[0]!, text: 'de B' });
    await a.sync(); await b.sync(); await a.sync();
    for (const d of [a, b]) { const e = d.all()[0]!; expect(e.text).toBe('de B'); expect(e.versions.map((v) => v.text)).toContain('de A'); expect(textOf(d.files.get('t'))).toBe('trazo B'); expect(textOf(d.files.get(e.pages[0]!.old![0]!.ink))).toBe('trazo A'); }
  });
  it('lo mismo cuando gana lo que ya estaba en la nube', async () => {
    const s = server(), a = device(s), b = device(s), id = uuid();
    a.files.set('t', data('trazo')); a.store.saveEntry(newEntry(id, '2026-12-20', { text: 'base', pages: [page('t')] })); await a.sync(); await b.sync();
    b.files.set('t', data('trazo B')); b.store.saveEntry({ ...b.all()[0]!, text: 'de B' }); await wait(); a.files.set('t', data('trazo A')); a.store.saveEntry({ ...a.all()[0]!, text: 'de A' });
    await a.sync(); await b.sync(); await a.sync();
    for (const d of [a, b]) { const e = d.all()[0]!; expect(e.text).toBe('de A'); expect(e.versions.map((v) => v.text)).toContain('de B'); expect(textOf(d.files.get('t'))).toBe('trazo A'); expect(textOf(d.files.get(e.pages[0]!.old![0]!.ink))).toBe('trazo B'); }
  });
  it('una entrada abierta en pantalla espera', async () => {
    const s = server(), a = device(s), b = device(s), id = uuid(); a.store.saveEntry(newEntry(id, '2026-12-20', { text: 'uno' })); await a.sync(); await b.sync();
    a.store.saveEntry({ ...a.all()[0]!, text: 'dos' }); await a.sync(); openEntries.add(id); await b.sync(); expect(b.all()[0]!.text).toBe('uno'); openEntries.clear(); await b.sync(); expect(b.all()[0]!.text).toBe('dos');
  });
  it('no sube nada si no se pudo leer el dispositivo', async () => {
    const s = server(), a = device(s); a.store.saveEntry(newEntry(uuid(), '2026-12-20', { text: 'x' })); await a.sync(); const before = s.rows.size;
    a.kv.set('habitos.state', 'roto'); a.store.reload(); await expect(a.sync()).rejects.toThrow(); expect(s.rows.size).toBe(before); expect([...s.rows.values()].some((r) => r.kind === 'entry' && r.data)).toBe(true);
  });
  it('respeta lo que esta versión no entiende', async () => {
    const s = server(), a = device(s), id = uuid(); s.rows.set(`goal/${id}`, { kind: 'goal', id, data: { id, nuevo: true }, seq: 1 }); await a.sync(); await a.sync(); expect(s.rows.get(`goal/${id}`)!.data).toEqual({ id, nuevo: true }); expect(a.store.getState().goals).toEqual([]);
  });
});

describe('viajes', () => {
  const trip = (p: Partial<Trip> = {}): Trip => ({ id: 'v1', title: 'Oaxaca', from: '2026-12-12', to: '2026-12-15', place: 'Oaxaca', photos: [{ bucket: 'familia', path: 'a.jpg' }], updatedAt: '2026-12-15T10:00:00.000Z', ...p });
  it('crea una sola entrada, igual en los dos dispositivos, sin marcar el hábito de escribir', async () => {
    const s = server(), a = device(s), b = device(s); s.setTrips([trip()]); await a.sync(); await b.sync(); await a.sync();
    expect(a.all()).toHaveLength(1); expect(stable(b.all())).toBe(stable(a.all())); expect(a.all()[0]).toMatchObject({ id: tripEntryId('v1'), day: '2026-12-15', title: 'Oaxaca', place: 'Oaxaca' }); expect(a.all()[0]!.text).toContain('Del 12 al 15 de diciembre'); expect(a.all()[0]!.photos).toHaveLength(1); expect(a.store.getState().logs).toEqual([]);
  });
  it('espera a que termine', async () => { const s = server(), a = device(s); s.setTrips([trip()]); await a.sync('2026-12-15'); expect(a.all()).toEqual([]); await a.sync('2026-12-16'); expect(a.all()).toHaveLength(1); });
  it('se pone al día si no se ha escrito, y respeta lo escrito', async () => {
    const s = server(), a = device(s); s.setTrips([trip({ photos: [{ bucket: 'familia', path: 'falta' }] })]); await a.sync(); expect(a.all()[0]!.photos).toEqual([]);
    s.setTrips([trip({ updatedAt: '2026-12-16T10:00:00.000Z', photos: [{ bucket: 'familia', path: 'a.jpg' }, { bucket: 'familia', path: 'b.jpg' }] })]); await a.sync(); expect(a.all()[0]!.photos).toHaveLength(2);
    a.store.saveEntry({ ...a.all()[0]!, text: 'Mío' }); s.setTrips([trip({ title: 'Otro', updatedAt: '2026-12-17T10:00:00.000Z' })]); await a.sync(); expect(a.all()[0]).toMatchObject({ title: 'Oaxaca', text: 'Mío' });
  });
  it('si se elimina no vuelve', async () => { const s = server(), a = device(s), b = device(s); s.setTrips([trip()]); await a.sync(); a.store.removeEntry(tripEntryId('v1')); await a.sync(); await b.sync(); s.setTrips([trip({ title: 'x' })]); await a.sync(); await b.sync(); expect([...a.all(), ...b.all()]).toEqual([]); });
  it('fechas e identificadores', () => { expect(tripDates({ from: '2026-12-30', to: '2027-01-02' })).toBe('Del 30 de diciembre de 2026 al 2 de enero de 2027'); expect(tripDates({ from: '2026-12-15', to: '2026-12-15' })).toBe('15 de diciembre de 2026'); expect(new Set(Array.from({ length: 5000 }, (_, i) => fixedId(`v${i}`))).size).toBe(5000); });
});

describe('cuenta', () => {
  it('no mezcla cuentas, y vaciar el dispositivo no vacía la nube', async () => {
    const s = server(), a = device(s), kv = { get: (k: string) => a.kv.get(k) ?? null, set: (k: string, v: string) => void a.kv.set(k, v) }, link = createCloudLink(a.store, a.media, kv, { uuid });
    a.store.saveEntry(newEntry(uuid(), '2026-12-20', { text: 'de Ana' })); await link.start(s.cloud, 'ana'); expect(s.rows.size).toBeGreaterThan(0); link.stop();
    const other = server(); await link.start(other.cloud, 'beto'); expect(link.status.foreign).toBe(true); expect(other.rows.size).toBe(0); link.stop();
    link.forget(); a.store.replace(emptyState()); await link.start(other.cloud, 'beto'); expect([...other.rows.values()].some((r) => r.kind === 'entry')).toBe(false); expect(link.status.foreign).toBe(false);
    expect([...s.rows.values()].some((r) => r.kind === 'entry' && r.data)).toBe(true);
    link.forget(); a.store.replace(emptyState()); await link.start(s.cloud, 'ana'); expect(a.all().map((e) => e.text)).toEqual(['de Ana']); link.stop();
  });
});
