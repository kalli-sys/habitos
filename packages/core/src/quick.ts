import { addDays, type DayKey } from './dates';
import { sleptHours } from './day';
import { isBinary, targetOn, type Habit } from './habits';

/** Lo reconocido en una frase, pendiente de que la persona lo confirme. */
export type QuickItem =
  | { type: 'habit'; text: string; habit: Habit; value: number; day: DayKey }
  | { type: 'sleep'; text: string; hours: number; from?: string; to?: string; day: DayKey }
  | { type: 'mood'; text: string; mood: number; day: DayKey }
  | { type: 'unknown'; text: string };

const plain = (s: string) => s.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu, '');
const WORDS: Record<string, number> = {
  medio: 0.5, media: 0.5, un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11,
  doce: 12, quince: 15, veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, cien: 100,
};
// Distintas formas del mismo verbo que no comparten raíz escrita.
const FAMILIES = [
  ['leer', 'lei', 'leyendo', 'lectura', 'libro', 'pagina'], ['beber', 'bebi', 'tome', 'tomar', 'agua', 'vaso', 'hidrat'],
  ['entren', 'ejerci', 'gimnasio', 'gym', 'pesas'], ['mover', 'movi', 'camin', 'corri', 'correr', 'andar'], ['medit', 'respir'],
  ['escrib', 'diario'], ['estudi', 'aprend', 'practi'],
];
const MOODS: [RegExp, number][] = [[/muy mal|fatal|horrible/, 1], [/\bmal\b|triste|ansios|estresad|enojad/, 2], [/excelente|increible|muy bien|genial|muy feliz/, 5], [/\bbien\b|feliz|content|tranquil|motivad/, 4], [/normal|neutral|regular|mas o menos/, 3]];

function amount(t: string): number | undefined {
  const digits = t.match(/\d+(?:[.,]\d+)?/);
  if (digits) {
    // «1,500» es mil quinientos; «1,5» es uno y medio.
    const raw = digits[0]; const whole = t.match(/\d{1,3}(?:,\d{3})+/);
    return whole ? Number(whole[0].replace(/,/g, '')) : Number(raw.replace(',', '.')) + (/y media/.test(t) ? 0.5 : 0);
  }
  for (const w of t.split(/[^a-z]+/)) if (WORDS[w] !== undefined) return WORDS[w]! + (WORDS[w]! >= 1 && /y media/.test(t) ? 0.5 : 0);
  return undefined;
}

function score(t: string, h: Habit): number {
  const name = plain(h.name), words = t.split(/[^a-z]+/).filter((w) => w.length > 2);
  let s = 0;
  for (const n of name.split(/[^a-z]+/).filter((w) => w.length > 3)) if (words.some((w) => w.length > 3 && w.slice(0, 5) === n.slice(0, 5))) s += 4;
  for (const f of FAMILIES) if (f.some((r) => name.includes(r)) && f.some((r) => words.some((w) => w.startsWith(r)))) s += 3;
  if (h.unit && words.some((w) => w.slice(0, 5) === plain(h.unit).slice(0, 5)) && plain(h.unit) !== 'min') s += 2;
  return s;
}

/** Convierte la cantidad a la unidad del hábito. */
function convert(t: string, n: number, h: Habit): number {
  const unit = plain(h.unit);
  if (unit === 'ml') return /vaso/.test(t) ? n * 250 : /litro|\bl\b/.test(t) ? n * 1000 : /botella/.test(t) ? n * 500 : n;
  if (unit === 'min' || unit.startsWith('minut')) return /hora/.test(t) ? n * 60 : n;
  if (unit === 'l' && /vaso/.test(t)) return n * 0.25;
  return n;
}

const TIME = '(\\d{1,2})(?::(\\d{2})| y (media))?\\s*(am|pm|a\\.m\\.?|p\\.m\\.?)?';
const NIGHT = new RegExp(`dorm\\w*\\s+(?:de|desde|a)\\s+(?:las? )?${TIME}\\s*,?\\s+(?:(?:hasta|a)\\s+(?:las? )?|y (?:me )?(?:despert|levant)\\w* a las? )${TIME}`);
/** Hora escrita o dicha. Sin a. m. ni p. m. se toma la usual: dormir de noche y despertar de mañana. */
function clockOf(h: string, m: string | undefined, half: string | undefined, half12: string | undefined, bed: boolean): string | null {
  let n = Number(h); if (n > 23 || Number(m ?? 0) > 59) return null;
  if (half12) n = (n % 12) + (half12.startsWith('p') ? 12 : 0); else if (bed && n >= 6 && n < 12) n += 12; else if (bed && n === 12) n = 0;
  return `${String(n).padStart(2, '0')}:${half ? '30' : m ?? '00'}`;
}

/**
 * Entiende frases como «leí 20 páginas, tomé dos vasos de agua y medité 15 minutos».
 * Funciona en el dispositivo, sin enviar el texto a ningún servicio.
 */
export function parseQuick(text: string, habits: Habit[], today: DayKey): QuickItem[] {
  // «Me dormí a las 11 y desperté a las 7» son dos horas de una misma noche: se lee antes de separar por «y».
  const night = plain(text).match(NIGHT);
  if (night) {
    const from = clockOf(night[1]!, night[2], night[3], night[4], true), to = clockOf(night[5]!, night[6], night[7], night[8], false);
    if (from && to) {
      const at = night.index!, end = at + night[0].length, clean = (x: string) => x.replace(/(^|[\s,.])me\s*$/i, '$1').replace(/^[\s,.;]+|[\s,;]+$/g, '').replace(/^y\s+|\s+y$/g, '');
      const rest = [text.slice(0, at), text.slice(end)].map(clean).filter(Boolean).join(', ');
      return [{ type: 'sleep', text: text.slice(at, end), hours: sleptHours(from, to), from, to, day: today }, ...(rest ? parseQuick(rest, habits, today) : [])];
    }
  }
  const parts = text.split(/[\n;]|,(?!\d)|\.(?!\d)|\s+y\s+(?!media)/).map((p) => p.trim()).filter(Boolean);
  const active = habits.filter((h) => !h.archived);
  let day = today;
  return parts.map((part): QuickItem => {
    const t = plain(part);
    // «Ayer» vale para lo que sigue hasta que se diga «hoy».
    if (/\bantier\b|\banteayer\b/.test(t)) day = addDays(today, -2);
    else if (/\bayer\b|\banoche\b/.test(t)) day = /anoche/.test(t) && /dorm/.test(t) ? today : addDays(today, -1);
    else if (/\bhoy\b/.test(t)) day = today;
    const n = amount(t);
    if (/\bdorm\w* (a las?|desde)\b/.test(t)) return { type: 'unknown', text: part };
    if (/\bdorm/.test(t) && n !== undefined && n <= 24) return { type: 'sleep', text: part, hours: n, day };
    if (/\bme (siento|senti|encuentro)|\bestoy\b|animo/.test(t)) {
      const mood = MOODS.find(([r]) => r.test(t));
      if (mood) return { type: 'mood', text: part, mood: mood[1], day };
    }
    const ranked = active.map((h) => ({ h, s: score(t, h) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
    // Con empate no se adivina.
    if (!ranked[0] || ranked[0].s === ranked[1]?.s || /\bno\b/.test(t)) return { type: 'unknown', text: part };
    const h = ranked[0].h;
    const value = isBinary(h.kind) ? 1 : n === undefined ? targetOn(h, day) : convert(t, n, h);
    return { type: 'habit', text: part, habit: h, value, day };
  });
}
