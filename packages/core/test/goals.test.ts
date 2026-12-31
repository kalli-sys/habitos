import { describe, expect, it } from 'vitest';
import { goalCalendar, goalDays, logIndex, sampleState, type Goal } from '../src';

const goal = (p: Partial<Goal> = {}): Goal => ({ id: '00000000-0000-4000-8000-0000000000aa', name: 'Viajar', area: 'goals', unit: 'ciudades', target: 4, manual: 0, start: '2025-11-10', steps: [], archived: false, updatedAt: '', ...p });
describe('calendario de una meta', () => {
  it('muestra un bloque por año con todos sus días', () => {
    const years = goalCalendar(goal({ days: { '2025-12-24': 1, '2026-01-01': 2 } }), [], new Map(), '2026-01-03');
    expect(years.map((y) => [y.year, y.days.length, y.done, y.months.length])).toEqual([[2026, 365, 1, 12], [2025, 365, 1, 12]]);
    // El 1 de enero de 2026 fue jueves.
    expect(years[0]!.days[0]).toMatchObject({ col: 0, row: 3, state: 'done', value: 2 });
    expect(years[0]!.days[1]!.state).toBe('empty'); expect(years[0]!.days[3]!.state).toBe('out'); expect(years[1]!.days[0]!.state).toBe('out');
  });
  it('con un hábito vinculado solo cuenta los días de la meta', () => {
    const today = '2026-12-31', s = sampleState(today), g = s.goals.find((x) => x.habitId)!, [y] = goalCalendar(g, s.habits, logIndex(s), today);
    expect(y!.done).toBeGreaterThan(20); expect(y!.days.filter((d) => d.day < g.start).every((d) => d.state === 'out')).toBe(true);
    expect(goalCalendar({ ...g, due: g.start }, s.habits, logIndex(s), today)[0]!.done).toBeLessThanOrEqual(1);
  });
  it('anota en el día lo que cambia a mano y deshacer lo quita', () => {
    const a = goal(), b = { ...a, manual: 1 }, days = goalDays(a, b, '2026-01-02');
    expect(days).toEqual({ '2026-01-02': 1 }); expect(goalDays({ ...b, days }, a, '2026-01-02')).toEqual({});
    const step = { id: a.id, name: 'Boletos', done: false };
    expect(goalDays({ ...a, steps: [step] }, { ...a, steps: [{ ...step, done: true }] }, '2026-01-02')).toEqual({ '2026-01-02': 1 });
  });
});
