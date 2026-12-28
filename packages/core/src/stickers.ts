/** Stickers propios, dibujados con trazos: se ven igual en la web, el teléfono y al exportar. */
export interface StickerPart { d: string; fill?: string; line?: string; width?: number; alpha?: number }
export interface Sticker { id: string; name: string; w: number; h: number; /** Orilla blanca, como un sticker recortado. */ cut?: string; parts: StickerPart[] }

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const round = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const ring = (n: number, f: (cos: number, sin: number) => string) => Array.from({ length: n }, (_, i) => f(Math.cos((i / n) * 2 * Math.PI), Math.sin((i / n) * 2 * Math.PI))).join('');
const at = (n: number) => Math.round(n * 10) / 10;

const heart = 'M50 87C24 67 11 53 11 36a19.5 19.5 0 0 1 39-5a19.5 19.5 0 0 1 39 5c0 17-13 31-39 51Z';
const star = 'M50 10L61.5 36.5L90 39.5L68.5 58.5L74.5 87L50 72L25.5 87L31.5 58.5L10 39.5L38.5 36.5Z';
const moon = 'M60 11A40 40 0 1 0 89 60A33 33 0 0 1 60 11Z';
const cloud = 'M29 77a18.5 18.5 0 0 1-2-37a24 24 0 0 1 46-3a20 20 0 0 1 1 40Z';
const petals = ring(6, (c, s) => circle(at(50 + 22 * c), at(50 + 22 * s), 15));
const rays = ring(12, (c, s) => `M${at(50 + 31 * c)} ${at(50 + 31 * s)}L${at(50 + 40 * c)} ${at(50 + 40 * s)}`);
const leaf = 'M17 84C12 42 40 14 87 13C89 60 60 90 17 84Z';
const pin = 'M50 92C32 68 20 54 20 38a30 30 0 0 1 60 0c0 16-12 30-30 54Z';
const plane = 'M10 49L90 12L71 87L47 63Z';
const camera = `${round(10, 28, 80, 54, 11)}M34 29l6-11h20l6 11Z`;
const cup = 'M18 42h54v20a22 22 0 0 1-22 22h-10a22 22 0 0 1-22-22Z';
const handle = 'M72 48h5a10.5 10.5 0 0 1 0 21h-6';
const peak = 'M8 80L38 26L54 53L64 39L92 80Z';
const spark = 'M50 9C53 37 63 47 91 50C63 53 53 63 50 91C47 63 37 53 9 50C37 47 47 37 50 9Z';
const book = 'M50 27C39 19 24 18 10 21V77C24 74 39 75 50 83C61 75 76 74 90 77V21C76 18 61 19 50 27Z';
const note = 'M39 74V25L78 17V66';
/** Cinta con las puntas cortadas en zigzag. */
const tape = (() => { let a = 'M0 0H300', b = ''; for (let i = 1; i <= 6; i++) a += `L${i % 2 ? 294 : 300} ${i * 10}`; for (let i = 5; i >= 0; i--) b += `L${i % 2 ? 6 : 0} ${i * 10}`; return `${a}H0${b}Z`; })();
const stripes = Array.from({ length: 14 }, (_, i) => `M${20 + i * 20} 0l-14 60`).join(''), dots = Array.from({ length: 13 }, (_, i) => circle(24 + i * 21, i % 2 ? 42 : 18, 4)).join('');

export const STICKERS: Sticker[] = [
  { id: 'heart', name: 'Corazón', w: 100, h: 100, cut: heart, parts: [{ d: heart, fill: '#C4616D' }, { d: 'M22 37a10 10 0 0 1 9-10', line: '#FFFFFF', width: 4, alpha: 0.6 }] },
  { id: 'star', name: 'Estrella', w: 100, h: 100, cut: star, parts: [{ d: star, fill: '#D9B25F', line: '#D9B25F', width: 5 }] },
  { id: 'spark', name: 'Destello', w: 100, h: 100, cut: spark, parts: [{ d: spark, fill: '#A3AEDD' }] },
  { id: 'sun', name: 'Sol', w: 100, h: 100, cut: circle(50, 50, 40), parts: [{ d: circle(50, 50, 23), fill: '#E0A94A' }, { d: rays, line: '#E0A94A', width: 5 }] },
  { id: 'moon', name: 'Luna', w: 100, h: 100, cut: moon, parts: [{ d: moon, fill: '#3F5277' }, { d: circle(35, 52, 5) + circle(47, 73, 3.5), fill: '#6D80A6' }] },
  { id: 'cloud', name: 'Nube', w: 100, h: 100, cut: cloud, parts: [{ d: cloud, fill: '#A9C4D6' }] },
  { id: 'flower', name: 'Flor', w: 100, h: 100, cut: petals, parts: [{ d: petals, fill: '#DDA0B0' }, { d: circle(50, 50, 12), fill: '#E8C878' }] },
  { id: 'leaf', name: 'Hoja', w: 100, h: 100, cut: leaf, parts: [{ d: leaf, fill: '#5F8F72' }, { d: 'M17 84C34 60 50 45 70 31M38 60V41M38 60H57', line: '#DCE8DC', width: 3.5 }] },
  { id: 'peak', name: 'Montaña', w: 100, h: 100, cut: peak, parts: [{ d: peak, fill: '#547566' }, { d: 'M38 26L27 46L35 43L40 49L46 40Z', fill: '#F3F1EA' }] },
  { id: 'pin', name: 'Lugar', w: 100, h: 100, cut: pin, parts: [{ d: pin, fill: '#B4524F' }, { d: circle(50, 38, 11), fill: '#FBF9F3' }] },
  { id: 'plane', name: 'Avión de papel', w: 100, h: 100, cut: plane, parts: [{ d: plane, fill: '#7FA3BE' }, { d: 'M90 12L47 63L43 88L56 72Z', fill: '#557C99' }] },
  { id: 'camera', name: 'Cámara', w: 100, h: 100, cut: camera, parts: [{ d: camera, fill: '#3B423F' }, { d: circle(50, 55, 18), fill: '#F3F1EA' }, { d: circle(50, 55, 11), fill: '#557C99' }, { d: circle(78, 39, 3.5), fill: '#D9B25F' }] },
  { id: 'cup', name: 'Taza', w: 100, h: 100, cut: `${cup}${handle}M34 32c-5-7 5-9 0-17M54 32c-5-7 5-9 0-17`, parts: [{ d: handle, line: '#8A5A44', width: 6 }, { d: cup, fill: '#A9705A' }, { d: 'M34 32c-5-7 5-9 0-17M54 32c-5-7 5-9 0-17', line: '#C9B8A8', width: 4 }] },
  { id: 'book', name: 'Libro', w: 100, h: 100, cut: book, parts: [{ d: book, fill: '#6B5490' }, { d: 'M50 27V83M20 35c8-1 14 0 20 3M20 48c8-1 14 0 20 3M80 35c-8-1-14 0-20 3M80 48c-8-1-14 0-20 3', line: '#E5DDF0', width: 3 }] },
  { id: 'music', name: 'Música', w: 100, h: 100, cut: `${note}${circle(29, 74, 10)}${circle(68, 66, 10)}`, parts: [{ d: note, line: '#2E7354', width: 7 }, { d: circle(29, 74, 10) + circle(68, 66, 10), fill: '#2E7354' }] },
  { id: 'check', name: 'Logrado', w: 100, h: 100, cut: circle(50, 50, 38), parts: [{ d: circle(50, 50, 38), fill: '#6FAF8E' }, { d: 'M32 51l13 13l24-27', line: '#FFFFFF', width: 8 }] },
  { id: 'note', name: 'Nota adhesiva', w: 100, h: 100, parts: [{ d: 'M4 6H100V101H6Z', fill: '#000000', alpha: 0.1 }, { d: 'M3 3H97V80L79 97H3Z', fill: '#F0DFA0' }, { d: 'M97 80H79V97Z', fill: '#D9C478' }] },
  { id: 'label', name: 'Etiqueta', w: 180, h: 70, parts: [{ d: round(5, 7, 172, 60, 10), fill: '#000000', alpha: 0.1 }, { d: round(4, 4, 172, 60, 10), fill: '#FFFDF7' }, { d: round(10, 10, 160, 48, 6), line: '#A83F4C', width: 2 }] },
  { id: 'tape-sand', name: 'Cinta arena', w: 300, h: 60, parts: [{ d: tape, fill: '#D9C08C', alpha: 0.78 }, { d: stripes, line: '#FFFFFF', width: 4, alpha: 0.35 }] },
  { id: 'tape-rose', name: 'Cinta rosa', w: 300, h: 60, parts: [{ d: tape, fill: '#DDA0B0', alpha: 0.78 }, { d: dots, fill: '#FFFFFF', alpha: 0.55 }] },
  { id: 'tape-jade', name: 'Cinta jade', w: 300, h: 60, parts: [{ d: tape, fill: '#8FBFA6', alpha: 0.78 }, { d: 'M4 14H296M4 46H296', line: '#FFFFFF', width: 3, alpha: 0.5 }] },
];
const byId = new Map(STICKERS.map((s) => [s.id, s]));
export const stickerOf = (id?: string) => (id ? byId.get(id) : undefined);
/** Todas las piezas en orden, ya con la sombra y la orilla blanca. */
export const stickerParts = (s: Sticker): (StickerPart & { dy?: number })[] => (s.cut ? [{ d: s.cut, fill: '#000000', line: '#000000', width: 11, alpha: 0.09, dy: 2.5 }, { d: s.cut, fill: '#FFFFFF', line: '#FFFFFF', width: 10 }, ...s.parts] : s.parts);
