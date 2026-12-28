import { describe, expect, it } from 'vitest';
import { createStore, emptyState, findEntries, newEntry, notebookStart, PAPERS, paperPath, stateSchema } from '../src';

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const make = () => { const m = new Map<string, string>(); let n = 500; return createStore({ get: (k) => m.get(k) ?? null, set: (k, v) => { m.set(k, v); } }, { uuid: () => uid(n++) }); };
const book = { id: uid(1), name: 'Viajes', icon: '🧭', template: 'Viaje', paper: 'travel' as const, updatedAt: '' };

describe('cuadernos', () => {
  it('reúne entradas y las conserva al eliminarlo', () => {
    const s = make(); s.saveNotebook(book);
    s.saveEntry(newEntry(uid(2), '2026-12-20', { title: 'Oaxaca', notebook: book.id })); s.saveEntry(newEntry(uid(3), '2026-12-21', { title: 'Otra' }));
    expect(findEntries(s.getState().entries, { notebook: book.id }).map((e) => e.title)).toEqual(['Oaxaca']);
    s.removeNotebook(book.id);
    expect(s.getState().entries).toHaveLength(2); expect(s.getState().entries.some((e) => e.notebook)).toBe(false);
  });
  it('no repite nombres ni acepta uno vacío', () => {
    const s = make(); s.saveNotebook(book);
    expect(() => s.saveNotebook({ ...book, id: uid(9), name: ' viajes ' })).toThrow('Ya tienes'); expect(() => s.saveNotebook({ ...book, id: uid(9), name: '  ' })).toThrow('Escribe');
    s.saveNotebook({ ...book, name: 'Salidas' }); expect(s.getState().notebooks).toHaveLength(1);
  });
  it('empieza con su plantilla', () => { expect(notebookStart(book)).toMatchObject({ notebook: book.id, icon: '🧭' }); expect(notebookStart(undefined)).toEqual({}); });
  it('abre lo guardado antes de que existieran', () => { const old = { ...emptyState() } as Record<string, unknown>; delete old.notebooks; expect(stateSchema.parse(old).notebooks).toEqual([]); });
  it('todos los papeles se dibujan', () => { for (const p of PAPERS) if (p !== 'blank') expect(paperPath(p)).toMatch(/^M/); });
});
