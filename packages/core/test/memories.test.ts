import { describe, expect, it } from 'vitest';
import { emptyState, logIndex, memoriesOf, monthsBefore, newEntry, onThisDay, sampleState, storyOf, yearStory, yearsOf, type AppState } from '../src';

const id = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const at = '2026-01-01T00:00:00.000Z';
const entry = (n: number, day: string, p: object = {}) => newEntry(id(n), day, { title: `E${n}`, at: `${day}T10:00:00Z`, updatedAt: at, ...p });
const make = (entries: AppState['entries'], p: Partial<AppState> = {}): AppState => ({ ...emptyState(), entries, ...p });

describe('un día como hoy', () => {
  it('junta los años anteriores y el mes pasado, del más cercano al más lejano', () => {
    const s = make([entry(1, '2024-12-31'), entry(2, '2025-12-31'), entry(3, '2026-11-30'), entry(4, '2026-12-31'), entry(5, '2025-12-30')]);
    expect(onThisDay(s, '2026-12-31').map((m) => [m.ago, m.entries.length])).toEqual([['Hace un año', 1], ['Hace 2 años', 1], ['Hace un mes', 1]]);
  });
  it('trata el 29 de febrero y los meses cortos', () => {
    const s = make([entry(1, '2024-02-29')]);
    expect(onThisDay(s, '2025-02-28')).toHaveLength(1); expect(onThisDay(s, '2028-02-28')).toHaveLength(0); expect(onThisDay(s, '2028-02-29')).toHaveLength(1);
    expect(monthsBefore('2027-03-31', 1)).toBe('2027-02-28'); expect(monthsBefore('2027-01-15', 1)).toBe('2026-12-15'); expect(monthsBefore('2027-01-15', 13)).toBe('2025-12-15');
  });
  it('usa la semana pasada solo cuando no hay nada más', () => {
    expect(onThisDay(make([entry(1, '2026-12-24')]), '2026-12-31')[0]!.ago).toBe('Hace una semana');
    expect(onThisDay(make([entry(1, '2026-12-24'), entry(2, '2026-11-30')]), '2026-12-31').map((m) => m.id)).toEqual(['m1']);
  });
  it('nunca muestra lo de un cuaderno privado', () => {
    const book = { id: id(90), name: 'Mío', icon: '🌙', hidden: true, updatedAt: at }, s = make([entry(1, '2025-12-31', { notebook: book.id, photos: ['a', 'b'], favorite: true, place: 'Secreto' })], { notebooks: [book] });
    expect(onThisDay(s, '2026-12-31')).toEqual([]); expect(memoriesOf(s, '2026-12-31')).toEqual([]); expect(yearsOf(s, '2026-12-31')).toEqual([]); expect(yearStory(s, logIndex(s), 2025, '2026-12-31')).toEqual([]);
  });
});

describe('recopilaciones', () => {
  it('reúne meses y une las salidas de días cercanos', () => {
    const s = make([entry(1, '2026-10-02', { tags: ['Viaje'], place: 'Oaxaca' }), entry(2, '2026-10-04', { tags: ['Viaje'], place: 'Oaxaca', photos: ['a'] }), entry(3, '2026-10-20', { tags: ['Paseo'] }), entry(4, '2026-11-01')]);
    const list = memoriesOf(s, '2026-12-31');
    expect(list.map((m) => [m.kind, m.title, m.entries.length])).toEqual([['month', 'Octubre', 3], ['trip', 'Oaxaca', 2]]);
    const story = storyOf(list[1]!, s, logIndex(s), '2026-12-31');
    expect(story[0]!.title).toBe('Oaxaca'); expect(story.some((x) => x.photos?.[0] === 'a' && x.entry === id(2))).toBe(true);
  });
});

describe('resumen del año', () => {
  const today = '2026-12-31', s = sampleState(today), idx = logIndex(s), story = yearStory(s, idx, 2026, today), get = (n: string) => story.find((x) => x.id === n)!;
  it('suma lo que hubo en el año', () => {
    expect(story[0]!.title).toBe('2026'); expect(story.at(-1)!.title).toBe('Hola, 2027');
    expect(get('habits').value).toBeGreaterThan(500); expect(get('habits').bars!.reduce((a, b) => a + b.value!, 0)).toBe(get('habits').value);
    expect(get('streak').value).toBeGreaterThan(2); expect(get('sums').rows!.map((r) => r.label)).toContain('Leer'); expect(get('diary').value).toBe(3); expect(get('wheel').rows!.length).toBe(5);
  });
  it('mide cada año por separado', () => {
    const next = '2027-02-10', z = sampleState(next), a = yearStory(z, logIndex(z), 2026, next), b = yearStory(z, logIndex(z), 2027, next);
    expect(yearsOf(z, next)).toEqual([2027, 2026]);
    expect(b.find((x) => x.id === 'streak')!.value).toBeLessThanOrEqual(41); expect(b[0]!.over).toBe('Lo que llevas de'); expect(a[0]!.over).toBe('Tu año');
    expect(a.find((x) => x.id === 'diary')).toBeUndefined();
  });
  it('deja fuera las partes que la persona quitó', () => {
    const some = yearStory(s, idx, 2026, today, ['diary', 'photos', 'places', 'wellbeing']);
    expect(some.some((x) => ['diary', 'photos', 'places', 'wellbeing'].includes(x.part ?? ''))).toBe(false); expect(some.length).toBeGreaterThan(3);
  });
  it('no inventa nada sin registros', () => { const e = emptyState(); expect(yearStory(e, logIndex(e), 2026, today)).toEqual([]); });
  it('una meta cumplida cuenta en el año en que se cumplió', () => {
    const g = { id: id(70), name: 'Leer 100', area: 'learning' as const, unit: 'páginas', target: 100, manual: 0, habitId: s.habits[0]!.id, start: s.habits[0]!.start, steps: [], archived: false, updatedAt: '2030-01-01T00:00:00Z' }, z = { ...s, goals: [g] };
    expect(yearStory(z, idx, 2026, '2027-03-01').find((x) => x.id === 'goals')!.value).toBe(1); expect(yearStory(z, idx, 2027, '2027-03-01').find((x) => x.id === 'goals')).toBeUndefined();
  });
});
