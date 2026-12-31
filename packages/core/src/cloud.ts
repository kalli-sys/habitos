import type { z } from 'zod';
import { formatDay, type DayKey, addDays, dayOf } from './dates';
import { newEntry, usedFiles, withVersion } from './journal';
import { digest, openEntries } from './obsidian';
import { boardSchema, checkinSchema, entrySchema, goalSchema, habitSchema, letterSchema, logSchema, mapNodeSchema, notebookSchema, ownPaperSchema, routineSchema, sleepSchema, stateSchema, tripMarkSchema, wheelSchema, type Entry, type Geo } from './schema';
import type { AppState, Store } from './store';

// Lo que guarda la nube -----------------------------------------------------------
/** `data` es null cuando se eliminó. `seq` crece con cada cambio de la cuenta. */
export interface CloudRow { kind: string; id: string; data: unknown; seq: number }
export interface CloudChange { kind: string; id: string; data: unknown; /** Versión que este dispositivo conocía; 0 si es nuevo. */ base: number }
export interface TripPhoto { bucket: string; path: string }
/** Una salida o viaje de la app de familia, tal como lo entrega la vista `habitos.trips`. */
export interface Trip { id: string; title: string; from: DayKey; to: DayKey; place?: string; geo?: Geo; photos: TripPhoto[]; updatedAt: string }
export type MediaKind = 'photo' | 'audio' | 'file' | 'ink';
export interface MediaData { body: ArrayBuffer; type: string }
export interface Cloud {
  /** Cambios posteriores a `after`, en orden y por partes. */
  pull(after: number): Promise<CloudRow[]>;
  /** Devuelve solo los aceptados: el servidor rechaza lo que otro dispositivo cambió antes. */
  push(list: CloudChange[]): Promise<Pick<CloudRow, 'kind' | 'id' | 'seq'>[]>;
  /** null si la app de familia todavía no está conectada. */
  trips(since: DayKey): Promise<Trip[] | null>;
  tripPhoto(p: TripPhoto): Promise<MediaData | null>;
  upload(id: string, d: MediaData): Promise<void>;
  /** null si no está en la nube. */
  download(id: string): Promise<MediaData | null>;
  removeFiles(ids: string[]): Promise<void>;
}
/** Los archivos de este dispositivo. */
export interface Media {
  has(id: string, kind: MediaKind): Promise<boolean>;
  read(id: string, kind: MediaKind): Promise<MediaData | null>;
  write(id: string, kind: MediaKind, d: MediaData): Promise<void>;
}

// Del estado a registros y de regreso -------------------------------------------------
type ListKey = 'habits' | 'logs' | 'sleep' | 'checkins' | 'entries' | 'wheels' | 'goals' | 'map' | 'routines' | 'boards' | 'trips' | 'notebooks' | 'papers' | 'letters';
const lists: Record<string, { list: ListKey; key: 'id' | 'day'; schema: z.ZodType }> = {
  habit: { list: 'habits', key: 'id', schema: habitSchema }, log: { list: 'logs', key: 'id', schema: logSchema }, sleep: { list: 'sleep', key: 'day', schema: sleepSchema }, checkin: { list: 'checkins', key: 'day', schema: checkinSchema },
  entry: { list: 'entries', key: 'id', schema: entrySchema }, wheel: { list: 'wheels', key: 'day', schema: wheelSchema }, goal: { list: 'goals', key: 'id', schema: goalSchema }, node: { list: 'map', key: 'id', schema: mapNodeSchema },
  routine: { list: 'routines', key: 'id', schema: routineSchema }, board: { list: 'boards', key: 'id', schema: boardSchema }, trip: { list: 'trips', key: 'id', schema: tripMarkSchema },
  notebook: { list: 'notebooks', key: 'id', schema: notebookSchema }, paper: { list: 'papers', key: 'id', schema: ownPaperSchema }, letter: { list: 'letters', key: 'id', schema: letterSchema },
};
const singles = ['settings', 'areas', 'widgets'] as const;
type Single = (typeof singles)[number];
const isSingle = (id: string): id is Single => (singles as readonly string[]).includes(id);

/** Texto idéntico para datos idénticos, sin importar el orden de las propiedades. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => stable(x === undefined ? null : x)).join()}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join()}}`;
  return JSON.stringify(v) ?? 'null';
}
const print = (v: unknown) => digest(stable(v));
type Rec = { kind: string; id: string; data: unknown };
function recordsOf(s: AppState): Map<string, Rec> {
  const out = new Map<string, Rec>();
  for (const [kind, d] of Object.entries(lists)) for (const data of s[d.list] as unknown as Record<string, unknown>[]) { const id = String(data[d.key]); out.set(`${kind}/${id}`, { kind, id, data }); }
  for (const id of singles) if (s[id] !== undefined) out.set(`pref/${id}`, { kind: 'pref', id, data: s[id] });
  return out;
}
/** Valida un registro de la nube. undefined si esta versión de la app no lo entiende. */
function readRow(r: CloudRow): unknown {
  const schema = r.kind === 'pref' ? (isSingle(r.id) ? stateSchema.shape[r.id] : undefined) : lists[r.kind]?.schema, p = schema?.safeParse(r.data);
  if (!p?.success || p.data === undefined) return undefined;
  return r.kind === 'pref' || String((p.data as Record<string, unknown>)[lists[r.kind]!.key]) === r.id ? p.data : undefined;
}
/** Aplica cambios de una sola vez. `data` null quita el registro. */
function apply(s: AppState, changes: Rec[]): AppState {
  const next = { ...s } as Record<string, unknown>;
  for (const [kind, d] of Object.entries(lists)) {
    const mine = new Map(changes.filter((c) => c.kind === kind).map((c) => [c.id, c.data])); if (!mine.size) continue;
    const kept = (s[d.list] as unknown as Record<string, unknown>[]).flatMap((x) => { const id = String(x[d.key]); if (!mine.has(id)) return [x]; const v = mine.get(id); mine.delete(id); return v === null ? [] : [v]; });
    next[d.list] = [...kept, ...[...mine.values()].filter((v) => v !== null)];
  }
  for (const c of changes) if (c.kind === 'pref' && isSingle(c.id)) { if (c.data !== null) next[c.id] = c.data; else if (c.id === 'widgets') next.widgets = undefined; }
  return next as unknown as AppState;
}
function filesOf(s: AppState): Map<string, MediaKind> {
  const out = new Map<string, MediaKind>();
  for (const id of usedFiles(s)) out.set(id, 'photo');
  for (const e of s.entries) { e.audios.forEach((a) => out.set(a.id, 'audio')); e.files.forEach((f) => out.set(f.id, 'file')); e.pages.forEach((p) => { if (p.ink) out.set(p.ink, 'ink'); p.old?.forEach((o) => out.set(o.ink, 'ink')); }); }
  for (const p of s.papers) if (p.ink) out.set(p.ink, 'ink');
  return out;
}

// Viajes ---------------------------------------------------------------------------
/** Identificador fijo a partir de un texto: dos dispositivos que reciben el mismo viaje crean la misma entrada. */
export function fixedId(seed: string): string {
  let hex = ''; for (let i = 0; hex.length < 32; i++) { let a = 0x811c9dc5 ^ (i * 0x9e3779b1); for (let j = 0; j < seed.length; j++) a = Math.imul(a ^ seed.charCodeAt(j), 0x01000193); a = Math.imul(a ^ (a >>> 15), 0x85ebca6b); a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35); hex += ((a ^ (a >>> 16)) >>> 0).toString(16).padStart(8, '0'); }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
export function tripDates(t: Pick<Trip, 'from' | 'to'>): string {
  const long = { day: 'numeric', month: 'long', year: 'numeric' } as const; if (t.from === t.to) return formatDay(t.to, long);
  const same = t.from.slice(0, 7) === t.to.slice(0, 7), year = t.from.slice(0, 4) === t.to.slice(0, 4);
  return `Del ${formatDay(t.from, same ? { day: 'numeric' } : year ? { day: 'numeric', month: 'long' } : long)} al ${formatDay(t.to, long)}`;
}
const MAX_TRIP_PHOTOS = 12;
export const tripEntryId = (id: string) => fixedId(`viaje/${id}`);
export function tripEntry(t: Trip, photos: string[]): Entry {
  return newEntry(tripEntryId(t.id), t.to, { title: t.title.trim().slice(0, 120) || 'Viaje', place: t.place?.trim().slice(0, 120) || undefined, geo: t.geo, text: `${tripDates(t)}\n> ¿Cómo lo viviste?\n`, photos, at: t.updatedAt, updatedAt: t.updatedAt });
}

// Sincronización ---------------------------------------------------------------------
export interface CloudMemory {
  /** Cuenta dueña de lo que hay en este dispositivo. */
  owner: string; cursor: number;
  /** Última versión que coincidió con la nube. `print` vacío: allá está eliminado. */
  rows: Record<string, { seq: number; print: string; /** No se entendió: no se toca. */ odd?: true }>;
  /** Archivos que ya están en la nube y desde cuándo nada los usa (0 si están en uso). */
  files: Record<string, number>;
  since: DayKey;
}
export const cloudMemory = (owner: string, today: DayKey): CloudMemory => ({ owner, cursor: 0, rows: {}, files: {}, since: addDays(today, -30) });
export interface CloudResult { got: number; sent: number; /** Archivos que no se pudieron subir o bajar. */ stuck: number }
const when = (v: unknown) => Date.parse((v as { updatedAt?: string } | undefined)?.updatedAt ?? '') || 0;
const PART = 200, WEIGHT = 1_500_000, DAY = 86_400_000;

/** Lleva y trae los cambios. Si dos dispositivos cambiaron lo mismo gana lo más reciente; en el diario, lo otro queda como versión anterior. */
export async function syncCloud(store: Store, cloud: Cloud, media: Media, mem: CloudMemory, o: { uuid: () => string; today: DayKey; keep?: () => void }): Promise<CloudResult> {
  // Si algo no se pudo leer, el estado está incompleto: subirlo borraría lo que falta.
  const guard = () => { if (store.saveError()) throw new Error('No se sincronizó porque falló el guardado en este dispositivo.'); };
  const out: CloudResult = { got: 0, sent: 0, stuck: 0 }, dirty = new Set<string>(), stale = new Set<string>();

  /** Copia las hojas de la versión que pierde, para que lo escrito a mano también se pueda recuperar. */
  async function saveInk(row: CloudRow): Promise<Map<string, string>> {
    const kept = new Map<string, string>(), theirs = readRow(row) as Entry | undefined, mine = store.getState().entries.find((e) => e.id === row.id); if (!theirs || !mine) return kept;
    for (const p of mine.pages) {
      if (!p.ink || theirs.pages.find((x) => x.id === p.id)?.ink !== p.ink) continue;
      const here = when(mine) < when(theirs), d = here ? await media.read(p.ink, 'ink') : await cloud.download(p.ink), id = o.uuid();
      if (d) { await media.write(id, 'ink', d); kept.set(p.ink, id); }
    }
    return kept;
  }
  const joined = (a: string[] = [], b: string[] = []) => { const all = [...new Set([...a, ...b])].slice(0, 200); return all.length ? all : undefined; };
  function merge(win: Entry, lose: Entry, kept: Map<string, string>): Entry {
    const e = win.text !== lose.text || win.title !== lose.title ? withVersion(win, lose) : win;
    return { ...e, pages: e.pages.map((p) => { const other = lose.pages.find((x) => x.id === p.id)?.ink, ink = other === p.ink ? kept.get(p.ink ?? '') : other; return ink && !p.old?.some((x) => x.ink === ink) ? { ...p, photos: joined(p.photos, lose.pages.find((x) => x.id === p.id)?.photos), old: [{ at: lose.updatedAt, ink }, ...(p.old ?? [])].slice(0, 5) } : p; }) };
  }

  async function pull(): Promise<void> {
    for (let held = false; !held;) {
      const page = await cloud.pull(mem.cursor); if (!page.length) return;
      const now = recordsOf(store.getState()), changed = (key: string) => { const m = mem.rows[key], l = now.get(key); return m && !m.odd ? (l ? print(l.data) : '') !== m.print : Boolean(l); };
      const ink = new Map<string, Map<string, string>>();
      for (const r of page) if (r.kind === 'entry' && r.data !== null && mem.rows[`entry/${r.id}`]?.seq !== r.seq && changed(`entry/${r.id}`) && !openEntries.has(r.id)) ink.set(r.id, await saveInk(r));
      guard();
      // Desde aquí no hay esperas: nadie puede escribir entre la lectura y el guardado.
      const state = store.getState(), local = recordsOf(state), changes: Rec[] = [];
      for (const r of page) {
        const key = `${r.kind}/${r.id}`, m = mem.rows[key], l = local.get(key);
        if (m && m.seq === r.seq && !m.odd) { mem.cursor = r.seq; continue; }
        const data = r.data === null ? null : readRow(r), there = data === null ? '' : data === undefined ? '' : print(data), here = l ? print(l.data) : '';
        if (data === undefined) { mem.rows[key] = { seq: r.seq, print: here, odd: true }; mem.cursor = r.seq; continue; }
        // Una entrada abierta en pantalla espera a que se cierre.
        if (r.kind === 'entry' && openEntries.has(r.id) && here !== there) { held = true; break; }
        const touched = m && !m.odd ? here !== m.print : Boolean(l);
        mem.rows[key] = { seq: r.seq, print: there }; mem.cursor = r.seq;
        if (here === there) continue;
        if (r.kind === 'entry' && data) for (const p of (data as Entry).pages) if (p.ink) stale.add(p.ink);
        // Entre eliminar aquí y cambiar allá, se conserva el cambio. Al revés también.
        if (!touched || !l) { changes.push({ kind: r.kind, id: r.id, data }); out.got++; continue; }
        if (data === null) continue;
        const theirs = r.kind === 'pref' ? !m : when(data) >= when(l.data);
        if (r.kind === 'entry') { const a = data as Entry, b = l.data as Entry, kept = ink.get(r.id) ?? new Map<string, string>(); if (!theirs) a.pages.forEach((p) => { if (p.ink) { stale.delete(p.ink); dirty.add(p.ink); } }); changes.push({ kind: r.kind, id: r.id, data: theirs ? merge(a, b, kept) : merge(b, a, kept) }); } else if (theirs) changes.push({ kind: r.kind, id: r.id, data });
        if (theirs) out.got++;
      }
      if (changes.length) { store.replace(apply(state, changes)); guard(); }
      o.keep?.();
    }
  }

  /** Falso si el servidor rechazó algo porque otro dispositivo se adelantó. */
  async function push(): Promise<boolean> {
    guard(); const now = recordsOf(store.getState()), list: (CloudChange & { key: string; print: string })[] = [];
    for (const [key, r] of now) { const m = mem.rows[key], p = print(r.data); if (m?.odd || m?.print === p) continue; list.push({ key, kind: r.kind, id: r.id, data: r.data, base: m?.seq ?? 0, print: p }); }
    for (const [key, m] of Object.entries(mem.rows)) if (!m.odd && m.print && !now.has(key)) { const i = key.indexOf('/'); list.push({ key, kind: key.slice(0, i), id: key.slice(i + 1), data: null, base: m.seq, print: '' }); }
    let clean = true;
    while (list.length) {
      let n = 0, size = 0; while (n < list.length && n < PART && (!n || size < WEIGHT)) size += stable(list[n++]!.data).length;
      const part = list.splice(0, n), done = new Map((await cloud.push(part.map(({ kind, id, data, base }) => ({ kind, id, data, base })))).map((r) => [`${r.kind}/${r.id}`, r.seq]));
      for (const c of part) {
        const seq = done.get(c.key); if (seq === undefined) { clean = false; continue; }
        mem.rows[c.key] = { seq, print: c.print }; out.sent++;
        if (c.kind === 'entry' && c.data) for (const p of (c.data as Entry).pages) if (p.ink) dirty.add(p.ink);
      }
      o.keep?.();
    }
    return clean;
  }

  /** Crea una entrada por cada viaje terminado. Si se elimina, no vuelve; si no se ha tocado, se pone al día. */
  async function bringTrips(): Promise<void> {
    const list = await cloud.trips(mem.since); if (!list) return;
    for (const t of list) {
      if (t.to >= o.today) continue;
      const mark = store.getState().trips.find((x) => x.id === t.id), id = tripEntryId(t.id), sum = print(t); if (mark?.print === sum) continue;
      const old = store.getState().entries.find((e) => e.id === id);
      if (mark && (!old || old.updatedAt !== mark.updatedAt || openEntries.has(id))) continue;
      const photos: string[] = []; let missing = false;
      for (const p of t.photos.slice(0, MAX_TRIP_PHOTOS)) {
        const f = fixedId(`foto/${p.bucket}/${p.path}`);
        try { if (!(await media.has(f, 'photo'))) { const d = await cloud.tripPhoto(p); if (!d) { missing = true; continue; } await media.write(f, 'photo', d); } photos.push(f); } catch { missing = true; }
      }
      guard(); const s = store.getState(), again = s.entries.find((e) => e.id === id);
      if (mark && (!again || again.updatedAt !== mark.updatedAt || openEntries.has(id))) continue;
      const entry = again && !mark ? again : tripEntry(t, photos), made = { id: t.id, print: missing ? '' : sum, updatedAt: t.updatedAt };
      if (mark && again && print(entry) === print(again) && mark.print === made.print) continue;
      // No pasa por saveEntry: recibir un viaje no cuenta como haber escrito.
      store.replace(apply(s, [{ kind: 'entry', id, data: entry }, { kind: 'trip', id: t.id, data: made }])); guard();
    }
  }

  async function syncFiles(): Promise<void> {
    const used = filesOf(store.getState()), now = Date.now();
    for (const [id, kind] of used) {
      try {
        const here = await media.has(id, kind);
        if (here && !(id in mem.files && !dirty.has(id)) && !stale.has(id)) { const d = await media.read(id, kind); if (d) { await cloud.upload(id, d); mem.files[id] = 0; } continue; }
        if (!here || stale.has(id)) { const d = await cloud.download(id); if (d) { await media.write(id, kind, d); mem.files[id] = 0; } else if (!here) out.stuck++; }
        if (mem.files[id]) mem.files[id] = 0;
      } catch { out.stuck++; }
    }
    // Lo que nada usa se quita de la nube después de un día, para que «Deshacer» lo encuentre.
    const old = Object.keys(mem.files).filter((id) => { if (used.has(id)) return false; mem.files[id] ||= now; return now - mem.files[id]! > DAY; });
    if (old.length) { await cloud.removeFiles(old); for (const id of old) delete mem.files[id]; }
    o.keep?.();
  }

  await pull(); await bringTrips();
  for (let i = 0; i < 4 && !(await push()); i++) await pull();
  await syncFiles();
  return out;
}

export interface CloudStatus { on: boolean; busy: boolean; at?: string; error?: string; stuck: number; /** Los datos de este dispositivo son de otra cuenta. */ foreign: boolean }
/** Mantiene la cuenta al día: al abrir, al volver a la app y poco después de cada cambio. */
export function createCloudLink(store: Store, media: Media, kv: { get(k: string): string | null; set(k: string, v: string): void }, o: { uuid: () => string; now?: () => Date; lock?: (f: () => Promise<void>) => Promise<void> }) {
  const KEY = 'habitos.nube', idle: CloudStatus = { on: false, busy: false, stuck: 0, foreign: false }, subs = new Set<() => void>(), today = () => dayOf((o.now ?? (() => new Date()))());
  let status = idle, cloud: Cloud | null = null, owner = '', turn = 0, again = false, timer: ReturnType<typeof setTimeout> | undefined;
  const set = (p: Partial<CloudStatus>) => { status = { ...status, ...p }; subs.forEach((f) => f()); };
  const read = (): CloudMemory | null => { try { const m = JSON.parse(kv.get(KEY) ?? 'null') as CloudMemory | null; return m?.owner && m.rows ? m : null; } catch { return null; } };
  let running = Promise.resolve();
  /** Si ya hay una en curso, espera a que termine y deja otra pendiente. */
  function run(): Promise<void> { if (status.busy) { again = true; return running; } return (running = once()); }
  async function once(): Promise<void> {
    clearTimeout(timer); const c = cloud, mine = turn, who = owner; if (!c || status.foreign) return;
    set({ busy: true });
    try {
      let r: CloudResult | undefined;
      await (o.lock ?? ((f) => f()))(async () => {
        // Otra pestaña pudo haber sincronizado mientras tanto.
        const m = read(); if (mine !== turn || (m && m.owner !== who)) return; const mem = m ?? cloudMemory(who, today());
        const live: Store = { ...store, saveError: () => (mine === turn ? store.saveError() : 'Sesión cerrada') };
        r = await syncCloud(live, c, media, mem, { uuid: o.uuid, today: today(), keep: () => { if (mine === turn) kv.set(KEY, JSON.stringify(mem)); } });
      });
      if (mine === turn && r) set({ at: new Date().toISOString(), error: undefined, stuck: r.stuck });
    } catch (x) { if (mine === turn) set({ error: (x as Error).message || 'No se pudo sincronizar.' }); }
    if (mine !== turn) return;
    set({ busy: false }); if (again) { again = false; later(); } else if (status.error) later(60_000);
  }
  function later(ms = 3000) { clearTimeout(timer); if (cloud) timer = setTimeout(() => void run(), ms); }
  let last = store.getState(); store.subscribe(() => { const s = store.getState(); if (s !== last) { last = s; if (!status.busy) later(); else again = true; } });
  return {
    get status() { return status; }, subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }, run, later,
    async start(c: Cloud, user: string) {
      if (cloud && owner === user) { await run(); return; }
      turn++; again = false; cloud = c; owner = user; const m = read();
      // Lo que una versión anterior no entendió se vuelve a pedir.
      if (m?.owner === user && Object.values(m.rows).some((r) => r.odd)) kv.set(KEY, JSON.stringify({ ...m, cursor: 0 }));
      set({ ...idle, on: true, foreign: Boolean(m && m.owner !== user) }); await run();
    },
    /** Cierra la sesión aquí. Los datos se quedan y siguen siendo de esa cuenta. */
    stop() { turn++; clearTimeout(timer); cloud = null; owner = ''; set(idle); },
    /** Olvida de quién son los datos. Debe llamarse antes de vaciar el dispositivo, para que vaciarlo no los elimine de la nube. */
    forget() { turn++; clearTimeout(timer); cloud = null; owner = ''; kv.set(KEY, 'null'); set(idle); },
  };
}
export type CloudLink = ReturnType<typeof createCloudLink>;
