import { diffDays, type DayKey } from './dates';
import { isBinary, isMet, type Habit, type LogIndex } from './habits';
import type { Goal } from './schema';

export interface GoalProgress { value: number; pct: number; done: boolean; daysLeft: number | null }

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
  return { value, pct: Math.min(100, Math.floor(ratio * 100)), done: ratio >= 1, daysLeft: g.due ? diffDays(g.due, today) : null };
}

/** Solo se vinculan unidades compatibles: un hábito de marcar cuenta días y los demás conservan su unidad. */
export function goalUnitFor(h: Habit): string {
  return isBinary(h.kind) ? 'días' : h.unit;
}
