import type { WidgetPlace } from './schema';
import { WIDGETS } from './widgets';

/**
 * El tablero de Inicio: doce columnas donde cada cuadro ocupa un ancho y cae en el primer hueco donde cabe.
 * El orden de la lista decide el lugar, así que mover un cuadro aparta a los demás sin dejar huecos ni encimarlos.
 */
export const BOARD_COLS = 12;
export const BOARD_HEIGHT = { min: 150, max: 1000 } as const;
/** Desde qué ancho del tablero hay dos columnas y desde cuál, doce. */
export const BOARD_TWO = 560, BOARD_FULL = 880;
export interface Slot { id: string; x: number; y: number; w: number; h: number }
/** Un cuadro listo para acomodarse: columnas que ocupa y alto en pantalla. */
export interface Piece { id: string; span: number; h: number }

const bySize = { s: 4, m: 8, l: 12 } as const;
const infoOf = (id: string) => WIDGETS.find((w) => w.id === id);
export const minCols = (id: string) => infoOf(id)?.min ?? 3;
/** En el teléfono, solo estos se leen bien a la mitad del ancho. */
export const canHalve = (id: string) => Boolean(infoOf(id)?.half);
/** Columnas elegidas en una pantalla amplia. */
export const colsOf = (p: WidgetPlace) => Math.max(minCols(p.id), Math.min(BOARD_COLS, p.cols ?? bySize[p.size]));
/** Columnas que ocupa de verdad según el ancho del tablero. */
export function spanAt(p: WidgetPlace, width: number): number {
  if (width >= BOARD_FULL) return colsOf(p);
  if (width >= BOARD_TWO) return colsOf(p) <= 7 && minCols(p.id) <= 6 ? 6 : 12;
  return p.half && canHalve(p.id) ? 6 : 12;
}
/** Ancho en pantalla de cierto número de columnas. */
export const spanWidth = (span: number, width: number, gap: number) => Math.max(0, (width + gap) * (span / BOARD_COLS) - gap);

export function packBoard(list: readonly Piece[], width: number, gap: number): { slots: Slot[]; height: number } {
  const tops: number[] = Array(BOARD_COLS).fill(0), step = (width + gap) / BOARD_COLS, slots: Slot[] = [];
  for (const p of list) {
    let col = 0, y = Infinity;
    // Unos píxeles de diferencia no cambian de columna: gana la de más a la izquierda.
    for (let c = 0; c + p.span <= BOARD_COLS; c++) { const top = Math.max(...tops.slice(c, c + p.span)); if (top < y - 6) { y = top; col = c; } }
    slots.push({ id: p.id, x: col * step, y, w: spanWidth(p.span, width, gap), h: p.h });
    tops.fill(y + p.h + gap, col, col + p.span);
  }
  return { slots, height: Math.max(0, Math.max(...tops) - gap) };
}

const moved = <T extends { id: string }>(list: readonly T[], id: string, to: number) => { const rest = list.filter((x) => x.id !== id); rest.splice(to, 0, list.find((x) => x.id === id)!); return rest; };
/** Orden que deja el cuadro lo más cerca posible de donde se está soltando. */
export function dropOrder(list: readonly Piece[], id: string, at: { x: number; y: number }, width: number, gap: number): string[] {
  const now = list.map((p) => p.id); if (!now.includes(id)) return now;
  let best = now, near = Infinity;
  for (let i = 0; i < list.length; i++) {
    const next = moved(list, id, i), packed = packBoard(next, width, gap), s = packed.slots[i]!, same = now[i] === id;
    // A igual distancia gana el tablero más corto. El lugar actual lleva ventaja: evita que dos cuadros se alternen sin parar.
    const far = Math.hypot(s.x - at.x, s.y - at.y) + packed.height / 50 - (same ? 18 : 0); if (far < near) { near = far; best = next.map((p) => p.id); }
  }
  return best;
}
/** Aplica un orden a los cuadros visibles; los que hoy no se muestran conservan su lugar. */
export function orderBoard(all: readonly WidgetPlace[], ids: readonly string[]): WidgetPlace[] {
  const by = new Map(all.map((p) => [p.id, p])), queue = ids.filter((id) => by.has(id)), shown = new Set(queue);
  return all.map((p) => (shown.has(p.id) ? by.get(queue.shift()!)! : p));
}
/** Cambia el ancho según hasta dónde se arrastró la esquina. */
export function resizeTo(p: WidgetPlace, px: number, width: number, gap: number): WidgetPlace {
  const cols = Math.round(((px + gap) / (width + gap)) * BOARD_COLS);
  if (width < BOARD_TWO) return canHalve(p.id) ? { ...p, half: cols < 9 || undefined } : p;
  const want = width >= BOARD_FULL ? cols : cols < 9 ? 6 : 12, next = Math.max(minCols(p.id), Math.min(BOARD_COLS, want));
  return { ...p, cols: next, size: next <= 4 ? 's' : next <= 8 ? 'm' : 'l' };
}
