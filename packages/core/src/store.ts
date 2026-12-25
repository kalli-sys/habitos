import type { DayKey } from './dates';
import { indexLogs, isBinary, targetOn, type Habit, type Log, type LogIndex } from './habits';
import { z } from 'zod';
import { boardSchema, DEFAULT_AREAS, firstError, goalSchema, habitSchema, logSchema, mapNodeSchema, routineSchema, stateSchema, type Board, type Checkin, type Goal, type MapNode, type Routine, type Settings, type WidgetPlace } from './schema';

export type AppState = Omit<z.infer<typeof stateSchema>, 'habits' | 'logs'> & { habits: Habit[]; logs: Log[] };

/** Almacenamiento local. En web es localStorage; en móvil, SQLite. */
export interface KeyValue { get(key: string): string | null; set(key: string, value: string): void }

export const emptyState = (): AppState => ({
  version: 1, settings: { name: '', theme: 'dark', motion: 'system' }, habits: [], logs: [],
  sleep: [], checkins: [], lines: [], areas: DEFAULT_AREAS, wheels: [], goals: [], map: [], routines: [], boards: [],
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
  /** Horas dormidas la noche que termina en `day`; null quita el registro. */
  setSleep(day: DayKey, hours: number | null): void;
  setCheckin(day: DayKey, patch: Pick<Checkin, 'mood' | 'energy'>): void;
  setLine(day: DayKey, text: string): void;
  setScore(day: DayKey, area: string, score: number): void;
  setAreas(areas: AppState['areas']): void;
  saveGoal(g: Goal): void;
  removeGoal(id: string): void;
  saveNode(n: MapNode): void;
  /** Quita una burbuja y todas sus ramas. */
  removeNode(id: string): void;
  saveBoard(b: Board): void;
  removeBoard(id: string): void;
  saveRoutine(r: Routine): void;
  /** Quita la rutina; sus hábitos y registros se conservan. */
  removeRoutine(id: string): void;
  /** Sin lista se vuelve a la distribución inicial. */
  setWidgets(widgets: WidgetPlace[] | undefined): void;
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

  /** Reemplaza el elemento con la misma clave o lo agrega. */
  function put<T>(list: T[], item: T, same: (x: T) => boolean): T[] {
    return list.some(same) ? list.map((x) => (same(x) ? item : x)) : [...list, item];
  }
  function check(schema: z.ZodType, value: unknown) {
    const bad = firstError(schema.safeParse(value));
    if (bad) throw new Error(bad);
  }

  const store: Store = {
    setSleep(day, hours) {
      const rest = state.sleep.filter((x) => x.day !== day);
      commit({ ...state, sleep: hours === null ? rest : [...rest, { day, hours: Math.min(24, Math.max(0, hours)), updatedAt: stamp() }] });
    },
    setCheckin(day, patch) {
      const old = state.checkins.find((x) => x.day === day);
      commit({ ...state, checkins: put(state.checkins, { ...old, ...patch, day, updatedAt: stamp() }, (x) => x.day === day) });
    },
    setLine(day, text) {
      const rest = state.lines.filter((x) => x.day !== day);
      commit({ ...state, lines: text.trim() ? [...rest, { day, text: text.slice(0, 2000), updatedAt: stamp() }] : rest });
    },
    setScore(day, area, score) {
      // La primera calificación del día parte de la evaluación anterior.
      const last = latestWheel(state, day);
      const scores = { ...last?.scores, [area]: Math.min(10, Math.max(1, Math.round(score))) };
      commit({ ...state, wheels: put(state.wheels, { day, scores, updatedAt: stamp() }, (x) => x.day === day) });
    },
    setAreas(areas) { check(stateSchema.shape.areas, areas); commit({ ...state, areas: areas.map((a) => ({ ...a, name: a.name.trim() })) }); },
    saveGoal(g) {
      const next = { ...g, name: g.name.trim(), updatedAt: stamp() };
      check(goalSchema, next);
      commit({ ...state, goals: put(state.goals, next, (x) => x.id === g.id) });
    },
    removeGoal(id) {
      commit({ ...state, goals: state.goals.filter((g) => g.id !== id), boards: state.boards.map((b) => (b.items.some((i) => i.goalId === id) ? { ...b, items: b.items.map((i) => (i.goalId === id ? { ...i, goalId: undefined } : i)), updatedAt: stamp() } : b)), map: state.map.map((n) => (n.goalId === id ? { ...n, goalId: undefined, updatedAt: stamp() } : n)) });
    },
    saveNode(n) {
      const next = { ...n, label: n.label.trim(), updatedAt: stamp() };
      check(mapNodeSchema, next);
      commit({ ...state, map: put(state.map, next, (x) => x.id === n.id) });
    },
    removeNode(id) {
      const gone = new Set([id]);
      for (let size = 0; size !== gone.size;) { size = gone.size; for (const n of state.map) if (n.parent && gone.has(n.parent)) gone.add(n.id); }
      commit({ ...state, map: state.map.filter((n) => !gone.has(n.id)) });
    },
    saveBoard(b) {
      const next = { ...b, name: b.name.trim(), updatedAt: stamp() };
      check(boardSchema, next);
      commit({ ...state, boards: put(state.boards, next, (x) => x.id === b.id) });
    },
    removeBoard: (id) => commit({ ...state, boards: state.boards.filter((b) => b.id !== id) }),
    saveRoutine(r) {
      const next = { ...r, name: r.name.trim(), updatedAt: stamp() };
      check(routineSchema, next);
      commit({ ...state, routines: put(state.routines, next, (x) => x.id === r.id) });
    },
    removeRoutine: (id) => commit({ ...state, routines: state.routines.filter((r) => r.id !== id) }),
    setWidgets: (widgets) => commit({ ...state, widgets }),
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

/** Evaluación más reciente de la rueda hasta `day`. */
export function latestWheel(state: Pick<AppState, 'wheels'>, day: DayKey) {
  return state.wheels.filter((w) => w.day <= day).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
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
