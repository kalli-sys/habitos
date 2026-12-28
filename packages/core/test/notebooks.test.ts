import { describe, expect, it } from 'vitest';
import { createStore, emptySheet, emptyState, findEntries, hitOn, isBlankSheet, newEntry, notebookStart, PAPERS, paperPath, photosOf, readSheet, selectionFrame, stateSchema, stickerParts, STICKERS, transform, usedFiles } from '../src';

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

describe('hoja libre', () => {
  const photo = { id: 'f', x: 100, y: 100, w: 200, h: 100, r: 0, photo: 'foto-1', frame: true }, sheet = { ...emptySheet(), items: [photo] };
  it('abre las hojas de antes y guarda fotos y stickers', () => {
    expect(readSheet('{"v":1,"strokes":[],"texts":[]}')?.items).toEqual([]);
    expect(readSheet(JSON.stringify(sheet))).toEqual(sheet); expect(isBlankSheet(sheet)).toBe(false); expect(photosOf(sheet)).toEqual(['foto-1']);
  });
  it('gira sobre su centro y crece sin deformarse', () => {
    const r = transform(sheet, new Set(['f']), { a: Math.PI / 2, k: 2, ox: 200, oy: 150, dx: 10 }).items[0]!;
    expect(r).toMatchObject({ w: 400, h: 200, x: 10, y: 50 }); expect(r.r).toBeCloseTo(Math.PI / 2);
    const tiny = transform(sheet, new Set(['f']), { k: 0.01 }).items[0]!; expect(tiny.w / tiny.h).toBeCloseTo(2);
  });
  it('sabe qué está debajo del dedo aunque esté girado', () => {
    const turned = transform(sheet, new Set(['f']), { a: Math.PI / 2, ox: 200, oy: 150 });
    expect(hitOn(turned, 200, 235)?.id).toBe('f'); expect(hitOn(turned, 290, 150)).toBeUndefined(); expect(selectionFrame(turned, new Set(['f']))?.r).toBeCloseTo(Math.PI / 2);
  });
  it('sus fotos cuentan como usadas', () => {
    const s = make(); s.saveEntry(newEntry(uid(5), '2026-12-20', { pages: [{ id: uid(6), paper: 'blank', tone: 'light', ink: 'hoja-1', photos: ['foto-1'] }] }));
    expect(usedFiles(s.getState()).has('foto-1')).toBe(true);
  });
  it('los stickers tienen nombre y dibujo propios', () => { expect(new Set(STICKERS.map((s) => s.id)).size).toBe(STICKERS.length); for (const s of STICKERS) for (const p of stickerParts(s)) { expect(p.d).toMatch(/^M/); expect(p.d).not.toMatch(/NaN|undefined/); } });
});
