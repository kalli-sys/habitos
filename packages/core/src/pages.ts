/** Lo más que se muestra de una lista a la vez. El resto va en hojas. */
export const PAGE_SIZE = 25;

export const pageCount = (total: number) => Math.max(1, Math.ceil(total / PAGE_SIZE));
/** La hoja `n` (desde 0). Si la lista se acortó, devuelve la última que exista. */
export function pageOf<T>(items: readonly T[], n: number): { n: number; count: number; from: number; shown: T[] } {
  const count = pageCount(items.length), at = Math.min(Math.max(0, n), count - 1), from = at * PAGE_SIZE;
  return { n: at, count, from, shown: items.slice(from, from + PAGE_SIZE) };
}
/** Hojas que caben en el control: la primera, la última y las cercanas. `null` es un salto. */
export function pageButtons(n: number, count: number): (number | null)[] {
  if (count <= 5) return Array.from({ length: count }, (_, i) => i);
  if (n < 2) return [0, 1, 2, null, count - 1];
  if (n > count - 3) return [0, null, count - 3, count - 2, count - 1];
  return [0, null, n, null, count - 1];
}
export const pageText = (from: number, shown: number, total: number) => `${from + 1} a ${from + shown} de ${total}`;
