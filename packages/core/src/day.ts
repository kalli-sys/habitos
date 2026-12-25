import type { DayKey } from './dates';
import { diffDays } from './dates';
import type { GoalProgress } from './goals';
import { formatNumber, habitsFor, isMet, progressOn, type Habit, type LogIndex } from './habits';
import type { Goal } from './schema';

/** Cómo va un día: hábitos que tocan, cuántos se cumplieron y el avance de 0 a 100. */
export function dayProgress(habits: Habit[], idx: LogIndex, day: DayKey, today: DayKey) {
  const due = habitsFor(habits.filter((h) => !h.archived), idx, day, today);
  return { due, done: due.filter((h) => isMet(h, idx, day)).length, pct: due.length ? Math.round((due.reduce((a, h) => a + progressOn(h, idx, day), 0) / due.length) * 100) : 0 };
}

/** Compara el avance con el tiempo transcurrido. Sin fecha límite no hay ritmo que medir. */
export function goalPace(g: Goal, p: GoalProgress, today: DayKey): 'done' | 'ahead' | 'steady' | 'behind' | null {
  if (p.done) return 'done';
  if (!g.due || g.due < today) return null;
  const spent = Math.max(0, diffDays(today, g.start)) / Math.max(1, diffDays(g.due, g.start));
  const gap = p.pct / 100 - spent;
  return gap > 0.03 ? 'ahead' : gap >= -0.05 ? 'steady' : 'behind';
}
export const paceNames = { done: 'Cumplida', ahead: 'Vas adelante del plan', steady: 'Vas a buen ritmo', behind: 'Un poco más cada semana te acerca' } as const;
export const greeting = (hour: number) => (hour >= 5 && hour < 12 ? 'Buenos días' : hour >= 12 && hour < 19 ? 'Buenas tardes' : 'Buenas noches');

/** El agua en mililitros se cuenta en vasos de 250, que es como se registra. */
export const inGlasses = (h: Habit) => h.unit === 'ml' && h.step === 250;
/** «10 de 20 páginas», «5 de 8 vasos». */
export function amountText(h: Habit, value: number, target: number): string {
  const k = inGlasses(h) ? 250 : 1;
  return `${formatNumber(value / k)} de ${formatNumber(target / k)} ${k > 1 ? 'vasos' : h.unit}`;
}
/** Lo que suma un toque: «+5», «+1 vaso». */
export const stepText = (h: Habit): string => (inGlasses(h) ? '+1' : `+${formatNumber(h.step)}`);
