import { newEntry } from './journal';
import { addDays, weekday, type DayKey } from './dates';
import type { Habit, Log } from './habits';
import { DEFAULT_AREAS, type Goal, type MapNode } from './schema';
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
    { ...base, id: id(7), name: 'Moverme', icon: 'footprints', area: 'health', kind: 'duration', unit: 'min', step: 5, schedules: [{ from: start, rule: daily, target: 30 }] },
  ];
  const odds = [0.87, 0.91, 0.62, 0.66, 0.93, 0.8, 0.78];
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
  push(habits[6]!, today, 10);
  const year = Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0);
  const rest = [7.5, 8, 6.5, 7.8, 8.2, 7.2, 7.7];
  const sleep = rest.map((hours, i) => ({ day: addDays(today, -i), hours, ...(i === 0 && { from: '23:15', to: '06:45' }), updatedAt: stamp }));
  const checkins = [4, 3, 4, 5, 4, 2, 4, 4, 3, 5, 4, 4, 3, 4].map((mood, i) => ({ day: addDays(today, -i - 1), mood, energy: Math.min(5, Math.max(1, mood - (i % 3) + 1)), updatedAt: stamp }));
  const entries = [
    newEntry(id(301), addDays(today, -1), { title: 'Un paseo largo', icon: '🌿', text: 'Caminé por el parque al atardecer. _Me hizo falta_ y lo disfruté.\n\n> ¿Qué momento te gustaría conservar?\nLa luz entre los árboles y **no haber mirado el teléfono**.', mood: 4, place: 'Bosque de Chapultepec', geo: { lat: 19.4204, lng: -99.1819 }, tags: ['Paseos'], favorite: true }),
    newEntry(id(302), addDays(today, -3), { text: 'Avancé poco, pero avancé. También cuenta.', mood: 3, place: 'Coyoacán', geo: { lat: 19.3500, lng: -99.1620 }, tags: ['Crecimiento'] }),
    newEntry(id(303), addDays(today, -5), { title: 'Cena en familia', icon: '🍽️', text: 'Hoy cociné yo:\n- Sopa de tortilla\n- Pan de elote\n! La próxima vez, hacer el doble de sopa.', mood: 5, place: 'Puebla', geo: { lat: 19.0433, lng: -98.1981 }, tags: ['Familia'], song: { title: 'Sobremesa' } }),
  ].map((e) => ({ ...e, at: stamp, updatedAt: stamp }));
  const wheel = (day: DayKey, v: number[]) => ({ day, scores: Object.fromEntries(DEFAULT_AREAS.map((a, i) => [a.id, v[i]!])), updatedAt: stamp });
  const goal = (n: number, name: string, area: Habit['area'], target: number, unit: string, extra: Partial<Goal> = {}): Goal =>
    ({ id: id(n), name, area, target, unit, manual: 0, start, due: `${year}-12-31`, steps: [], archived: false, updatedAt: stamp, ...extra });
  const goals = [
    goal(51, 'Leer 6,000 páginas', 'learning', 6000, 'páginas', { habitId: id(1) }),
    goal(52, 'Entrenar 200 días', 'health', 200, 'días', { habitId: id(3) }),
    goal(53, 'Meditar 60 horas', 'wellness', 3600, 'min', { habitId: id(2) }),
    goal(54, 'Conocer 4 ciudades', 'goals', 4, 'ciudades', { manual: 1, steps: [{ id: id(61), name: 'Oaxaca', done: true }, { id: id(62), name: 'Mérida', done: false }, { id: id(63), name: 'Guanajuato', done: false }] }),
  ];
  const node = (n: number, label: string, parent?: number, goalId?: string): MapNode => ({ id: id(n), label, updatedAt: stamp, ...(parent && { parent: id(parent) }), ...(goalId && { goalId }) });
  const map = [
    node(70, `Mi enfoque ${year}`), node(71, 'Salud', 70, id(52)), node(72, 'Aprendizaje', 70, id(51)), node(73, 'Viajes', 70, id(54)), node(74, 'Relaciones', 70), node(75, 'Bienestar', 70, id(53)),
    node(80, 'Entrenar', 71), node(81, 'Dormir mejor', 71), node(82, 'Comer en casa', 71), node(83, 'Fuerza', 80), node(84, 'Resistencia', 80), node(85, 'Movilidad', 80),
    node(86, 'Lectura', 72), node(87, 'Francés', 72), node(88, 'México', 73), node(89, 'Europa', 73),
  ];
  return {
    ...emptyState(), habits, logs, sleep, checkins, entries, goals, map, notebooks: [
      { id: id(351), name: 'Viajes', icon: '🧭', template: 'Viaje', paper: 'travel', updatedAt: stamp }, { id: id(352), name: 'Gratitud', icon: '🌿', template: 'Gratitud', paper: 'gratitude', updatedAt: stamp },
    ],
    settings: { ...emptyState().settings, writingHabit: id(4) },
    routines: [
      { id: id(91), name: 'Rutina de mañana', at: '07:00', items: [{ habitId: id(2), minutes: 10 }, { habitId: id(5) }, { habitId: id(3) }], updatedAt: stamp },
      { id: id(92), name: 'Rutina de noche', at: '21:30', items: [{ habitId: id(1) }, { habitId: id(4) }], updatedAt: stamp },
    ],
    wheels: [wheel(addDays(today, -90), [6, 5, 8, 6, 7, 7, 4, 5]), wheel(addDays(today, -6), [8, 6, 9, 7, 8, 9, 5, 7])],
  };
}
