import type { DayKey } from './dates';
import { habitsFor, isBinary, isMet, valueOn, type Habit, type LogIndex } from './habits';
import type { Routine } from './schema';
import type { Store } from './store';

export interface RoutineToday { due: Habit[]; done: number; pct: number | null }

/** Avance de una rutina hoy. Lee los registros de sus hábitos, así que nada se registra dos veces. */
export function routineToday(r: Routine, habits: Habit[], idx: LogIndex, today: DayKey): RoutineToday {
  const active = r.items.flatMap((i) => habits.find((h) => h.id === i.habitId && !h.archived) ?? []);
  // Los descansos y las pausas no cuentan en contra.
  const ids = new Set(habitsFor(active, idx, today, today).map((h) => h.id)), due = active.filter((h) => ids.has(h.id));
  const done = due.filter((h) => isMet(h, idx, today)).length;
  return { due, done, pct: due.length ? Math.round((done / due.length) * 100) : null };
}

/** Registra lo que midió el temporizador: suma los minutos o marca el hábito. */
export function logTimer(store: Store, h: Habit, idx: LogIndex, day: DayKey, minutes: number): void {
  if (h.unit === 'min') store.addLog(h.id, day, minutes);
  else if (isBinary(h.kind) && !isMet(h, idx, day)) store.toggle(h, day, true);
}
/** Solo tienen temporizador los hábitos que se miden en minutos o que se marcan. */
export const canTime = (h: Habit) => h.unit === 'min' || h.kind === 'check' || h.kind === 'frequency';
export const undoDay = (store: Store, h: Habit, idx: LogIndex, day: DayKey) => { const v = valueOn(h, idx, day); return () => store.setDay(h.id, day, v ?? null); };
export const timeText = (at: string) => new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' }).format(new Date(2027, 0, 1, Number(at.slice(0, 2)), Number(at.slice(3))));
export const clockText = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
