import type { DayKey } from './dates';
import { addDays, diffDays, weekday } from './dates';
import type { GoalProgress } from './goals';
import { formatNumber, habitsFor, isActive, isMet, isPaused, isPeriodic, progressOn, scheduleOn, type Habit, type LogIndex } from './habits';
import type { Goal } from './schema';

/** Cómo va un día: hábitos que tocan, cuántos se cumplieron y el avance de 0 a 100. */
export function dayProgress(habits: Habit[], idx: LogIndex, day: DayKey, today: DayKey) {
  const due = habitsFor(habits.filter((h) => !h.archived), idx, day, today);
  return { due, done: due.filter((h) => isMet(h, idx, day)).length, pct: due.length ? Math.round((due.reduce((a, h) => a + progressOn(h, idx, day), 0) / due.length) * 100) : 0 };
}

/** Un día en la gráfica de puntos: lo cumplido, lo que tocaba y, en los días que vienen, lo programado. */
export interface DayColumn { day: DayKey; done: number; due: number; ahead: boolean }
export function dayColumns(habits: Habit[], idx: LogIndex, from: DayKey, to: DayKey, today: DayKey): DayColumn[] {
  const live = habits.filter((h) => !h.archived), out: DayColumn[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (d <= today) { const { due, done } = dayProgress(live, idx, d, today); out.push({ day: d, done, due: due.length, ahead: false }); continue; }
    // Los hábitos por semana o por mes no tienen un día fijo, así que no se cuentan por adelantado.
    const due = live.filter((h) => { if (!isActive(h, d) || isPaused(h, d)) return false; const { rule } = scheduleOn(h, d); return !isPeriodic(rule) && (rule.type !== 'weekdays' || rule.days.includes(weekday(d))); });
    out.push({ day: d, done: 0, due: due.length, ahead: true });
  }
  return out;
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

const minutes = (at: string) => Number(at.slice(0, 2)) * 60 + Number(at.slice(3));
/** Horas entre dormir y despertar. Si despertar es antes en el reloj, la noche cruzó la medianoche. */
export const sleptHours = (from: string, to: string) => Math.round((((minutes(to) - minutes(from) + 1440) % 1440) / 60) * 100) / 100;
/** «7 h 30 min»; sin los minutos cuando son cero. */
export function hoursText(hours: number): string {
  const m = Math.round(hours * 60), h = Math.floor(m / 60);
  return [(h > 0 || m === 0) && `${h} h`, m % 60 > 0 && `${m % 60} min`].filter(Boolean).join(' ');
}
