import { z } from 'zod';
import { paperSchema, type Entry, type OwnPaper } from './schema';
import type { PaletteName, ThemeName } from './tokens';

/** La escritura a mano se muestra cuando esté terminada. */
export const INK_READY = true;
/** Medidas de una hoja. Todo lo escrito usa estas unidades, sin importar la pantalla. */
export const PAGE = { w: 1000, h: 1414 };
export const INK_TOOLS = ['pen', 'pencil', 'fountain', 'brush', 'marker'] as const;
export type InkTool = (typeof INK_TOOLS)[number];
export const inkToolNames: Record<InkTool, string> = { pen: 'Bolígrafo', pencil: 'Lápiz', fountain: 'Pluma', brush: 'Pincel', marker: 'Resaltador' };

const hex = z.string().regex(/^#[0-9A-F]{6}$/i), num = z.number().min(-20_000).max(20_000), turn = z.number().min(-10).max(10);
/** Los puntos van seguidos, de cuatro en cuatro: x, y, presión (0 a 1) e inclinación (0 vertical, 1 acostado). */
export const penStrokeSchema = z.object({
  id: z.string().min(1).max(40), tool: z.enum(INK_TOOLS), color: hex, width: z.number().min(0.5).max(200), alpha: z.number().min(0.05).max(1),
  pts: z.array(num).min(4).max(80_000).refine((p) => p.length % 4 === 0),
});
export const penTextSchema = z.object({ id: z.string().min(1).max(40), x: num, y: num, w: z.number().min(20).max(4000), size: z.number().min(6).max(400), color: hex, text: z.string().min(1).max(2000), lines: z.array(z.string()).max(400), /** Lo que mide el renglón más largo: el marco se ajusta a él y no a `w`, que es donde el texto da la vuelta. */ wide: z.number().min(1).max(4000).optional(), /** Giro en radianes, sobre su centro. */ r: turn.optional() });
/** Una foto o un sticker pegado en la hoja. `x`, `y`, `w` y `h` son su tamaño sin girar, con todo y marco. */
export const pasteSchema = z.object({ id: z.string().min(1).max(40), x: num, y: num, w: z.number().min(10).max(4000), h: z.number().min(10).max(4000), r: turn, photo: z.string().min(1).max(60).optional(), sticker: z.string().max(40).optional(), frame: z.boolean().optional() });
export const sheetSchema = z.object({ v: z.literal(1), strokes: z.array(penStrokeSchema).max(20_000), texts: z.array(penTextSchema).max(200), items: z.array(pasteSchema).max(300).default([]) });
export type Paste = z.infer<typeof pasteSchema>;
export type PenStroke = z.infer<typeof penStrokeSchema>;
export type PenText = z.infer<typeof penTextSchema>;
export type InkSheet = z.infer<typeof sheetSchema>;
export type InkPage = Entry['pages'][number];

/** Cómo empieza la pantalla de escribir en la app móvil, y lo que la app le dice. */
export interface InkStart { pages: InkPage[]; at: number; theme: ThemeName; palette: PaletteName; still: boolean; prefs: string | null; /** Verdadero si al terminar hace falta la imagen de cada hoja, para Obsidian. */ pictures: boolean; /** Cómo empieza la primera hoja. */ first?: FirstPage; /** Papeles propios. */ own: OwnPaper[] }
/** Con qué empieza una hoja nueva: un papel, o uno propio con todo y contenido. */
export type FirstPage = Partial<PaperLook> & { ink?: string };
export type ToInk = { do: 'start'; start: InkStart } | { do: 'answer'; n: number; value?: string; error?: string } | { do: 'save' } | { do: 'done' };

export const PAPERS = paperSchema.options;
export const paperNames: Record<(typeof PAPERS)[number], string> = { blank: 'En blanco', lined: 'Rayado', grid: 'Cuadriculado', dots: 'Punteado', cornell: 'Cornell', gratitude: 'Gratitud', reflect: 'Reflexión', travel: 'Viaje', creative: 'Creativo' };
export const paperTones = { light: { name: 'Claro', fill: '#FAF8F1', rule: '#D6D5CB', soft: '#8B8B80' }, dark: { name: 'Oscuro', fill: '#141917', rule: '#2C3430', soft: '#7E877F' } } as const;
/** Cómo es una hoja: fondo, color, tamaño y espacio entre líneas. */
export type PaperLook = Pick<InkPage, 'paper' | 'tone' | 'tint' | 'size' | 'wide' | 'gap'>;
export const lookOf = ({ paper, tone, tint, size, wide, gap }: PaperLook): PaperLook => ({ paper, tone, tint, size, wide, gap });
/** Colores de papel. Los oscuros cambian también el tono de la tinta. */
export const PAPER_TINTS: { name: string; tone: InkPage['tone']; tint?: string }[] = [
  { name: 'Marfil', tone: 'light' }, { name: 'Blanco', tone: 'light', tint: '#FFFFFF' }, { name: 'Arena', tone: 'light', tint: '#F0E4CC' }, { name: 'Rosa', tone: 'light', tint: '#F6E3E2' }, { name: 'Salvia', tone: 'light', tint: '#E0EADD' }, { name: 'Cielo', tone: 'light', tint: '#DFE9F1' },
  { name: 'Noche', tone: 'dark' }, { name: 'Negro', tone: 'dark', tint: '#0B0D0C' }, { name: 'Azul noche', tone: 'dark', tint: '#172033' }, { name: 'Vino', tone: 'dark', tint: '#2C1921' }, { name: 'Bosque', tone: 'dark', tint: '#14271D' }, { name: 'Pizarra', tone: 'dark', tint: '#2A2E33' },
];
const mix = (a: string, b: string, k: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
export function paperColors(l: Pick<PaperLook, 'tone' | 'tint'>): { fill: string; rule: string; soft: string } {
  const t = paperTones[l.tone]; if (!l.tint) return t;
  const ink = l.tone === 'dark' ? '#F3F1EA' : '#1B201D'; return { fill: l.tint, rule: mix(l.tint, ink, 0.16), soft: mix(l.tint, ink, 0.5) };
}
export const PAPER_SIZES = ['a4', 'letter', 'square'] as const;
export const paperSizeNames: Record<(typeof PAPER_SIZES)[number], string> = { a4: 'A4', letter: 'Carta', square: 'Cuadrada' };
/** Medidas de una hoja: el lado corto siempre mide 1000. */
export function pageSize(l: Pick<PaperLook, 'size' | 'wide'>): { w: number; h: number } {
  const long = l.size === 'letter' ? 1294 : l.size === 'square' ? 1000 : PAGE.h; return l.wide ? { w: long, h: 1000 } : { w: 1000, h: long };
}
export const GAP = 48;
/** Líneas o puntos de la hoja como un solo trazo. Los puntos son líneas de largo cero con punta redonda. */
export function paperPath(l: Pick<PaperLook, 'paper' | 'size' | 'wide' | 'gap'>): string {
  const { paper } = l, gap = l.gap ?? GAP, { w: W, h: H } = pageSize(l), top = 96; let d = '';
  if (paper === 'lined') for (let y = top + gap; y < H - 20; y += gap) d += `M0 ${y}H${W}`;
  if (paper === 'grid') { for (let y = gap; y < H; y += gap) d += `M0 ${y}H${W}`; for (let x = 20 + gap; x < W; x += gap) d += `M${x} 0V${H}`; }
  if (paper === 'dots') for (let y = gap; y < H; y += gap) for (let x = 20; x < W; x += gap) d += `M${x} ${y}h0`;
  // Los demás están trazados sobre una hoja A4 y se acomodan al tamaño elegido.
  const X = (x: number) => Math.round((x * W) / PAGE.w), Y = (y: number) => Math.round((y * H) / PAGE.h), step = gap * 1.2;
  const line = (y: number, x = 70, to = PAGE.w - 70) => `M${X(x)} ${Y(y)}H${X(to)}`, lines = (from: number, to: number, x = 70, end = PAGE.w - 70) => { let q = ''; for (let y = Y(from); y <= Y(to) + 1; y += step) q += `M${X(x)} ${Math.round(y)}H${X(end)}`; return q; };
  const box = (x0: number, y0: number, w0: number, h0: number) => { const x = X(x0), y = Y(y0), w = X(w0), h = Y(h0); return `M${x + 16} ${y}h${w - 32}a16 16 0 0 1 16 16v${h - 32}a16 16 0 0 1 -16 16h${32 - w}a16 16 0 0 1 -16 -16v${32 - h}a16 16 0 0 1 16 -16Z`; };
  if (paper === 'cornell') d = `${line(150, 0, PAGE.w)}${line(1130, 0, PAGE.w)}M${X(300)} ${Y(150)}V${Y(1130)}${lines(270, 1100, 330)}${lines(1240, 1380)}`;
  if (paper === 'gratitude') d = `${[250, 460, 670].map((y) => lines(y, y + 60, 130)).join('')}${lines(930, 1050)}${lines(1210, 1330)}`;
  if (paper === 'reflect') d = [190, 490, 790, 1090].map((y) => lines(y, y + 180)).join('');
  if (paper === 'travel') d = `${line(150, 70, 560)}${line(150, 620)}${box(70, 200, 860, 520)}${lines(860, 1000, 70, 470)}${lines(860, 1000, 530)}${lines(1160, 1340)}`;
  if (paper === 'creative') d = `${box(70, 70, 540, 620)}${box(650, 70, 280, 290)}${box(650, 400, 280, 290)}${box(70, 730, 280, 290)}${box(390, 730, 540, 290)}${lines(1110, 1340)}`;
  return d;
}
/** Palabras impresas en la hoja: `y` es la línea donde se apoyan. */
export function paperText(l: Pick<PaperLook, 'paper' | 'size' | 'wide'>): { x: number; y: number; size: number; text: string }[] {
  const { w: W, h: H } = pageSize(l), t = (x: number, y: number, text: string, size = 30) => ({ x: Math.round((x * W) / PAGE.w), y: Math.round((y * H) / PAGE.h), size, text });
  switch (l.paper) {
    case 'cornell': return [t(70, 105, 'Tema'), t(70, 205, 'Ideas clave'), t(330, 205, 'Notas'), t(70, 1185, 'Resumen')];
    case 'gratitude': return [t(70, 130, 'Hoy agradezco', 46), t(70, 250, '1'), t(70, 460, '2'), t(70, 670, '3'), t(70, 865, 'Lo mejor del día'), t(70, 1145, 'Alguien que me hizo bien')];
    case 'reflect': return [t(70, 125, 'Lo que pasó'), t(70, 425, 'Cómo me sentí'), t(70, 725, 'Lo que aprendí'), t(70, 1025, 'Lo que me llevo')];
    case 'travel': return [t(70, 95, 'Lugar'), t(620, 95, 'Fecha'), t(70, 795, 'Lo que vi'), t(530, 795, 'Lo que comí'), t(70, 1095, 'Volvería por')];
    default: return [];
  }
}

export const PEN_COLORS = ['#1B201D', '#2F4A7D', '#A83F4C', '#2E7354', '#A8792F', '#6B5490', '#F3F1EA', '#A3AEDD', '#DDA0B0', '#8CCBAA', '#D9C08C'];
export const penColorNames = ['Tinta', 'Azul', 'Vino', 'Verde', 'Ocre', 'Ciruela', 'Marfil', 'Lavanda', 'Rosa', 'Jade', 'Dorado'];
/** Colores para la portada de un cuaderno. */
export const BOOK_COLORS = [{ name: 'Negro', hex: '#1B1C21' }, { name: 'Verde', hex: '#2F5D4C' }, { name: 'Azul', hex: '#34507A' }, { name: 'Vino', hex: '#7D3843' }, { name: 'Ocre', hex: '#8A6A35' }, { name: 'Ciruela', hex: '#5B4A78' }, { name: 'Pizarra', hex: '#4A5557' }, { name: 'Terracota', hex: '#94573F' }];
/** Grosor mínimo, máximo e inicial de cada punta, y qué tan opaca empieza. */
export const inkSizes: Record<InkTool, { min: number; max: number; start: number; alpha: number }> = {
  pen: { min: 1.5, max: 14, start: 3.5, alpha: 1 }, pencil: { min: 2, max: 18, start: 4, alpha: 0.75 }, fountain: { min: 3, max: 26, start: 7, alpha: 1 },
  brush: { min: 6, max: 70, start: 18, alpha: 1 }, marker: { min: 16, max: 80, start: 34, alpha: 0.35 },
};
/** Al cambiar el tono de la hoja, la tinta oscura y la marfil se intercambian para que lo escrito se siga leyendo. */
export function swapInk(s: InkSheet, tone: InkPage['tone']): InkSheet {
  const [from, to] = tone === 'dark' ? [PEN_COLORS[0]!, PEN_COLORS[6]!] : [PEN_COLORS[6]!, PEN_COLORS[0]!], f = <T extends { color: string }>(x: T): T => (x.color === from ? { ...x, color: to } : x);
  return { ...s, strokes: s.strokes.map(f), texts: s.texts.map(f) };
}

export const emptySheet = (): InkSheet => ({ v: 1, strokes: [], texts: [], items: [] });
export const isBlankSheet = (s: InkSheet) => !s.strokes.length && !s.texts.length && !s.items.length;
/** Las fotos que usa una hoja. */
export const photosOf = (s: InkSheet) => [...new Set(s.items.flatMap((i) => (i.photo ? [i.photo] : [])))];
export const MAX_SHEET_PHOTOS = 40;
/** Ancho del marco blanco de una foto. */
export const frameOf = (i: Paste) => (i.photo && i.frame ? Math.min(i.w, i.h) * 0.045 : 0);
/** null si el archivo falta o no se entiende: nunca se confunde con una hoja vacía. */
export function readSheet(json: string | undefined | null): InkSheet | null {
  if (!json) return null;
  try { const r = sheetSchema.safeParse(JSON.parse(json)); return r.success ? r.data : null; } catch { return null; }
}

// Dibujo -----------------------------------------------------------------------
const one = (n: number) => Math.round(n * 10) / 10;
function widthAt(s: PenStroke, i: number, dir: number): number {
  const p = s.pts[i * 4 + 2]!, t = s.pts[i * 4 + 3]!;
  switch (s.tool) {
    case 'pen': return s.width * (0.75 + 0.5 * p);
    case 'pencil': return s.width * (0.55 + 0.9 * p) * (1 + 2.2 * t);
    // La punta de la pluma es plana y va a 45 grados: el grosor cambia con la dirección.
    case 'fountain': return s.width * (0.35 + 0.95 * Math.abs(Math.sin(dir - Math.PI / 4))) * (0.7 + 0.6 * p);
    case 'brush': return s.width * (0.15 + 1.7 * p);
    case 'marker': return s.width;
  }
}
/** Contorno del trazo, listo para rellenar. Sirve igual en un lienzo que en SVG. */
export function strokePath(s: PenStroke): string {
  const n = s.pts.length / 4, X = (i: number) => s.pts[i * 4]!, Y = (i: number) => s.pts[i * 4 + 1]!;
  const dot = (x: number, y: number, r: number) => `M${one(x - r)} ${one(y)}a${one(r)} ${one(r)} 0 1 0 ${one(2 * r)} 0a${one(r)} ${one(r)} 0 1 0 ${one(-2 * r)} 0Z`;
  if (n === 1 || (n === 2 && X(0) === X(1) && Y(0) === Y(1))) return dot(X(0), Y(0), Math.max(0.5, widthAt(s, 0, 0) / 2));
  const dir: number[] = [];
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = X(b) - X(a), dy = Y(b) - Y(a); dir.push(dx || dy ? Math.atan2(dy, dx) : dir[i - 1] ?? 0); }
  const raw = dir.map((d, i) => widthAt(s, i, d));
  // El promedio con los vecinos evita escalones cuando la presión cambia de golpe.
  const half = raw.map((_, i) => { let sum = 0, k = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { sum += raw[j]!; k++; } return Math.max(0.4, sum / k / 2); });
  const L: number[][] = [], R: number[][] = []; let joints = '';
  for (let i = 0; i < n; i++) {
    const nx = -Math.sin(dir[i]!) * half[i]!, ny = Math.cos(dir[i]!) * half[i]!;
    L.push([X(i) + nx, Y(i) + ny]); R.push([X(i) - nx, Y(i) - ny]);
    if (i > 0 && i < n - 1) { const ax = X(i) - X(i - 1), ay = Y(i) - Y(i - 1), bx = X(i + 1) - X(i), by = Y(i + 1) - Y(i); if (ax * bx + ay * by < 0.7 * Math.hypot(ax, ay) * Math.hypot(bx, by)) joints += dot(X(i), Y(i), half[i]!); }
  }
  const side = (P: number[][]) => { let d = ''; for (let i = 1; i < P.length - 1; i++) d += `Q${one(P[i]![0]!)} ${one(P[i]![1]!)} ${one((P[i]![0]! + P[i + 1]![0]!) / 2)} ${one((P[i]![1]! + P[i + 1]![1]!) / 2)}`; const e = P[P.length - 1]!; return `${d}L${one(e[0]!)} ${one(e[1]!)}`; };
  const cap = (h: number, to: number[]) => `A${one(h)} ${one(h)} 0 0 0 ${one(to[0]!)} ${one(to[1]!)}`;
  R.reverse();
  return `M${one(L[0]![0]!)} ${one(L[0]![1]!)}${side(L)}${cap(half[n - 1]!, R[0]!)}${side(R)}${cap(half[0]!, L[0]!)}Z${joints}`;
}
/** El resaltador va siempre debajo de lo escrito. */
export const inkOrder = (strokes: PenStroke[]) => [...strokes.filter((s) => s.tool === 'marker'), ...strokes.filter((s) => s.tool !== 'marker')];

/** Une los trazos seguidos del mismo color, para mostrar una hoja llena con pocas piezas. */
export function inkShapes(strokes: PenStroke[]): { d: string; color: string; alpha: number }[] {
  const out: { d: string; color: string; alpha: number }[] = [];
  for (const s of inkOrder(strokes)) { const d = strokePath(s), last = out[out.length - 1]; if (last && s.alpha === 1 && last.alpha === 1 && last.color === s.color) last.d += d; else out.push({ d, color: s.color, alpha: s.alpha }); }
  return out;
}

// Selección ----------------------------------------------------------------------
export interface Box { x: number; y: number; w: number; h: number }
const boxes = new WeakMap<PenStroke, Box>();
export function strokeBox(s: PenStroke): Box {
  let b = boxes.get(s);
  if (!b) { let x = Infinity, y = Infinity, X = -Infinity, Y = -Infinity; for (let i = 0; i < s.pts.length; i += 4) { x = Math.min(x, s.pts[i]!); X = Math.max(X, s.pts[i]!); y = Math.min(y, s.pts[i + 1]!); Y = Math.max(Y, s.pts[i + 1]!); } const m = s.width / 2; b = { x: x - m, y: y - m, w: X - x + 2 * m, h: Y - y + 2 * m }; boxes.set(s, b); }
  return b;
}
export const LINE = 1.35;
export const textBox = (t: PenText): Box => ({ x: t.x, y: t.y, w: Math.min(t.w, t.wide ?? t.w), h: Math.max(1, t.lines.length) * t.size * LINE });
/** Una caja que puede estar girada sobre su centro. */
export interface Tilted extends Box { r: number }
export const tiltOf = (o: PenText | Paste): Tilted => ('text' in o ? { ...textBox(o), r: o.r ?? 0 } : { x: o.x, y: o.y, w: o.w, h: o.h, r: o.r });
/** Un punto de la hoja visto desde la caja sin girar. */
function local(b: Tilted, x: number, y: number): [number, number] { const cx = b.x + b.w / 2, cy = b.y + b.h / 2, c = Math.cos(-b.r), s = Math.sin(-b.r); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; }
export function within(b: Tilted, x: number, y: number, m = 0): boolean { const [px, py] = local(b, x, y); return px >= b.x - m && px <= b.x + b.w + m && py >= b.y - m && py <= b.y + b.h + m; }
/** Dónde queda en la hoja un punto de la caja sin girar. */
export const placeIn = (b: Tilted, x: number, y: number): [number, number] => local({ ...b, r: -b.r }, x, y);
function bounds(b: Tilted): Box { const c = Math.abs(Math.cos(b.r)), s = Math.abs(Math.sin(b.r)), w = b.w * c + b.h * s, h = b.w * s + b.h * c; return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }; }
/** Al corregir un texto girado, su esquina de arriba a la izquierda se queda donde estaba. */
export function keepCorner(old: PenText, t: PenText): PenText {
  if (!old.r) return t;
  const a = tiltOf(old), b = tiltOf(t), [ax, ay] = placeIn(a, a.x, a.y), [bx, by] = placeIn(b, b.x, b.y);
  return { ...t, x: t.x + ax - bx, y: t.y + ay - by };
}
/** Lo que está debajo de un punto: primero el texto, luego fotos y stickers. */
export const hitOn = (s: InkSheet, x: number, y: number, m = 0): PenText | Paste | undefined => [...s.items, ...s.texts].reverse().find((q) => within(tiltOf(q), x, y, m));
export function unionBox(list: Box[]): Box | null {
  if (!list.length) return null;
  const x = Math.min(...list.map((b) => b.x)), y = Math.min(...list.map((b) => b.y));
  return { x, y, w: Math.max(...list.map((b) => b.x + b.w)) - x, h: Math.max(...list.map((b) => b.y + b.h)) - y };
}
function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
export function touches(s: PenStroke, x: number, y: number, reach: number): boolean {
  const b = strokeBox(s), r = reach + s.width / 2;
  if (x < b.x - reach || y < b.y - reach || x > b.x + b.w + reach || y > b.y + b.h + reach) return false;
  for (let i = 0; i < s.pts.length; i += 4) { const j = Math.min(i + 4, s.pts.length - 4); if (toSegment(x, y, s.pts[i]!, s.pts[i + 1]!, s.pts[j]!, s.pts[j + 1]!) <= r) return true; }
  return false;
}
/** Borra solo lo que toca el borrador. Devuelve los pedazos que quedan, o el mismo trazo si no lo tocó. */
export function eraseAt(s: PenStroke, x: number, y: number, r: number, uuid: () => string): PenStroke[] {
  if (!touches(s, x, y, r)) return [s];
  const pts: number[] = [];
  // Una recta larga puede tener solo dos puntos: se agregan intermedios para poder cortarla.
  for (let i = 0; i < s.pts.length; i += 4) {
    if (i) { const d = Math.hypot(s.pts[i]! - s.pts[i - 4]!, s.pts[i + 1]! - s.pts[i - 3]!), k = Math.floor(d / Math.max(2, r / 3)); for (let j = 1; j < k; j++) for (let q = 0; q < 4; q++) pts.push(s.pts[i - 4 + q]! + ((s.pts[i + q]! - s.pts[i - 4 + q]!) * j) / k); }
    pts.push(...s.pts.slice(i, i + 4));
  }
  const out: PenStroke[] = []; let run: number[] = [];
  const close = () => { if (run.length >= 8) out.push({ ...s, id: uuid(), pts: run.map((n) => Math.round(n * 100) / 100) }); run = []; };
  for (let i = 0; i < pts.length; i += 4) if (Math.hypot(pts[i]! - x, pts[i + 1]! - y) <= r + s.width / 2) close(); else run.push(...pts.slice(i, i + 4));
  close();
  return out;
}
export function inside(x: number, y: number, poly: [number, number][]): boolean {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[i]!, [bx, by] = poly[j]!; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on; }
  return on;
}
/** Lo que encierra el lazo. Un toque sin arrastrar elige lo que esté debajo. */
export function lasso(sheet: InkSheet, poly: [number, number][]): Set<string> {
  const span = unionBox(poly.map(([x, y]) => ({ x, y, w: 0, h: 0 })));
  if (!span) return new Set();
  if (span.w < 14 && span.h < 14) {
    const [x, y] = poly[0]!, t = [...sheet.texts].reverse().find((q) => within(tiltOf(q), x, y)), s = t ?? [...inkOrder(sheet.strokes)].reverse().find((q) => touches(q, x, y, 14)) ?? hitOn(sheet, x, y);
    return new Set(s ? [s.id] : []);
  }
  const got = new Set<string>();
  for (const s of sheet.strokes) { let k = 0; const n = s.pts.length / 4; for (let i = 0; i < n; i++) if (inside(s.pts[i * 4]!, s.pts[i * 4 + 1]!, poly)) k++; if (k > n / 2) got.add(s.id); }
  for (const t of [...sheet.texts, ...sheet.items]) { const b = tiltOf(t); if (inside(b.x + b.w / 2, b.y + b.h / 2, poly)) got.add(t.id); }
  return got;
}
export const selectionBox = (sheet: InkSheet, ids: Set<string>) => unionBox([...sheet.strokes.filter((s) => ids.has(s.id)).map(strokeBox), ...[...sheet.texts, ...sheet.items].filter((t) => ids.has(t.id)).map((t) => bounds(tiltOf(t)))]);
/** El marco de la selección: si es una sola foto, sticker o texto, gira con ella. */
export function selectionFrame(sheet: InkSheet, ids: Set<string>): Tilted | null {
  const one = ids.size === 1 ? [...sheet.texts, ...sheet.items].find((t) => ids.has(t.id)) : undefined, b = one ? null : selectionBox(sheet, ids);
  return one ? tiltOf(one) : b && { ...b, r: 0 };
}
export interface Shift { dx?: number; dy?: number; /** Escala y giro alrededor de (ox, oy). */ k?: number; a?: number; ox?: number; oy?: number }
/** Escala y gira la selección alrededor de (ox, oy), y luego la mueve. */
export function transform(sheet: InkSheet, ids: Set<string>, m: Shift): InkSheet {
  const { dx = 0, dy = 0, k = 1, a = 0, ox = 0, oy = 0 } = m, c = Math.cos(a), s = Math.sin(a), hold = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v)), two = (v: number) => Math.round(v * 100) / 100;
  const X = (x: number, y: number) => two(ox + ((x - ox) * c - (y - oy) * s) * k + dx), Y = (x: number, y: number) => two(oy + ((x - ox) * s + (y - oy) * c) * k + dy);
  // El giro se guarda entre -π y π.
  const spin = (r: number) => { const v = Math.atan2(Math.sin(r + a), Math.cos(r + a)); return Math.abs(v) < 1e-4 ? 0 : v; };
  return { ...sheet, strokes: sheet.strokes.map((q) => (ids.has(q.id) ? { ...q, width: hold(q.width * k, 0.5, 200), pts: q.pts.map((v, i) => (i % 4 === 0 ? X(v, q.pts[i + 1]!) : i % 4 === 1 ? Y(q.pts[i - 1]!, v) : v)) } : q)),
    texts: sheet.texts.map((t) => {
      if (!ids.has(t.id)) return t;
      const b = textBox(t), n = { ...t, w: hold(t.w * k, 20, 4000), wide: t.wide && hold(t.wide * k, 1, 4000), size: hold(t.size * k, 6, 400), r: spin(t.r ?? 0) || undefined }, e = textBox(n), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      return { ...n, x: two(X(cx, cy) - e.w / 2), y: two(Y(cx, cy) - e.h / 2) };
    }),
    items: sheet.items.map((t) => {
      if (!ids.has(t.id)) return t;
      // Un límite único para los dos lados: la foto nunca se deforma.
      const z = hold(k, 24 / Math.min(t.w, t.h), 4000 / Math.max(t.w, t.h)), w = t.w * z, h = t.h * z, cx = t.x + t.w / 2, cy = t.y + t.h / 2;
      return { ...t, w, h, x: two(X(cx, cy) - w / 2), y: two(Y(cx, cy) - h / 2), r: spin(t.r) };
    }) };
}

/** Si la hoja cambia de tamaño, lo que ya tenía se reduce parejo hasta caber. */
export function fitSheet(s: InkSheet, l: Pick<PaperLook, 'size' | 'wide'>): InkSheet {
  const all = new Set([...s.strokes, ...s.texts, ...s.items].map((x) => x.id)), b = selectionBox(s, all), { w, h } = pageSize(l); if (!b) return s;
  const k = Math.min(1, w / Math.max(1, b.x + b.w), h / Math.max(1, b.y + b.h)); return k > 0.999 ? s : transform(s, all, { k });
}

// Figuras ------------------------------------------------------------------------
export const SHAPES = ['line', 'arrow', 'rect', 'ellipse', 'triangle'] as const;
export type Shape = (typeof SHAPES)[number];
export const shapeNames: Record<Shape, string> = { line: 'Línea recta', arrow: 'Flecha', rect: 'Rectángulo', ellipse: 'Círculo', triangle: 'Triángulo' };
/** Une los vértices con puntos parejos y refuerza las esquinas para que no se redondeen. */
function trace(v: [number, number][]): number[] {
  const out: number[] = [], add = (x: number, y: number) => out.push(Math.round(x * 100) / 100, Math.round(y * 100) / 100, 0.5, 0);
  for (let i = 1; i < v.length; i++) { const [ax, ay] = v[i - 1]!, [bx, by] = v[i]!, d = Math.hypot(bx - ax, by - ay), e = Math.min(0.2, 1 / Math.max(1, d)); if (i === 1) add(ax, ay); for (const t of [e, 0.25, 0.5, 0.75, 1 - e, 1]) add(ax + (bx - ax) * t, ay + (by - ay) * t); }
  return out;
}
export function shapePoints(shape: Shape, ax: number, ay: number, bx: number, by: number): number[] {
  if (shape === 'line' || shape === 'arrow') {
    // Cerca de un ángulo recto o de 45 grados se endereza sola, como con una regla.
    const d = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax), snap = Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
    if (Math.abs(a - snap) < 0.06) { bx = ax + Math.cos(snap) * d; by = ay + Math.sin(snap) * d; }
    if (shape === 'line') return trace([[ax, ay], [bx, by]]);
    const h = Math.min(60, d * 0.35), z = Math.atan2(by - ay, bx - ax), tip = (q: number): [number, number] => [bx - Math.cos(z + q) * h, by - Math.sin(z + q) * h];
    return trace([[ax, ay], [bx, by], tip(0.5), [bx, by], tip(-0.5)]);
  }
  if (shape === 'rect') return trace([[ax, ay], [bx, ay], [bx, by], [ax, by], [ax, ay]]);
  if (shape === 'triangle') return trace([[(ax + bx) / 2, ay], [bx, by], [ax, by], [(ax + bx) / 2, ay]]);
  const out: number[] = [], cx = (ax + bx) / 2, cy = (ay + by) / 2, rx = Math.abs(bx - ax) / 2, ry = Math.abs(by - ay) / 2;
  for (let i = 0; i <= 64; i++) { const t = (i / 64) * 2 * Math.PI; out.push(Math.round((cx + Math.cos(t) * rx) * 100) / 100, Math.round((cy + Math.sin(t) * ry) * 100) / 100, 0.5, 0); }
  return out;
}
function corners(p: [number, number][], eps: number): [number, number][] {
  if (p.length < 3) return p;
  let far = 0, at = 0; const [ax, ay] = p[0]!, [bx, by] = p[p.length - 1]!;
  p.forEach(([x, y], i) => { const d = toSegment(x, y, ax, ay, bx, by); if (d > far) { far = d; at = i; } });
  return far > eps ? [...corners(p.slice(0, at + 1), eps).slice(0, -1), ...corners(p.slice(at), eps)] : [p[0]!, p[p.length - 1]!];
}
/** Figura que más se parece a lo trazado a mano, o null si no se parece a ninguna. */
export function straighten(pts: number[]): number[] | null {
  const p: [number, number][] = []; let len = 0;
  for (let i = 0; i < pts.length; i += 4) { p.push([pts[i]!, pts[i + 1]!]); if (i) len += Math.hypot(pts[i]! - pts[i - 4]!, pts[i + 1]! - pts[i - 3]!); }
  if (p.length < 3 || len < 60) return null;
  const a = p[0]!, z = p[p.length - 1]!, chord = Math.hypot(z[0] - a[0], z[1] - a[1]);
  if (chord > 0.2 * len) return p.every(([x, y]) => toSegment(x, y, ...a, ...z) < Math.max(6, chord * 0.07)) ? shapePoints('line', ...a, ...z) : null;
  const b = unionBox(p.map(([x, y]) => ({ x, y, w: 0, h: 0 })))!; let area = 0;
  p.forEach(([x, y], i) => { const [q, r] = p[(i + 1) % p.length]!; area += (x * r - q * y) / 2; });
  const fill = Math.abs(area) / Math.max(1, b.w * b.h), far = p.reduce((m, q, i) => (Math.hypot(q[0] - a[0], q[1] - a[1]) > Math.hypot(p[m]![0] - a[0], p[m]![1] - a[1]) ? i : m), 0);
  // Una forma cerrada se parte en dos para hallar sus esquinas; el inicio cuenta solo si de verdad dobla.
  let c = [...corners(p.slice(0, far + 1), len * 0.035).slice(0, -1), ...corners([...p.slice(far), a], len * 0.035).slice(0, -1)];
  c = c.filter((q, i) => toSegment(...q, ...c[(i + c.length - 1) % c.length]!, ...c[(i + 1) % c.length]!) > len * 0.03);
  if (c.length === 3 && fill < 0.7) return trace([...c, c[0]!]);
  if (c.length === 4 && fill > 0.8) return shapePoints('rect', b.x, b.y, b.x + b.w, b.y + b.h);
  if (c.length === 4) return fill > 0.66 ? shapePoints('ellipse', b.x, b.y, b.x + b.w, b.y + b.h) : trace([...c, c[0]!]);
  return fill > 0.62 && fill < 0.9 ? shapePoints('ellipse', b.x, b.y, b.x + b.w, b.y + b.h) : null;
}
