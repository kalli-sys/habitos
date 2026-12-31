import { addDays, diffDays, weekday, type DayKey } from './dates';
import { isBinary, isMet, type Habit, type LogIndex } from './habits';
import type { Goal } from './schema';

export interface GoalProgress { value: number; /** 1 es cumplida; puede pasar de ahí. */ ratio: number; pct: number; done: boolean; daysLeft: number | null }

/** Avance de una meta: lo anotado a mano más lo que registra su hábito vinculado desde el inicio. */
export function goalProgress(g: Goal, habits: Habit[], idx: LogIndex, today: DayKey): GoalProgress {
  let value = g.manual;
  const h = habits.find((x) => x.id === g.habitId);
  if (h) {
    for (const [day, v] of idx.get(h.id) ?? []) {
      if (day < g.start || day > today || (g.due && day > g.due)) continue;
      // Un hábito que solo se marca aporta un día cumplido; los demás, su cantidad.
      value += isBinary(h.kind) ? (isMet(h, idx, day) ? 1 : 0) : v;
    }
  }
  // Las etapas mandan cuando no hay otra forma de medir el avance.
  const steps = g.steps.length && !h && !g.manual ? g.steps.filter((s) => s.done).length / g.steps.length : null;
  const ratio = steps ?? value / g.target;
  return { value, ratio, pct: Math.min(100, Math.floor(ratio * 100)), done: ratio >= 1, daysLeft: g.due ? diffDays(g.due, today) : null };
}

/** Solo se vinculan unidades compatibles: un hábito de marcar cuenta días y los demás conservan su unidad. */
export function goalUnitFor(h: Habit): string {
  return isBinary(h.kind) ? 'días' : h.unit;
}

/** Suma a hoy lo que cambió a mano entre dos versiones de la meta. Deshacer un cambio también lo quita del día. */
export function goalDays(old: Goal, next: Goal, today: DayKey): Record<DayKey, number> | undefined {
  const steps = (g: Goal) => g.steps.filter((s) => s.done).length, by = next.manual - old.manual || steps(next) - steps(old);
  if (!by) return old.days;
  const { [today]: had = 0, ...rest } = old.days ?? {}, now = Math.round((had + by) * 1000) / 1000;
  return now > 0 ? { ...rest, [today]: now } : rest;
}

/** `done` cumplido, `some` con avance, `empty` sin registro y `out` fuera de la meta o por venir. */
export type GoalDayState = 'done' | 'some' | 'empty' | 'out';
export interface GoalDay { day: DayKey; col: number; row: number; state: GoalDayState; value: number }
export interface GoalYear { year: number; done: number; cols: number; days: GoalDay[]; months: { col: number; month: number }[] }
/** Un bloque por año, del más reciente al primero: una columna por semana y un punto por día, de lunes a domingo. */
export function goalCalendar(g: Goal, habits: Habit[], idx: LogIndex, today: DayKey): GoalYear[] {
  const h = habits.find((x) => x.id === g.habitId), logs = h && idx.get(h.id), first = Object.keys(g.days ?? {}).reduce((a, d) => (d < a ? d : a), g.start), start = h ? g.start : first, end = g.due && g.due < today ? g.due : today;
  const last = Number(today.slice(0, 4)), out: GoalYear[] = [];
  for (let year = last; year >= Math.min(last, Number(start.slice(0, 4))); year--) {
    const from = `${year}-01-01`, lead = weekday(from), days: GoalDay[] = [], months: GoalYear['months'] = [];
    let done = 0;
    for (let i = 0, d = from; d.startsWith(String(year)); d = addDays(from, ++i)) {
      const at = i + lead, col = Math.floor(at / 7), inside = d >= start && d <= end, value = !inside ? 0 : h ? logs?.get(d) ?? 0 : g.days?.[d] ?? 0;
      const state: GoalDayState = !inside ? 'out' : (h ? isMet(h, idx, d) : value > 0) ? 'done' : value > 0 ? 'some' : 'empty';
      if (state === 'done') done++;
      if (d.endsWith('-01')) months.push({ col: at % 7 ? col + 1 : col, month: Number(d.slice(5, 7)) });
      days.push({ day: d, col, row: at % 7, state, value });
    }
    out.push({ year, done, cols: days[days.length - 1]!.col + 1, days, months });
  }
  return out;
}
export const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
/** Texto del día elegido en el calendario. */
export const goalDayText = (x: GoalDay, g: Goal, habit: Habit | undefined, amount: (n: number) => string): string => (x.state === 'out' ? 'Fuera de esta meta' : x.state === 'empty' ? 'Sin registro' : habit && isBinary(habit.kind) ? 'Cumplido' : !habit ? `Avanzaste ${amount(x.value)}` : `${amount(x.value)}${g.unit ? ` ${g.unit}` : ''}${x.state === 'done' ? ', cumplido' : ''}`);
