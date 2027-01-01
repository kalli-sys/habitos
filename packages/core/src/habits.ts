import { addDays, diffDays, monthEnd, monthStart, weekStart, weekday, type DayKey } from './dates';
import type { AreaId } from './tokens';

export type HabitKind = 'check' | 'quantity' | 'duration' | 'accumulate' | 'abstain' | 'limit' | 'frequency' | 'progressive' | 'reduction';

export const kindInfo: Record<HabitKind, { label: string; /** Qué significa, en una línea. */ about: string; example: string; unit: string; target: number; step: number }> = {
  check: { label: 'Cumplimiento', about: 'Lo hiciste o no: se marca con un toque.', example: 'Tender la cama', unit: '', target: 1, step: 1 },
  quantity: { label: 'Cantidad', about: 'Te pones un número al día y anotas cuánto hiciste.', example: 'Leer 20 páginas', unit: 'páginas', target: 20, step: 5 },
  duration: { label: 'Duración', about: 'Cuenta los minutos que le dedicas cada día.', example: 'Meditar 15 minutos', unit: 'min', target: 15, step: 5 },
  accumulate: { label: 'Acumulativo', about: 'Vas sumando de a poco durante el día hasta llegar al total.', example: 'Beber 2,000 ml de agua', unit: 'ml', target: 2000, step: 250 },
  abstain: { label: 'Abstinencia', about: 'Algo que quieres evitar: marcas el día si no lo hiciste.', example: 'No consumir refresco', unit: '', target: 1, step: 1 },
  limit: { label: 'Límite', about: 'Se permite, pero con un máximo al día. Cumples si no te pasas.', example: 'Redes sociales, máximo 30 minutos', unit: 'min', target: 30, step: 5 },
  frequency: { label: 'Frecuencia', about: 'No es diario: lo haces cierto número de veces por semana o por mes.', example: 'Entrenar 4 veces por semana', unit: '', target: 1, step: 1 },
  progressive: { label: 'Progresivo', about: 'Empiezas con poco y el objetivo sube solo cada semana.', example: 'Aumentar minutos de ejercicio', unit: 'min', target: 20, step: 5 },
  reduction: { label: 'Reducción', about: 'El máximo permitido baja solo cada semana, para dejarlo poco a poco.', example: 'Bajar poco a poco el azúcar', unit: 'g', target: 50, step: 5 },
};

export type Rule =
  | { type: 'daily' }
  | { type: 'weekdays'; days: number[] }
  | { type: 'perWeek'; times: number }
  | { type: 'perMonth'; times: number }
  /** Cada cierto tiempo, contado desde el inicio del hábito. */
  | { type: 'every'; n: number; unit: 'day' | 'week' | 'month' };

/** Versión de la frecuencia. Cambiarla agrega otra versión, por lo que el historial anterior se conserva. */
export interface Schedule {
  from: DayKey;
  rule: Rule;
  target: number;
  /** Cambio gradual del objetivo: suma `delta` cada `everyWeeks` semanas hasta `until`. */
  ramp?: { delta: number; everyWeeks: number; until: number };
}
export interface Pause { from: DayKey; to: DayKey }

export interface Habit {
  id: string;
  name: string;
  motivation: string;
  icon: string;
  area: AreaId;
  /** Categoría propia. Sustituye el nombre del área. */
  category?: string;
  /** Tipo propio: un nombre sobre una de las formas de medir de `kind`. */
  kindName?: string;
  kind: HabitKind;
  unit: string;
  step: number;
  start: DayKey;
  end?: DayKey;
  schedules: Schedule[];
  pauses: Pause[];
  archived: boolean;
  updatedAt: string;
}

export interface Log {
  id: string;
  habitId: string;
  day: DayKey;
  value: number;
  at: string;
  updatedAt: string;
  /** Borrado lógico: permite deshacer y sincronizar la eliminación. */
  deleted?: boolean;
}

export type DayStatus = 'completed' | 'partial' | 'pending' | 'missed' | 'paused' | 'rest' | 'none';
export const statusNames: Record<DayStatus, string> = {
  completed: 'Completado', partial: 'Parcial', pending: 'Pendiente', missed: 'Sin cumplir',
  paused: 'Pausado', rest: 'Descanso', none: 'Sin programar',
};

/** Índice de registros por hábito y día, para no recorrer todo el historial en cada consulta. */
export type LogIndex = Map<string, Map<DayKey, number>>;
export function indexLogs(logs: Log[]): LogIndex {
  const idx: LogIndex = new Map();
  for (const l of logs) {
    if (l.deleted) continue;
    let days = idx.get(l.habitId);
    if (!days) idx.set(l.habitId, (days = new Map()));
    days.set(l.day, (days.get(l.day) ?? 0) + l.value);
  }
  return idx;
}

export function scheduleOn(h: Habit, day: DayKey): Schedule {
  let best = h.schedules[0]!;
  for (const s of h.schedules) if (s.from <= day && s.from >= best.from) best = s;
  return best;
}

export function targetOn(h: Habit, day: DayKey): number {
  const s = scheduleOn(h, day);
  if (!s.ramp) return s.target;
  const steps = Math.max(0, Math.floor(diffDays(day, s.from) / (7 * s.ramp.everyWeeks)));
  const t = s.target + steps * s.ramp.delta;
  return s.ramp.delta >= 0 ? Math.min(t, s.ramp.until) : Math.max(t, s.ramp.until);
}

const isCeiling = (k: HabitKind) => k === 'limit' || k === 'reduction';
/** Se registra con un toque y no lleva cantidad. */
export const isBinary = (k: HabitKind) => k === 'check' || k === 'abstain' || k === 'frequency';
export const isPeriodic = (r: Rule): r is Extract<Rule, { times: number }> => r.type === 'perWeek' || r.type === 'perMonth';
export const isPaused = (h: Habit, day: DayKey) => h.pauses.some((p) => p.from <= day && day <= p.to);
export const isActive = (h: Habit, day: DayKey) => day >= h.start && (!h.end || day <= h.end);

/** El turno número `k` de una frecuencia de cada cierto tiempo. Un mes más corto usa su último día. */
export function dueDate(r: Extract<Rule, { type: 'every' }>, start: DayKey, k: number): DayKey {
  if (r.unit !== 'month') return addDays(start, k * r.n * (r.unit === 'week' ? 7 : 1));
  const m = Number(start.slice(0, 4)) * 12 + Number(start.slice(5, 7)) - 1 + k * r.n, first = `${String(Math.floor(m / 12)).padStart(4, '0')}-${String((m % 12) + 1).padStart(2, '0')}-01`, last = monthEnd(first), day = first.slice(0, 8) + start.slice(8);
  return day < last ? day : last;
}
/** Si la frecuencia pide ese día. Las de «veces por semana o mes» no piden un día concreto. */
export function fallsOn(h: Habit, day: DayKey): boolean {
  const r = scheduleOn(h, day).rule;
  if (r.type === 'weekdays') return r.days.includes(weekday(day));
  if (r.type !== 'every') return true;
  const months = (Number(day.slice(0, 4)) - Number(h.start.slice(0, 4))) * 12 + Number(day.slice(5, 7)) - Number(h.start.slice(5, 7));
  const k = r.unit === 'month' ? months / r.n : diffDays(day, h.start) / (r.n * (r.unit === 'week' ? 7 : 1));
  return Number.isInteger(k) && k >= 0 && dueDate(r, h.start, k) === day;
}

/** `undefined` si no hay registro. En los límites, 0 es un registro válido. */
export function valueOn(h: Habit, idx: LogIndex, day: DayKey): number | undefined {
  return idx.get(h.id)?.get(day);
}

export function isMet(h: Habit, idx: LogIndex, day: DayKey): boolean {
  const v = valueOn(h, idx, day);
  if (v === undefined) return false;
  return isCeiling(h.kind) ? v <= targetOn(h, day) : v >= targetOn(h, day);
}

export function statusOn(h: Habit, idx: LogIndex, day: DayKey, today: DayKey): DayStatus {
  if (!isActive(h, day) || day > today) return 'none';
  const v = valueOn(h, idx, day);
  if (isMet(h, idx, day)) return 'completed';
  // Un límite superado ya no puede cumplirse ese día.
  if (v !== undefined && isCeiling(h.kind)) return 'missed';
  if (v) return 'partial';
  if (isPaused(h, day)) return 'paused';
  const { rule } = scheduleOn(h, day);
  if (!fallsOn(h, day)) return 'rest';
  // Los hábitos por periodo no exigen un día concreto: se evalúan por semana o mes.
  if (isPeriodic(rule)) return day === today && !periodMet(h, idx, day) ? 'pending' : 'rest';
  return day === today ? 'pending' : 'missed';
}

interface Period { from: DayKey; to: DayKey; required: number; done: number }

function periodOf(h: Habit, idx: LogIndex, day: DayKey): Period {
  const monthly = scheduleOn(h, day).rule.type === 'perMonth';
  const from = monthly ? monthStart(day) : weekStart(day);
  const to = monthly ? monthEnd(day) : addDays(from, 6);
  let available = 0, done = 0, length = 0, times = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    length++;
    if (isMet(h, idx, d)) done++;
    if (!isActive(h, d) || isPaused(h, d)) continue;
    available++;
    const r = scheduleOn(h, d).rule;
    if (isPeriodic(r)) times = r.times;
  }
  // Una semana incompleta (inicio, final o pausa) exige solo la parte proporcional.
  const required = available === 0 ? 0 : Math.min(available, Math.max(1, Math.round((times * available) / length)));
  return { from, to, required, done };
}
const periodMet = (h: Habit, idx: LogIndex, day: DayKey) => {
  const p = periodOf(h, idx, day);
  return p.done >= p.required;
};

export type StreakUnit = 'días' | 'semanas' | 'meses';
export interface Streak { current: number; best: number; unit: StreakUnit }

/**
 * Racha de un hábito. Descansos y pausas no la rompen ni la aumentan; lo pendiente de hoy tampoco la rompe.
 * En hábitos semanales o mensuales se cuentan periodos cumplidos, no días.
 */
export function streakOf(h: Habit, idx: LogIndex, today: DayKey): Streak {
  const rule = scheduleOn(h, today).rule;
  const unit: StreakUnit = rule.type === 'perWeek' ? 'semanas' : rule.type === 'perMonth' ? 'meses' : 'días';
  const last = h.end && h.end < today ? h.end : today;
  let run = 0, best = 0, runUnit: StreakUnit | null = null;
  const bump = (u: StreakUnit) => {
    // Al cambiar entre frecuencia diaria y semanal la cuenta empieza de nuevo: no son comparables.
    run = runUnit === u ? run + 1 : 1;
    runUnit = u;
    if (u === unit) best = Math.max(best, run);
  };
  for (let d = h.start; d <= last; d = addDays(d, 1)) {
    const r = scheduleOn(h, d).rule;
    if (isPeriodic(r)) {
      const p = periodOf(h, idx, d);
      if (p.required > 0) {
        if (p.done >= p.required) bump(r.type === 'perWeek' ? 'semanas' : 'meses');
        else if (p.to < today) run = 0;
      }
      d = p.to;
      continue;
    }
    const st = statusOn(h, idx, d, today);
    if (st === 'completed') bump('días');
    else if (st === 'missed' || (st === 'partial' && d !== today)) run = 0;
  }
  return { current: runUnit === unit ? run : 0, best, unit };
}

export interface Rate { done: number; due: number; pct: number | null }

/** Porcentaje cumplido entre dos días. Lo pendiente, pausado, futuro o de descanso no cuenta. */
export function consistency(h: Habit, idx: LogIndex, from: DayKey, to: DayKey, today: DayKey): Rate {
  let done = 0, due = 0;
  const first = from > h.start ? from : h.start;
  const last = to < today ? to : today;
  for (let d = first; d <= last; d = addDays(d, 1)) {
    if (isPeriodic(scheduleOn(h, d).rule)) {
      const p = periodOf(h, idx, d);
      if (p.to < today || p.done >= p.required) {
        done += Math.min(p.done, p.required);
        due += p.required;
      }
      d = p.to;
      continue;
    }
    const st = statusOn(h, idx, d, today);
    if (st === 'completed') { done++; due++; }
    else if (st === 'missed' || (st === 'partial' && d !== today)) due++;
  }
  return { done, due, pct: due ? Math.round((done / due) * 100) : null };
}

/** Hábitos que corresponden a un día: los exigibles y los que ya tienen registro. */
export function habitsFor(habits: Habit[], idx: LogIndex, day: DayKey, today: DayKey): Habit[] {
  return habits.filter((h) => !h.archived && ['completed', 'partial', 'pending', 'missed'].includes(statusOn(h, idx, day, today)));
}

/** Avance del día en 0..1; una cantidad a medias aporta su fracción. */
export function progressOn(h: Habit, idx: LogIndex, day: DayKey): number {
  const v = valueOn(h, idx, day);
  if (v === undefined) return 0;
  if (isCeiling(h.kind)) return isMet(h, idx, day) ? 1 : 0;
  return Math.min(1, v / targetOn(h, day));
}

/** Intensidad del mapa anual: parte de los hábitos del día que se completaron, o null si no había ninguno. */
export function dayIntensity(habits: Habit[], idx: LogIndex, day: DayKey, today: DayKey): number | null {
  let due = 0, done = 0;
  for (const h of habits) {
    const st = statusOn(h, idx, day, today);
    if (st === 'completed') { due++; done++; }
    else if (st === 'partial' || st === 'missed' || st === 'pending') due++;
  }
  return due ? done / due : null;
}

/** Días seguidos con al menos un hábito completado. Un día sin nada programado no la rompe. */
export function activeDayStreak(habits: Habit[], idx: LogIndex, today: DayKey): { current: number; best: number } {
  const starts = habits.map((h) => h.start).sort();
  if (!starts[0]) return { current: 0, best: 0 };
  let run = 0, best = 0;
  for (let d = starts[0]; d <= today; d = addDays(d, 1)) {
    const v = dayIntensity(habits, idx, d, today);
    if (v) best = Math.max(best, ++run);
    else if (v === 0 && d !== today) run = 0;
  }
  return { current: run, best };
}

export function ruleText(r: Rule): string {
  const names = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  if (r.type === 'daily') return 'Todos los días';
  if (r.type === 'weekdays') return [...r.days].sort().map((d) => names[d]).join(', ');
  if (r.type === 'every') { const [one, many] = { day: ['día', 'días'], week: ['semana', 'semanas'], month: ['mes', 'meses'] }[r.unit]; return r.n === 1 ? `Cada ${one}` : `Cada ${r.n} ${many}`; }
  const every = r.type === 'perWeek' ? 'semana' : 'mes';
  return r.times === 1 ? `1 vez por ${every}` : `${r.times} veces por ${every}`;
}

export const formatNumber = (n: number) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 }).format(n);

export function targetText(h: Habit, day: DayKey): string {
  if (isBinary(h.kind)) return '';
  const t = `${formatNumber(targetOn(h, day))} ${h.unit}`.trim();
  return isCeiling(h.kind) ? `máximo ${t}` : t;
}
