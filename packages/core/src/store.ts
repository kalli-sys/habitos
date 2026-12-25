import type { DayKey } from './dates';
import { indexLogs, isBinary, targetOn, type Habit, type Log, type LogIndex } from './habits';
import { firstError, habitSchema, logSchema, stateSchema, type Settings } from './schema';

export interface AppState { version: 1; settings: Settings; habits: Habit[]; logs: Log[] }

/** Almacenamiento local. En web es localStorage; en móvil, SQLite. */
export interface KeyValue { get(key: string): string | null; set(key: string, value: string): void }

export const emptyState = (): AppState => ({
  version: 1, settings: { name: '', theme: 'dark', motion: 'system' }, habits: [], logs: [],
});

const KEY = 'habitos.state';

export interface Store {
  getState(): AppState;
  subscribe(fn: () => void): () => void;
  /** Mensaje si el último guardado falló; null si todo está guardado. */
  saveError(): string | null;
  saveHabit(h: Habit): void;
  addLog(habitId: string, day: DayKey, value: number): Log;
  setDay(habitId: string, day: DayKey, value: number | null): void;
  toggle(h: Habit, day: DayKey, done: boolean): void;
  removeLog(id: string): void;
  restoreLog(id: string): void;
  setSettings(patch: Partial<Settings>): void;
  replace(next: AppState): void;
  /** Vuelve a leer lo guardado, por ejemplo cuando otra ventana lo cambió. */
  reload(): void;
}

export function createStore(kv: KeyValue, opts: { uuid: () => string; now?: () => Date; key?: string; initial?: () => AppState }): Store {
  const key = opts.key ?? KEY;
  const now = opts.now ?? (() => new Date());
  const initial = opts.initial ?? emptyState;
  let error: string | null = null;
  const subs = new Set<() => void>();

  function read(): AppState {
    let raw: string | null = null;
    try { raw = kv.get(key); } catch { error = 'No se pudo leer lo guardado en este dispositivo.'; }
    if (!raw) return initial();
    try {
      const parsed = stateSchema.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data;
    } catch { /* se trata igual que un estado no válido */ }
    // Nunca se descarta información ilegible: queda una copia recuperable.
    try { kv.set(`${key}.recuperacion`, raw); } catch { /* sin espacio: el original sigue en su clave hasta el próximo guardado */ }
    error = 'No se pudo leer lo guardado. Se conservó una copia para recuperarla.';
    return initial();
  }

  let state = read();

  function commit(next: AppState) {
    state = next;
    try { kv.set(key, JSON.stringify(state)); error = null; }
    catch { error = 'No se pudo guardar en este dispositivo. Libera espacio y vuelve a intentarlo.'; }
    subs.forEach((f) => f());
  }
  const stamp = () => now().toISOString();
  const patchLog = (id: string, patch: Partial<Log>) =>
    commit({ ...state, logs: state.logs.map((l) => (l.id === id ? { ...l, ...patch, updatedAt: stamp() } : l)) });

  function makeLog(habitId: string, day: DayKey, value: number): Log {
    const log: Log = { id: opts.uuid(), habitId, day, value, at: stamp(), updatedAt: stamp() };
    const bad = firstError(logSchema.safeParse(log));
    if (bad) throw new Error(bad);
    return log;
  }

  const store: Store = {
    getState: () => state,
    subscribe(fn) { subs.add(fn); return () => { subs.delete(fn); }; },
    saveError: () => error,
    saveHabit(h) {
      const next = { ...h, name: h.name.trim(), updatedAt: stamp() };
      const bad = firstError(habitSchema.safeParse(next));
      if (bad) throw new Error(bad);
      const exists = state.habits.some((x) => x.id === h.id);
      commit({ ...state, habits: exists ? state.habits.map((x) => (x.id === h.id ? next : x)) : [...state.habits, next] });
    },
    addLog(habitId, day, value) {
      const log = makeLog(habitId, day, value);
      commit({ ...state, logs: [...state.logs, log] });
      return log;
    },
    /** Deja el total del día en `value`: los registros anteriores se marcan como borrados y queda uno solo. */
    setDay(habitId, day, value) {
      const added = value === null ? [] : [makeLog(habitId, day, value)];
      const logs = state.logs.map((l) => (l.habitId === habitId && l.day === day && !l.deleted ? { ...l, deleted: true, updatedAt: stamp() } : l));
      commit({ ...state, logs: [...logs, ...added] });
    },
    toggle(h, day, done) { store.setDay(h.id, day, done ? (isBinary(h.kind) ? 1 : targetOn(h, day)) : null); },
    removeLog: (id) => patchLog(id, { deleted: true }),
    restoreLog: (id) => patchLog(id, { deleted: false }),
    setSettings: (patch) => commit({ ...state, settings: { ...state.settings, ...patch } }),
    replace(next) {
      const parsed = stateSchema.safeParse(next);
      if (!parsed.success) throw new Error('El archivo no tiene el formato de Habitos.');
      commit(parsed.data);
    },
    reload() { state = read(); subs.forEach((f) => f()); },
  };
  return store;
}

const cache = new WeakMap<Log[], LogIndex>();
/** Índice de registros memorizado: se recalcula solo cuando cambia la lista. */
export function logIndex(state: AppState): LogIndex {
  let idx = cache.get(state.logs);
  if (!idx) cache.set(state.logs, (idx = indexLogs(state.logs)));
  return idx;
}

/** Cambia frecuencia u objetivo a partir de `today`, conservando las versiones anteriores. */
export function withSchedule(h: Habit, s: Omit<Habit['schedules'][number], 'from'>, today: DayKey): Habit {
  const from = today > h.start ? today : h.start;
  return { ...h, schedules: [...h.schedules.filter((x) => x.from < from), { ...s, from }] };
}
