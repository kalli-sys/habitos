import type { Board, BoardItem, InkStroke } from './schema';

/** Tamaño del tablero en unidades propias; cada pantalla lo escala. x, y son el centro del elemento. */
export const BOARD = { w: 1000, h: 1250 };
export const BACKGROUNDS = [
  { id: 'noche', name: 'Noche', from: '#1B2038', to: '#0C0F1C' },
  { id: 'lavanda', name: 'Lavanda', from: '#A9B4FF', to: '#6F7EDB' },
  { id: 'crema', name: 'Crema', from: '#FBF4DF', to: '#EFE3C0' },
  { id: 'arena', name: 'Arena', from: '#D9C3A5', to: '#B99872' },
  { id: 'bosque', name: 'Bosque', from: '#2F5A4C', to: '#17332B' },
  { id: 'vino', name: 'Vino', from: '#7A3550', to: '#3E1828' },
];
export const background = (id: string) => BACKGROUNDS.find((b) => b.id === id) ?? BACKGROUNDS[0]!;
export const INKS = ['#FBF7E8', '#FFE86B', '#93A1FF', '#FF8FA8', '#7FD8B0', '#14182A'];
export const inkNames = ['Crema', 'Amarillo', 'Lavanda', 'Rosa', 'Verde', 'Tinta oscura'];
export const NOTE = { paper: '#FFF2A1', ink: '#1A1C2C', pad: 0.45 };

/** Trazo suavizado con curvas entre los puntos medios. Los puntos originales no se tocan, así que sigue siendo editable. */
export function inkPath(s: Pick<InkStroke, 'points'>): string {
  const p = s.points, a = p[0];
  if (!a) return '';
  if (p.length < 3) { const z = p[p.length - 1]!; return `M${a[0]} ${a[1]}L${z[0] + (p.length === 1 ? 0.1 : 0)} ${z[1]}`; }
  let d = `M${a[0]} ${a[1]}`;
  for (let i = 1; i < p.length - 1; i++) { const q = p[i]!, n = p[i + 1]!; d += `Q${q[0]} ${q[1]} ${(q[0] + n[0]) / 2} ${(q[1] + n[1]) / 2}`; }
  const z = p[p.length - 1]!;
  return `${d}L${z[0]} ${z[1]}`;
}
/** Grosor según la presión media, cuando el lápiz la informa. */
export function inkWidth(s: InkStroke): number {
  const avg = s.points.reduce((a, p) => a + (p[2] ?? 0.5), 0) / (s.points.length || 1);
  return s.width * (0.5 + avg);
}
export function strokeNear(s: InkStroke, x: number, y: number, reach = 24): boolean {
  return s.points.some((p, i) => {
    const q = s.points[i + 1] ?? p, dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / l)) : 0;
    return Math.hypot(p[0] + t * dx - x, p[1] + t * dy - y) <= reach + s.width / 2;
  });
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Mueve sin dejar que el centro salga del tablero: nada se pierde de vista. */
export const moveTo = (i: BoardItem, x: number, y: number): BoardItem => ({ ...i, x: Math.round(clamp(x, 0, BOARD.w)), y: Math.round(clamp(y, 0, BOARD.h)) });
/** Escala y gira desde el centro. Cerca de la horizontal se endereza solo. */
export function turn(i: BoardItem, scale: number, degrees: number): BoardItem {
  const k = clamp(scale, 90 / i.w, 1600 / i.w);
  let r = (((i.r + degrees) % 360) + 540) % 360 - 180;
  if (Math.abs(r) < 4) r = 0;
  return { ...i, w: Math.round(i.w * k), h: Math.round(i.h * k), size: i.size && Math.max(12, Math.round(i.size * k)), r: Math.round(r) };
}
/** Lugar para un elemento nuevo: cerca del centro y sin tapar por completo al anterior. */
export function placeNew(b: Board): { x: number; y: number } {
  const n = b.items.length % 5;
  return { x: 500 + [0, -170, 170, -120, 130][n]!, y: 500 + [0, 170, -160, 330, 240][n]! };
}
/** Tamaño inicial de una foto con su proporción real. */
export function photoSize(width: number, height: number): { w: number; h: number } {
  const k = Math.min(520 / width, 620 / height);
  return { w: Math.round(width * k), h: Math.round(height * k) };
}
export function toFront(items: BoardItem[], id: string, front = true): BoardItem[] {
  const it = items.find((x) => x.id === id), rest = items.filter((x) => x.id !== id);
  return it ? (front ? [...rest, it] : [it, ...rest]) : items;
}
export const boardPhotos = (boards: Board[]) => new Set(boards.flatMap((b) => b.items.flatMap((i) => [i.photo, i.real].filter((x): x is string => Boolean(x)))));
export const byYear = (boards: Board[]) => [...new Set(boards.map((b) => b.year))].sort((a, b) => b - a).map((year) => ({ year, boards: boards.filter((b) => b.year === year) }));
/** Año que se propone: en el último trimestre ya se piensa en el siguiente. */
export const visionYear = (today: string) => Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0);
