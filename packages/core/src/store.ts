import { branchesOf } from './tree';
import { goalDays, goalProgress } from './goals';
import { addDays, dayOf, formatDay, weekStart, type DayKey } from './dates';
import { isBlank, isHidden, newEntry } from './journal';
import { indexLogs, isBinary, isMet, targetOn, type Habit, type Log, type LogIndex } from './habits';
import { z } from 'zod';
import { sleptHours } from './day';
import { boardSchema, DEFAULT_AREAS, entrySchema, firstError, goalSchema, habitSchema, letterSchema, logSchema, mapNodeSchema, notebookSchema, ownPaperSchema, routineSchema, sleepSchema, stateSchema, type Board, type Checkin, type Entry, type Goal, type Letter, type MapNode, type Notebook, type OwnPaper, type Routine, type Settings, type WidgetPlace } from './schema';

export type AppState = Omit<z.infer<typeof stateSchema>, 'habits' | 'logs'> & { habits: Habit[]; logs: Log[] };

/** Almacenamiento local. En web es localStorage; en móvil, SQLite. */
export interface KeyValue { get(key: string): string | null; set(key: string, value: string): void }

export const emptyState = (): AppState => ({
  version: 1, settings: { name: '', theme: 'dark', motion: 'system' }, habits: [], logs: [],
  sleep: [], checkins: [], lines: [], entries: [], notebooks: [], papers: [], areas: DEFAULT_AREAS, wheels: [], goals: [], map: [], routines: [], boards: [], trips: [], letters: [],
});

const KEY = 'habitos.state';

export interface Store {
  getState(): AppState;
  subscribe(fn: () => void): () => void;
  /** Mensaje si el último guardado falló; null si todo está guardado. */
  saveError(): string | null;
  saveHabit(h: Habit): void;
  /** Borra el hábito y su historial. Sale de las rutinas y sus metas conservan lo que ya llevaban. */
  removeHabit(id: string): void;
  addLog(habitId: string, day: DayKey, value: number): Log;
  setDay(habitId: string, day: DayKey, value: number | null): void;
  toggle(h: Habit, day: DayKey, done: boolean): void;
  removeLog(id: string): void;
  restoreLog(id: string): void;
  /** Horas dormidas la noche que termina en `day`; null quita el registro. */
  setSleep(day: DayKey, hours: number | null): void;
  /** Con la hora de dormir y la de despertar; las horas se calculan aunque la noche cruce la medianoche. */
  setSleepTimes(day: DayKey, from: string, to: string): void;
  setCheckin(day: DayKey, patch: Pick<Checkin, 'mood' | 'energy'>): void;
  setLine(day: DayKey, text: string): void;
  /** Guarda la entrada; en blanco, la quita. Una entrada nueva marca el hábito de escritura vinculado. */
  saveEntry(e: Entry): void;
  removeEntry(id: string): void;
  savePaper(p: OwnPaper): void;
  removePaper(id: string): void;
  saveNotebook(n: Notebook): void;
  /** Quita el cuaderno. Sus entradas se quedan en el diario, sin cuaderno. */
  removeNotebook(id: string): void;
  setScore(day: DayKey, area: string, score: number): void;
  setAreas(areas: AppState['areas']): void;
  saveGoal(g: Goal): void;
  removeGoal(id: string): void;
  saveNode(n: MapNode): void;
  /** Sube o baja una idea entre sus vecinas. */
  shiftNode(id: string, by: 1 | -1): void;
  /** Quita una idea y todas sus ramas. */
  removeNode(id: string): void;
  saveBoard(b: Board): void;
  removeBoard(id: string): void;
  /** Sella una carta. Una carta sellada ya no se cambia. */
  sealLetter(l: Pick<Letter, 'id' | 'title' | 'text' | 'opens'>): void;
  /** La abre si ya llegó su día. */
  openLetter(id: string): void;
  removeLetter(id: string): void;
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

  /** Las notas de versiones anteriores pasan a ser entradas del diario. */
  function absorb(s: AppState): AppState {
    if (!s.lines.length) return s;
    return { ...s, lines: [], entries: [...s.entries, ...s.lines.map((l) => newEntry(opts.uuid(), l.day, { text: l.text, line: true, at: l.updatedAt, updatedAt: l.updatedAt }))] };
  }

  function read(): AppState {
    let raw: string | null = null;
    try { raw = kv.get(key); } catch { error = 'No se pudo leer lo guardado en este dispositivo.'; }
    if (!raw) return initial();
    try {
      const parsed = stateSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        const next = absorb(parsed.data);
        if (next !== parsed.data) try { kv.set(key, JSON.stringify(next)); } catch { /* las notas siguen en su lugar anterior */ }
        return next;
      }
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

  /** Deshace el registro que creó una entrada, o lo pasa a otra del mismo día. */
  function unlink(s: AppState, e: Entry): AppState {
    if (!e.logId) return s;
    const heir = s.entries.find((x) => x.id !== e.id && x.day === e.day);
    if (heir) return { ...s, entries: s.entries.map((x) => (x.id === heir.id ? { ...x, logId: e.logId } : x)) };
    return { ...s, logs: s.logs.map((l) => (l.id === e.logId ? { ...l, deleted: true, updatedAt: stamp() } : l)) };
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
    setSleepTimes(day, from, to) {
      const next = { day, hours: sleptHours(from, to), from, to, updatedAt: stamp() };
      check(sleepSchema, next);
      commit({ ...state, sleep: [...state.sleep.filter((x) => x.day !== day), next] });
    },
    setCheckin(day, patch) {
      const old = state.checkins.find((x) => x.day === day);
      commit({ ...state, checkins: put(state.checkins, { ...old, ...patch, day, updatedAt: stamp() }, (x) => x.day === day) });
    },
    setLine(day, text) {
      const old = state.entries.find((e) => e.line && e.day === day);
      store.saveEntry({ ...(old ?? newEntry(opts.uuid(), day, { line: true })), text });
    },
    saveEntry(e) {
      const old = state.entries.find((x) => x.id === e.id);
      if (isBlank(e)) { if (old) store.removeEntry(e.id); return; }
      const next: Entry = { ...e, at: e.at || stamp(), updatedAt: stamp(), logId: old?.logId, ...(isHidden(state, e.notebook) && { line: undefined }) };
      check(entrySchema, next);
      let s = state;
      // Cambiar la fecha equivale a quitar la entrada de un día y escribirla en otro.
      if (old && old.day !== e.day) { s = unlink(s, old); delete next.logId; }
      if (!old || old.day !== e.day) {
        const h = s.habits.find((x) => x.id === s.settings.writingHabit && !x.archived);
        if (h && next.day <= dayOf(now()) && next.day >= h.start && !s.logs.some((l) => l.habitId === h.id && l.day === next.day && !l.deleted)) {
          const log = makeLog(h.id, next.day, isBinary(h.kind) ? 1 : targetOn(h, next.day));
          s = { ...s, logs: [...s.logs, log] }; next.logId = log.id;
        }
      }
      // El ánimo de la entrada también cuenta en Bienestar, salvo que ese día ya tenga uno.
      if (next.mood && next.mood !== old?.mood && !s.checkins.find((c) => c.day === next.day)?.mood) {
        const c = s.checkins.find((x) => x.day === next.day);
        s = { ...s, checkins: put(s.checkins, { ...c, day: next.day, mood: next.mood, updatedAt: stamp() }, (x) => x.day === next.day) };
      }
      commit({ ...s, entries: put(s.entries, next, (x) => x.id === e.id) });
    },
    removeEntry(id) {
      const old = state.entries.find((x) => x.id === id);
      if (old) commit(unlink({ ...state, entries: state.entries.filter((x) => x.id !== id) }, old));
    },
    saveNotebook(n) {
      const next = { ...n, name: n.name.trim(), updatedAt: stamp() };
      check(notebookSchema, next);
      if (state.notebooks.some((x) => x.id !== n.id && x.name.toLocaleLowerCase('es') === next.name.toLocaleLowerCase('es'))) throw new Error('Ya tienes un cuaderno con ese nombre');
      if (state.notebooks.length >= 40 && !state.notebooks.some((x) => x.id === n.id)) throw new Error('Puedes tener hasta 40 cuadernos');
      // Lo privado tampoco se asoma en «Una línea al día».
      commit({ ...state, notebooks: put(state.notebooks, next, (x) => x.id === n.id), entries: next.hidden ? state.entries.map((e) => (e.notebook === n.id && e.line ? { ...e, line: undefined, updatedAt: stamp() } : e)) : state.entries });
    },
    savePaper(p) {
      const next = { ...p, name: p.name.trim(), updatedAt: stamp() };
      check(ownPaperSchema, next);
      if (state.papers.some((x) => x.id !== p.id && x.name.toLocaleLowerCase('es') === next.name.toLocaleLowerCase('es'))) throw new Error('Ya tienes un papel con ese nombre');
      if (state.papers.length >= 40 && !state.papers.some((x) => x.id === p.id)) throw new Error('Puedes tener hasta 40 papeles propios');
      commit({ ...state, papers: put(state.papers, next, (x) => x.id === p.id) });
    },
    removePaper: (id) => commit({ ...state, papers: state.papers.filter((p) => p.id !== id) }),
    removeNotebook: (id) => commit({ ...state, notebooks: state.notebooks.filter((n) => n.id !== id), entries: state.entries.map((e) => (e.notebook === id ? { ...e, notebook: undefined, updatedAt: stamp() } : e)) }),
    setScore(day, area, score) {
      // La primera calificación del día parte de la evaluación anterior.
      const last = latestWheel(state, day);
      const scores = { ...last?.scores, [area]: Math.min(10, Math.max(1, Math.round(score))) };
      commit({ ...state, wheels: put(state.wheels, { day, scores, updatedAt: stamp() }, (x) => x.day === day) });
    },
    setAreas(areas) { check(stateSchema.shape.areas, areas); commit({ ...state, areas: areas.map((a) => ({ ...a, name: a.name.trim() })) }); },
    saveGoal(g) {
      const old = state.goals.find((x) => x.id === g.id), next: Goal = { ...g, name: g.name.trim(), updatedAt: stamp() };
      if (old) next.days = goalDays(old, g, dayOf(now()));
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
    shiftNode(id, by) {
      const n = state.map.find((x) => x.id === id); if (!n?.parent) return;
      const list = branchesOf(state.map, n.parent), at = list.findIndex((x) => x.id === id), to = at + by;
      if (to < 0 || to >= list.length) return;
      list.splice(to, 0, ...list.splice(at, 1));
      const place = new Map(list.map((x, i) => [x.id, i]));
      commit({ ...state, map: state.map.map((x) => (place.has(x.id) && x.order !== place.get(x.id) ? { ...x, order: place.get(x.id), updatedAt: stamp() } : x)) });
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
    sealLetter(l) {
      if (state.letters.some((x) => x.id === l.id)) throw new Error('Esta carta ya está sellada');
      const next: Letter = { id: l.id, title: l.title.trim(), text: l.text.trim(), opens: l.opens, written: dayOf(now()), updatedAt: stamp() };
      check(letterSchema, next); commit({ ...state, letters: [...state.letters, next] });
    },
    openLetter(id) {
      const l = state.letters.find((x) => x.id === id); if (!l || l.opened) return;
      if (l.opens > dayOf(now())) throw new Error('Todavía no es el día de abrirla');
      commit({ ...state, letters: state.letters.map((x) => (x.id === id ? { ...x, opened: stamp(), updatedAt: stamp() } : x)) });
    },
    removeLetter: (id) => commit({ ...state, letters: state.letters.filter((l) => l.id !== id) }),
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
    removeHabit(id) {
      const h = state.habits.find((x) => x.id === id);
      if (!h) return;
      const idx = logIndex(state), today = dayOf(now()), at = stamp();
      const goals = state.goals.map((g) => {
        if (g.habitId !== id) return g;
        const days = { ...g.days };
        for (const [d, v] of idx.get(id) ?? []) {
          const by = d < g.start || d > today || (g.due && d > g.due) ? 0 : isBinary(h.kind) ? Number(isMet(h, idx, d)) : v;
          if (by) days[d] = (days[d] ?? 0) + by;
        }
        const { habitId: _, ...rest } = g;
        return { ...rest, manual: Math.min(1_000_000, goalProgress(g, state.habits, idx, today).value), days, updatedAt: at };
      });
      const routines = state.routines.flatMap((r) => {
        const items = r.items.filter((i) => i.habitId !== id);
        return items.length === r.items.length ? [r] : items.length ? [{ ...r, items, updatedAt: at }] : [];
      });
      const settings = state.settings.writingHabit === id ? { ...state.settings, writingHabit: undefined } : state.settings;
      commit({ ...state, settings, goals, routines, habits: state.habits.filter((x) => x.id !== id), logs: state.logs.filter((l) => l.habitId !== id) });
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
      commit(absorb(parsed.data));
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

/** Cambia el día en que empieza. Lo registrado antes se conserva, pero deja de contar. */
export function withStart(h: Habit, start: DayKey): Habit {
  if (start === h.start) return h;
  const list = [...h.schedules].sort((a, b) => (a.from < b.from ? -1 : 1)), at = Math.max(0, list.findLastIndex((s) => s.from <= start));
  return { ...h, start, schedules: list.slice(at).map((s, i) => (i ? s : { ...s, from: start })) };
}

/** «Empieza el 5 de enero», solo si todavía no empieza. */
export const startText = (h: Pick<Habit, 'start'>, today: DayKey) =>
  h.start > today ? `Empieza el ${formatDay(h.start, { day: 'numeric', month: 'long', ...(h.start.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })}` : '';

/** Inicios a un toque. */
export const startPicks = (today: DayKey): [DayKey, string][] => {
  const next = addDays(today, 1), monday = addDays(weekStart(today), 7);
  return [[today, 'Hoy'], [next, 'Mañana'], ...(monday === next ? [] : [[monday, 'El próximo lunes'] as [DayKey, string]])];
};
