import { describe, expect, it } from 'vitest';
import { askReset, createGate, fitSheet, firstPage, makeLock, pageSize, PAPER_SIZES, paperColors, paperText, placesOf, resetIn, shownEntries, tryPin, waitOf, createStore, emptySheet, emptyState, findEntries, hitOn, isBlankSheet, newEntry, notebookStart, PAPERS, paperPath, photosOf, readSheet, selectionFrame, stateSchema, stickerParts, STICKERS, transform, usedFiles } from '../src';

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
  it('todos los papeles se dibujan', () => { for (const p of PAPERS) if (p !== 'blank') expect(paperPath({ paper: p })).toMatch(/^M/); });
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

describe('papel a la medida', () => {
  it('todo lo impreso cabe en cualquier tamaño', () => {
    for (const paper of PAPERS) for (const size of PAPER_SIZES) for (const wide of [undefined, true]) for (const gap of [28, 48, 100]) {
      const { w, h } = pageSize({ size, wide }), d = paperPath({ paper, size, wide, gap }); expect(d).not.toMatch(/NaN|undefined/);
      for (const m of d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)) { expect(Number(m[1])).toBeLessThanOrEqual(w); expect(Number(m[2])).toBeLessThanOrEqual(h); }
      for (const t of paperText({ paper, size, wide })) expect(t.y).toBeLessThan(h);
    }
  });
  it('reduce lo escrito para que quepa', () => { const s = { ...emptySheet(), items: [{ id: 'f', x: 100, y: 1000, w: 400, h: 400, r: 0, sticker: 'sun' }] }, r = fitSheet(s, { wide: true }).items[0]!; expect(r.y + r.h).toBeLessThanOrEqual(1000.1); expect(r.w).toBeCloseTo(r.h); expect(fitSheet(s, {})).toBe(s); });
  it('mezcla el color de las líneas con el del papel', () => { expect(paperColors({ tone: 'light', tint: '#FFFFFF' }).rule).toMatch(/^#[0-9A-F]{6}$/); });
  it('un papel propio es el de las hojas nuevas del cuaderno, y sus archivos se conservan', () => {
    const s = make(); s.savePaper({ id: uid(20), name: 'Plan', paper: 'grid', tone: 'dark', wide: true, ink: 'hoja-p', photos: ['foto-p'], updatedAt: '' }); s.saveNotebook({ ...book, own: uid(20), cover: 'foto-c' });
    expect(firstPage(s.getState(), book.id)).toMatchObject({ paper: 'grid', tone: 'dark', wide: true, ink: 'hoja-p' }); for (const f of ['hoja-p', 'foto-p', 'foto-c']) expect(usedFiles(s.getState()).has(f)).toBe(true);
    expect(() => s.savePaper({ id: uid(21), name: 'plan', paper: 'grid', tone: 'dark', updatedAt: '' })).toThrow('Ya tienes'); s.removePaper(uid(20)); expect(firstPage(s.getState(), book.id)).toEqual({ paper: 'travel' });
  });
});

describe('cuadernos privados', () => {
  const hash = async (t: string) => `h${t}`;
  it('sus entradas no se asoman en ningún otro lado', () => {
    const s = make(); s.saveNotebook({ ...book, hidden: true }); s.saveEntry(newEntry(uid(2), '2026-12-20', { title: 'Secreto', notebook: book.id, line: true, geo: { lat: 1, lng: 1 } })); s.saveEntry(newEntry(uid(3), '2026-12-20', { title: 'Normal' }));
    expect(shownEntries(s.getState()).map((e) => e.title)).toEqual(['Normal']); expect(placesOf(s.getState()).pins).toEqual([]); expect(s.getState().entries.some((e) => e.line)).toBe(false);
  });
  it('abre con el PIN y frena los intentos', async () => {
    let l = await makeLock('1234', 'sal', hash); expect(JSON.stringify(l)).not.toContain('"1234"');
    for (let i = 0; i < 5; i++) { const r = await tryPin(l, '0000', 1000, hash); expect(r.ok).toBe(false); l = r.lock; }
    expect(waitOf(l, 1000)).toBe(30_000); expect((await tryPin(l, '1234', 1000, hash)).ok).toBe(false);
    const r = await tryPin(askReset(l, 1000), '1234', 40_000, hash); expect(r.ok).toBe(true); expect(r.lock).toEqual({ salt: 'sal', hash: 'hsal:1234' });
  });
  it('un PIN olvidado se cambia un día después', () => { const l = askReset({ salt: 's', hash: 'h' }, 0); expect(resetIn(l, 0)).toBe(86_400_000); expect(resetIn(l, 86_400_000)).toBe(0); expect(askReset(l, 500).reset).toBe(0); });
  it('se cierran al pasar un minuto fuera', () => { const g = createGate(); g.set(true); g.away(true, 1000); g.away(false, 30_000); expect(g.get()).toBe(true); g.away(true, 40_000); g.away(false, 101_000); expect(g.get()).toBe(false); });
});
