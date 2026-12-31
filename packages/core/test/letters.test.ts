import { describe, expect, it } from 'vitest';
import { createStore, dayOf, interpret, letterDates, letterEntry, letterState, lettersOf, logIndex, monthsBefore, repeated, sampleState, waitText, type KeyValue } from '../src';

const box = () => { const m = new Map<string, string>(); return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) } satisfies KeyValue; };
const id = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;

describe('cartas', () => {
  let now = new Date(2026, 11, 31, 12); const kv = box(), store = createStore(kv, { uuid: () => id(1), now: () => now });
  it('solo se abre cuando llega su día', () => {
    expect(() => store.sealLetter({ id: id(5), title: '', text: '  ', opens: '2027-12-31' })).toThrow('Escribe algo');
    expect(() => store.sealLetter({ id: id(5), title: '', text: 'Hola', opens: '2026-12-31' })).toThrow('después de hoy');
    store.sealLetter({ id: id(5), title: 'Para 2028', text: 'Hola', opens: '2027-12-31' });
    expect(() => store.sealLetter({ id: id(5), title: '', text: 'Otra', opens: '2027-12-31' })).toThrow('sellada'); expect(() => store.openLetter(id(5))).toThrow('Todavía');
    now = new Date(2027, 11, 31, 9); expect(letterState(store.getState().letters[0]!, dayOf(now))).toBe('ready');
    store.openLetter(id(5)); expect(letterState(store.getState().letters[0]!, dayOf(now))).toBe('opened');
    expect(createStore(kv, { uuid: () => id(1) }).getState().letters).toHaveLength(1);
  });
  it('pasa una sola vez al diario', () => { const l = store.getState().letters[0]!; store.saveEntry(letterEntry(l)); store.saveEntry(letterEntry(l)); expect(store.getState().entries.map((e) => [e.day, e.title])).toEqual([['2026-12-31', 'Para 2028']]); });
  it('sugiere fechas y cuenta lo que falta', () => {
    expect(letterDates('2026-12-31').map((d) => d.day)).toEqual(['2027-01-31', '2027-06-30', '2027-12-31']); expect(monthsBefore('2026-08-31', -6)).toBe('2027-02-28');
    expect(waitText('2027-01-01', '2026-12-31')).toBe('Falta un día'); expect(waitText('2027-12-31', '2026-12-31')).toBe('Faltan 12 meses');
    const l = store.getState().letters[0]!; expect(lettersOf([{ ...l, id: id(8) }, { ...l, id: id(9), opened: undefined, opens: '2028-01-05' }], '2027-12-31').map((x) => x.id)).toEqual([id(9), id(8)]);
  });
});

describe('asistente', () => {
  const today = '2026-12-31', s = sampleState(today), idx = logIndex(s), say = (t: string) => interpret(t, s, idx, today);
  it('separa varios registros y no guarda nada', () => {
    const before = s.logs.length, r = say('leí 20 páginas y tomé dos vasos de agua');
    expect(r.type === 'records' && r.items.map((i) => i.type === 'habit' && [i.habit.name, i.value])).toEqual([['Leer', 20], ['Beber agua', 500]]); expect(s.logs).toHaveLength(before);
  });
  it('pregunta cuando dos hábitos coinciden', () => {
    const z = { ...s, habits: [...s.habits, { ...s.habits[0]!, id: id(44) }] }, r = interpret('leí 20 páginas', z, idx, today);
    expect(r.type === 'records' && r.items[0]!.type === 'ask' && r.items[0]!.options.length).toBe(2);
  });
  it('resume, compara y responde cantidades', () => {
    const w = say('Resume mi semana'); expect(w.type === 'answer' && w.title).toMatch(/^Los últimos 7 días: \d+ de \d+/); expect(w.type === 'answer' && w.rows!.length).toBeGreaterThan(3);
    expect(say('¿Qué hábitos he mejorado?').type).toBe('answer'); expect(say('Ayúdame a ser más constante').type).toBe('answer');
    const p = say('¿Cuántas páginas leí este mes?'); expect(p.type === 'answer' && p.title).toMatch(/páginas$/); expect(p.type === 'answer' && p.text).toBe('Leer, este mes.');
    const y = say('¿Cómo he cambiado este año?'); expect(y.type === 'answer' && y.go?.sub).toBe('recuerdos');
  });
  it('propone sin crear', () => {
    const a = say('Quiero aprender francés'), b = say('Quiero dejar de fumar');
    expect(a.type === 'propose' && [a.habit.name, a.habit.kind, a.goal]).toEqual(['Aprender francés', 'duration', 'Aprender francés']); expect(b.type === 'propose' && [b.habit.name, b.habit.kind]).toEqual(['No fumar', 'abstain']);
  });
  it('prepara notas y busca, sin tocar lo privado', () => {
    const n = say('Guarda esta reflexión: hoy todo salió mejor de lo que pensé'); expect(n).toEqual({ type: 'note', text: 'Hoy todo salió mejor de lo que pensé' });
    expect(say('Anota en mi diario que llovió toda la tarde')).toEqual({ type: 'note', text: 'Llovió toda la tarde' });
    const f = say('Busca sopa en mi diario'); expect(f.type === 'entries' && f.entries.length).toBe(1);
    const book = { id: id(90), name: 'Mío', icon: '🌙', hidden: true, updatedAt: '' }, z = { ...s, notebooks: [book], entries: s.entries.map((e) => ({ ...e, notebook: book.id })) }, g = interpret('Busca sopa en mi diario', z, idx, today); expect(g.type === 'entries' && g.entries.length).toBe(0);
    const w = interpret('resume mi semana', z, idx, today); expect(w.type === 'answer' && w.text).not.toMatch(/escribiste/);
  });
  it('avisa de lo repetido', () => { const r = say('leí 10 páginas'); expect(r.type === 'records' && repeated(r.items[0]!, s, idx)).toMatch('Ya hay un registro igual'); const m = say('escribí en mi diario'); expect(m.type === 'records' && repeated(m.items[0]!, s, idx)).toBe('Ya estaba marcado'); });
});
