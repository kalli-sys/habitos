import { addDays, weekday, type DayKey } from './dates';
import type { Habit, Log } from './habits';
import { emptyState, type AppState } from './store';

/** Datos ficticios para la vista previa. Son deterministas: la misma fecha produce siempre lo mismo. */
export function sampleState(today: DayKey): AppState {
  const start = addDays(today, -200);
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const stamp = `${today}T12:00:00.000Z`;
  const base = { motivation: '', start, pauses: [], archived: false, updatedAt: stamp };
  const daily = { type: 'daily' } as const;
  const habits: Habit[] = [
    { ...base, id: id(1), name: 'Leer', icon: 'book', area: 'learning', kind: 'quantity', unit: 'páginas', step: 5, motivation: 'Terminar 30 libros en 2027.', schedules: [{ from: start, rule: daily, target: 20 }] },
    { ...base, id: id(2), name: 'Meditar', icon: 'flower', area: 'wellness', kind: 'duration', unit: 'min', step: 5, schedules: [{ from: start, rule: daily, target: 10 }] },
    { ...base, id: id(3), name: 'Entrenamiento', icon: 'dumbbell', area: 'health', kind: 'frequency', unit: '', step: 1, schedules: [{ from: start, rule: { type: 'perWeek', times: 4 }, target: 1 }] },
    { ...base, id: id(4), name: 'Escribir en mi diario', icon: 'pen', area: 'journal', kind: 'check', unit: '', step: 1, schedules: [{ from: start, rule: daily, target: 1 }] },
    { ...base, id: id(5), name: 'Beber agua', icon: 'droplet', area: 'water', kind: 'accumulate', unit: 'ml', step: 250, schedules: [{ from: start, rule: daily, target: 2000 }] },
    { ...base, id: id(6), name: 'Aprender francés', icon: 'languages', area: 'growth', kind: 'duration', unit: 'min', step: 5, schedules: [{ from: start, rule: { type: 'weekdays', days: [0, 1, 2, 3, 4] }, target: 15 }] },
  ];
  const odds = [0.87, 0.91, 0.62, 0.66, 0.93, 0.8];
  const logs: Log[] = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let n = 1000;
  const push = (h: Habit, day: DayKey, value: number) =>
    logs.push({ id: id(n++), habitId: h.id, day, value, at: `${day}T18:00:00.000Z`, updatedAt: `${day}T18:00:00.000Z` });
  for (let i = 200; i > 0; i--) {
    const day = addDays(today, -i);
    // La constancia mejora con el tiempo; algunos días antiguos quedan vacíos.
    const lift = ((200 - i) / 200) * 0.24 - 0.18;
    if (rnd() < 0.05 && i > 24) continue;
    habits.forEach((h, k) => {
      const r = rnd();
      if (h.id === id(6) && weekday(day) > 4) return;
      const target = h.schedules[0]!.target;
      if (r < odds[k]! + lift) push(h, day, target);
      else if (r < 0.97 && target > 1) push(h, day, Math.max(h.step, Math.round((target * 0.5) / h.step) * h.step));
    });
  }
  push(habits[1]!, today, 10);
  push(habits[3]!, today, 1);
  push(habits[4]!, today, 1250);
  push(habits[0]!, today, 10);
  return { ...emptyState(), habits, logs };
}
