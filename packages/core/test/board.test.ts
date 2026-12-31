import { describe, expect, it } from 'vitest';
import { DEFAULT_WIDGETS, dropOrder, orderBoard, packBoard, resizeTo, spanAt, type Piece, type WidgetPlace } from '../src';

const W = 1184, G = 16, list: Piece[] = [{ id: 'a', span: 12, h: 300 }, { id: 'b', span: 7, h: 500 }, { id: 'c', span: 5, h: 200 }, { id: 'd', span: 5, h: 150 }];
const hit = (s: { x: number; y: number; w: number; h: number }[]) => s.some((a, i) => s.some((b, j) => i < j && a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1));
describe('tablero de Inicio', () => {
  it('acomoda por columnas sin encimar', () => {
    const { slots, height } = packBoard(list, W, G); expect(slots.map((s) => [Math.round(s.x), s.y])).toEqual([[0, 0], [0, 316], [700, 316], [700, 532]]); expect(height).toBe(816);
    for (let n = 0; n < 300; n++) { const r = Array.from({ length: 9 }, (_, i) => ({ id: String(i), span: 3 + ((n * 7 + i * 5) % 10), h: 80 + ((n * 31 + i * 97) % 400) })); expect(hit(packBoard(r, W, G).slots)).toBe(false); }
  });
  it('al arrastrar, los demás se apartan', () => {
    expect(dropOrder(list, 'c', { x: 20, y: 310 }, W, G)).toEqual(['a', 'c', 'b', 'd']); expect(dropOrder(list, 'a', { x: 0, y: 900 }, W, G).at(-1)).toBe('a'); expect(dropOrder(list, 'c', { x: 705, y: 320 }, W, G)).toEqual(['a', 'b', 'c', 'd']);
    expect(dropOrder(list, 'x', { x: 0, y: 0 }, W, G)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('los cuadros ocultos conservan su lugar', () => expect(orderBoard([{ id: 'hero', size: 'm' }, { id: 'water', size: 's' }, { id: 'goals', size: 's' }], ['goals', 'hero']).map((w) => w.id)).toEqual(['goals', 'water', 'hero']));
  it('el ancho se ajusta a la pantalla y respeta el mínimo', () => {
    const w: WidgetPlace = { id: 'water', size: 's' }, hero: WidgetPlace = { id: 'hero', size: 'm' };
    expect([spanAt(w, 1100), spanAt(w, 700), spanAt(w, 360), spanAt({ ...w, half: true }, 360), spanAt({ ...hero, half: true }, 360)]).toEqual([4, 6, 12, 6, 12]);
    expect(resizeTo(w, 100, W, G).cols).toBe(3); expect(resizeTo(hero, 100, W, G).cols).toBe(6); expect(resizeTo(w, 9999, W, G)).toMatchObject({ cols: 12, size: 'l' });
    expect(resizeTo(w, 150, 360, 12).half).toBe(true); expect(resizeTo({ ...w, half: true }, 350, 360, 12).half).toBeUndefined(); expect(DEFAULT_WIDGETS.map((x) => spanAt(x, W))).toEqual([12, 7, 5, 5, 5]);
  });
});
