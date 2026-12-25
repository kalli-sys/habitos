import { describe, expect, it } from 'vitest';
import { pageButtons, pageCount, pageOf, pageText } from '../src/pages';

const list = (n: number) => Array.from({ length: n }, (_, i) => i);
describe('hojas de una lista', () => {
  it('muestra 25 y deja el resto en otras hojas', () => {
    expect(pageOf(list(25), 0)).toMatchObject({ count: 1, from: 0 });
    expect(pageOf(list(26), 1)).toEqual({ n: 1, count: 2, from: 25, shown: [25] });
    expect(pageOf(list(60), 1).shown).toHaveLength(25);
    expect(pageOf([], 0)).toEqual({ n: 0, count: 1, from: 0, shown: [] });
  });
  it('vuelve a la última hoja si la lista se acorta', () => { expect(pageOf(list(25), 1).n).toBe(0); expect(pageOf(list(5), -1).n).toBe(0); });
  it('siempre incluye la hoja actual, la primera y la última', () => {
    for (let count = 1; count < 12; count++) for (let n = 0; n < count; n++) {
      const b = pageButtons(n, count), nums = b.filter((x) => x !== null);
      expect(nums).toEqual(expect.arrayContaining([0, n, count - 1])); expect(new Set(nums).size).toBe(nums.length); expect(b.length).toBeLessThanOrEqual(5);
    }
  });
  it('dice qué parte se ve', () => { expect(pageText(25, 5, 30)).toBe('26 a 30 de 30'); expect(pageCount(51)).toBe(3); });
});
