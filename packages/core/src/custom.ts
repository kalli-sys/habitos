/** Lo que cada persona agrega a sus hábitos y metas: categorías, tipos e iconos propios. */
import { formatDay, type DayKey } from './dates';
import { dueDate, type Habit, type Rule } from './habits';
import type { Goal } from './schema';
import { areaNames, type AreaId } from './tokens';

export const areaOf = (x: { area: AreaId; category?: string }) => x.category || areaNames[x.area];

const unique = (list: (string | undefined)[]) => [...new Set(list.filter((x): x is string => Boolean(x)))].sort((a, b) => a.localeCompare(b, 'es'));
/** Categorías propias en uso. Una que ya nadie usa deja de ofrecerse sola. */
export const ownCategories = (s: { habits: Habit[]; goals: Goal[] }) => unique([...s.habits, ...s.goals].map((x) => x.category));
/** Un hábito por cada tipo propio, del que se copian la forma de medir, la unidad y las cantidades. */
export const ownKinds = (habits: Habit[]): Habit[] => unique(habits.map((h) => h.kindName)).map((n) => habits.findLast((h) => h.kindName === n)!);

const pict = (c: number) => (c >= 0x1f000 && c <= 0x1faff) || (c >= 0x2190 && c <= 0x2bff) || [0x203c, 0x2049, 0x3030, 0x303d, 0x3297, 0x3299].includes(c);
const region = (c: number) => c >= 0x1f1e6 && c <= 0x1f1ff;
/** Los emojis de un texto, sin tono de piel ni variante de color. No usa expresiones Unicode: el motor del móvil no las tiene todas. */
export function emojisIn(text: string): string[] {
  const out: string[] = []; let join = false, half = false;
  for (const ch of text) {
    const c = ch.codePointAt(0)!, last = out.length - 1;
    if (c === 0x200d) { join = last >= 0; continue; }
    if (c === 0xfe0f || (c >= 0x1f3fb && c <= 0x1f3ff)) continue;
    if (!pict(c)) { join = half = false; continue; }
    if (join) out[last] += `\u200d${ch}`; else if (half && region(c)) out[last] += ch; else out.push(ch);
    half = region(c) && !half; join = false;
  }
  return out;
}
export const isEmoji = (icon: string) => emojisIn(icon).length > 0;
/** El emoji recién escrito en un campo que ya tenía otro. */
export const pickEmoji = (text: string, now: string) => { const all = emojisIn(text); return all.find((x) => x !== now) ?? all[0]; };

/** «Toca el 1 ene, 4 ene y 7 ene»: los próximos días de una frecuencia de cada cierto tiempo. */
export function nextText(rule: Rule, start: DayKey, today: DayKey): string {
  if (rule.type !== 'every') return '';
  const days: string[] = [];
  for (let k = 0; days.length < 3; k++) { const d = dueDate(rule, start, k); if (d >= today) days.push(formatDay(d, { day: 'numeric', month: 'short' })); }
  return `Toca el ${days.slice(0, 2).join(', ')} y ${days[2]}`;
}

/** Unidades comunes, a un toque. Cualquier otra se escribe. */
export const UNITS = ['veces', 'páginas', 'min', 'horas', 'vasos', 'ml', 'litros', 'g', 'pasos', 'km', 'repeticiones', 'kcal'];
/** Las propias ya usadas van primero. */
export const unitChoices = (habits: Habit[]) => [...unique(habits.map((h) => h.unit)).filter((u) => !UNITS.includes(u)), ...UNITS];
/** Cuánto suma cada toque para llegar en unos cuatro: 20 páginas de 5 en 5, 2,000 ml de 500 en 500. */
export function stepFor(target: number, unit: string): number {
  if (!(target > 0)) return 1;
  if (target <= 12) return target <= 3 && ['litros', 'horas', 'km'].includes(unit) ? 0.5 : 1;
  const raw = target / 4, ten = 10 ** Math.floor(Math.log10(raw));
  return ten * (raw >= 5 * ten ? 5 : raw >= 2 * ten ? 2 : 1);
}
