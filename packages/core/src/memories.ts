import { addDays, diffDays, formatDay, monthEnd, type DayKey } from './dates';
import { hoursText } from './day';
import { goalProgress } from './goals';
import { consistency, formatNumber, isBinary, isMet, isPeriodic, scheduleOn, streakOf, type Habit, type LogIndex } from './habits';
import { byMonth, entryName, plainText, shownEntries } from './journal';
import { outings } from './places';
import type { Entry, Goal } from './schema';
import type { AppState } from './store';

// Tarjetas -----------------------------------------------------------------------
/** De qué parte de la app sale una tarjeta. En el resumen del año la persona elige cuáles incluir. */
export type RecapPart = 'habits' | 'goals' | 'wellbeing' | 'diary' | 'photos' | 'places';
export const recapParts: Record<RecapPart, string> = { habits: 'Hábitos y rachas', goals: 'Metas', wellbeing: 'Ánimo, sueño y rueda', diary: 'Textos del diario', photos: 'Fotos', places: 'Lugares' };
export interface SlideRow { label: string; value?: string; /** De 0 a 1. */ share?: number }
/** Una tarjeta de una presentación. La web y el móvil dibujan lo que traiga, en el mismo orden. */
export interface Slide {
  id: string; part?: RecapPart; over: string; title?: string; value?: number; unit?: string; note?: string; text?: string;
  photos?: string[]; rows?: SlideRow[]; bars?: { label: string; value: number | null }[]; /** Tope de las barras; sin él, la más alta. */ top?: number;
  /** Un punto por día; los verdaderos, encendidos. */ field?: boolean[];
  /** Entrada que la originó. */ entry?: string; last?: boolean;
}
const cap = (s: string) => s.charAt(0).toLocaleUpperCase('es') + s.slice(1);
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);
const count = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;
const placesIn = (list: Entry[]): SlideRow[] => {
  const n = new Map<string, number>();
  for (const e of list) { const p = e.place?.trim(); if (p) n.set(p, (n.get(p) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1]).map(([label, k]) => ({ label, value: count(k, 'recuerdo', 'recuerdos') }));
};
const byDay = (a: Entry, b: Entry) => (a.day === b.day ? (a.at < b.at ? -1 : 1) : a.day < b.day ? -1 : 1);
/** La entrada como tarjeta: con su foto, o con sus palabras cuando no tiene. */
function momentOf(e: Entry, over: string, photo = 0): Slide {
  const text = plainText(e.text), title = e.title.trim(), id = e.photos[photo];
  const note = [e.place, e.song?.title.trim() && `Sonaba «${e.song.title.trim()}»`].filter(Boolean).join(' · ') || undefined;
  return id ? { id: `${e.id}-${photo}`, part: 'photos', over, title: title || cut(text, 90) || e.place || undefined, note, photos: [id], entry: e.id }
    : { id: e.id, part: 'diary', over, title: title || undefined, text: cut(text || entryName(e), title ? 200 : 260), note, entry: e.id };
}
/** Lo que más vale la pena volver a ver: favoritas y con foto primero, en orden de fecha al final. */
const best = (list: Entry[], n: number) => list.map((e) => ({ e, s: (e.favorite ? 4 : 0) + (e.photos.length ? 3 : 0) + (e.title.trim() ? 1 : 0) + (plainText(e.text) ? 1 : 0) + ((e.mood ?? 3) > 3 ? 1 : 0) }))
  .filter((x) => x.e.photos.length || plainText(x.e.text)).sort((a, b) => b.s - a.s || byDay(a.e, b.e)).slice(0, n).map((x) => x.e).sort(byDay);

// Un día como hoy ----------------------------------------------------------------
export interface DayMemory { id: string; ago: string; day: DayKey; entries: Entry[] }
/** El mismo día en meses anteriores; si el mes es más corto, su último día. */
export function monthsBefore(day: DayKey, n: number): DayKey {
  const m = Number(day.slice(5, 7)) - 1 - n, y = Number(day.slice(0, 4)) + Math.floor(m / 12), first = `${y}-${String(((m % 12) + 12) % 12 + 1).padStart(2, '0')}-01`, end = monthEnd(first);
  return `${first.slice(0, 8)}${String(Math.min(Number(day.slice(8)), Number(end.slice(8)))).padStart(2, '0')}`;
}
/**
 * Lo escrito este mismo día en años anteriores y hace un mes. Si no hay nada, lo de hace una semana.
 * Lo del 29 de febrero vuelve el 28 en los años que no lo tienen.
 */
export function onThisDay(s: Pick<AppState, 'entries' | 'notebooks'>, today: DayKey): DayMemory[] {
  const year = Number(today.slice(0, 4)), short = today.slice(5) === '02-28' && monthEnd(today) === today, out: DayMemory[] = [], old = new Map<number, Entry[]>();
  const seen = shownEntries(s).filter((e) => e.day < today);
  for (const e of seen) { const md = e.day.slice(5), ago = year - Number(e.day.slice(0, 4)); if (ago > 0 && (md === today.slice(5) || (short && md === '02-29'))) old.set(ago, [...(old.get(ago) ?? []), e]); }
  for (const [n, entries] of [...old].sort((a, b) => a[0] - b[0])) out.push({ id: `y${n}`, ago: n === 1 ? 'Hace un año' : `Hace ${n} años`, day: entries[0]!.day, entries: entries.sort(byDay) });
  const near = (id: string, ago: string, day: DayKey) => { const entries = seen.filter((e) => e.day === day).sort(byDay); if (entries.length) out.push({ id, ago, day, entries }); };
  near('m1', 'Hace un mes', monthsBefore(today, 1));
  if (!out.length) near('w1', 'Hace una semana', addDays(today, -7));
  return out;
}

// Recopilaciones -----------------------------------------------------------------
export interface Memory { id: string; kind: 'month' | 'trip'; title: string; note: string; from: DayKey; to: DayKey; entries: Entry[]; photos: string[] }
const span = (from: DayKey, to: DayKey) => (from === to ? formatDay(from, { day: 'numeric', month: 'long', year: 'numeric' })
  : from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))} al ${formatDay(to, { day: 'numeric', month: 'long', year: 'numeric' })}` : `${formatDay(from, { day: 'numeric', month: 'short' })} al ${formatDay(to, { day: 'numeric', month: 'short', year: 'numeric' })}`);
/** Meses y salidas con algo que contar, de lo más reciente a lo más antiguo. */
export function memoriesOf(s: Pick<AppState, 'entries' | 'trips' | 'notebooks'>, today: DayKey): Memory[] {
  const all = shownEntries(s).filter((e) => e.day <= today).sort(byDay), out: Memory[] = [];
  const add = (kind: Memory['kind'], id: string, title: string, note: string, entries: Entry[]) => out.push({ id, kind, title, note, from: entries[0]!.day, to: entries[entries.length - 1]!.day, entries, photos: [...new Set([...entries].sort((a, b) => Number(b.favorite) - Number(a.favorite)).flatMap((e) => e.photos))] });
  for (const m of byMonth(all)) if (m.entries.length > 1 || m.entries[0]!.photos.length) add('month', m.month.slice(0, 7), cap(formatDay(m.month, { month: 'long' })), m.month.slice(0, 4), m.entries);
  const trips = outings(s), groups: Entry[][] = [];
  // Salidas en días seguidos, o con uno en medio, son el mismo viaje.
  for (const e of all) if (trips.has(e.id)) { const g = groups[groups.length - 1]; if (g && diffDays(e.day, g[g.length - 1]!.day) <= 2) g.push(e); else groups.push([e]); }
  for (const g of groups) if (g.length > 1 || g[0]!.photos.length) { const [place] = placesIn(g); add('trip', `t${g[0]!.id}`, g.length > 1 && place ? place.label : entryName(g[0]!), span(g[0]!.day, g[g.length - 1]!.day), g); }
  return out.sort((a, b) => (a.to === b.to ? (a.kind === 'trip' ? -1 : 1) : a.to < b.to ? 1 : -1));
}
const MOOD = ['Muy mal', 'Mal', 'Neutral', 'Bien', 'Excelente'];
const average = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
/** La presentación de un mes o de un viaje. */
export function storyOf(m: Memory, s: AppState, idx: LogIndex, today: DayKey): Slide[] {
  const trip = m.kind === 'trip', out: Slide[] = [{ id: 'cover', over: trip ? 'Un viaje' : 'Tu mes', title: trip ? m.title : `${m.title} ${m.note}`, note: trip ? m.note : [count(m.entries.length, 'momento', 'momentos'), m.photos.length && count(m.photos.length, 'foto', 'fotos')].filter(Boolean).join(' y '), photos: m.photos.slice(0, 1) }];
  const picks = best(m.entries, 7), over = (e: Entry) => cap(formatDay(e.day, { weekday: 'long', day: 'numeric', month: 'long' }));
  // Con pocas entradas se muestran más fotos de cada una.
  for (const e of picks) for (let i = 0; i < Math.max(1, Math.min(e.photos.length, picks.length < 4 ? 3 : 1)); i++) out.push(momentOf(e, over(e), i));
  const rows = placesIn(m.entries); if (rows.length > 1) out.push({ id: 'places', part: 'places', over: 'Dónde estuviste', value: rows.length, unit: 'lugares', rows: rows.slice(0, 5) });
  if (!trip) {
    const from = `${m.id}-01`, to = monthEnd(from), feel = new Map(s.checkins.filter((c) => c.mood && c.day >= from && c.day <= to).map((c) => [c.day, c.mood!]));
    if (feel.size > 3) out.push({ id: 'mood', part: 'wellbeing', over: 'Cómo te sentiste', title: MOOD[Math.round(average([...feel.values()])) - 1], note: `En promedio, en ${feel.size} días que anotaste.`, top: 5, bars: Array.from({ length: Number(to.slice(8)) }, (_, i) => ({ label: String(i + 1), value: feel.get(addDays(from, i)) ?? null })) });
    const goals = reached(s, idx, from, to < today ? to : today); if (goals.length) out.push({ id: 'goals', part: 'goals', over: 'Lo que lograste', value: goals.length, unit: goals.length === 1 ? 'meta cumplida' : 'metas cumplidas', rows: goals.slice(0, 5).map((g) => ({ label: g.name })) });
  }
  return out;
}

// Resumen del año ----------------------------------------------------------------
/** Día en que una meta se cumplió: el registro que la completó o, si se anota a mano, su último cambio. */
function reachedOn(g: Goal, s: AppState, idx: LogIndex, today: DayKey): DayKey | null {
  if (!goalProgress(g, s.habits, idx, today).done) return null;
  const h = s.habits.find((x) => x.id === g.habitId); let sum = g.manual;
  if (h && sum < g.target) for (const [d, v] of [...(idx.get(h.id) ?? [])].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (d < g.start || d > today || (g.due && d > g.due)) continue;
    sum += isBinary(h.kind) ? (isMet(h, idx, d) ? 1 : 0) : v; if (sum >= g.target) return d;
  }
  return g.updatedAt.slice(0, 10) || null;
}
const reached = (s: AppState, idx: LogIndex, from: DayKey, to: DayKey) => s.goals.filter((g) => { const d = reachedOn(g, s, idx, to); return d !== null && d >= from && d <= to; });
/** Años con algo registrado, del más reciente al más antiguo. */
export function yearsOf(s: AppState, today: DayKey): number[] {
  const out = new Set<number>(), add = (d: DayKey) => { if (d <= today) out.add(Number(d.slice(0, 4))); };
  for (const l of s.logs) if (!l.deleted) add(l.day);
  for (const e of shownEntries(s)) add(e.day);
  for (const c of s.checkins) add(c.day);
  return [...out].sort((a, b) => b - a);
}
const LETTERS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const monthName = (year: number, i: number) => formatDay(`${year}-${String(i + 1).padStart(2, '0')}-01`, { month: 'long' });
/**
 * El año en tarjetas. Solo cuenta lo que hubo: lo que no se registró no aparece, y nunca se señala lo que faltó.
 * Los cuadernos privados quedan fuera siempre.
 */
export function yearStory(s: AppState, idx: LogIndex, year: number, today: DayKey, skip: string[] = []): Slide[] {
  const from = `${year}-01-01`, to = `${year}-12-31` < today ? `${year}-12-31` : today, within = (d: DayKey) => d >= from && d <= to, out: Slide[] = [];
  const entries = shownEntries(s).filter((e) => within(e.day)).sort(byDay), photos = [...new Set(best(entries, 40).flatMap((e) => e.photos))];
  const months = <T,>(f: (m: string) => T) => LETTERS.map((label, i) => ({ label, value: f(`${year}-${String(i + 1).padStart(2, '0')}`) }));

  out.push({ id: 'cover', over: `${year === Number(today.slice(0, 4)) && today.slice(5) < '12-15' ? 'Lo que llevas de' : 'Tu año'}`, title: String(year), note: 'Pequeñas acciones que hicieron la diferencia.' });
  const cover = out[0]!, days = diffDays(`${year}-12-31`, from) + 1;

  // Hábitos: cuenta cada día cumplido.
  const met = new Map<Habit, DayKey[]>();
  for (const h of s.habits) { const days = [...(idx.get(h.id)?.keys() ?? [])].filter((d) => within(d) && isMet(h, idx, d)); if (days.length) met.set(h, days); }
  const done = [...met.values()].flat();
  if (done.length && !skip.includes('habits')) { const lit = new Set(done); cover.field = Array.from({ length: days }, (_, i) => lit.has(addDays(from, i))); }
  if (done.length) {
    const per = new Map<string, number>(); for (const d of done) per.set(d.slice(0, 7), (per.get(d.slice(0, 7)) ?? 0) + 1);
    const bars = months((m) => per.get(m) ?? 0), top = bars.reduce((a, b, i) => (b.value > bars[a]!.value ? i : a), 0);
    out.push({ id: 'habits', part: 'habits', over: 'Paso a paso', value: done.length, unit: `${done.length === 1 ? 'vez' : 'veces'} cumpliste un hábito`, bars, note: per.size > 1 ? `${cap(monthName(year, top))} fue tu mejor mes, con ${formatNumber(bars[top]!.value)}.` : undefined });
    // La racha se mide solo dentro del año.
    const runs = [...met.keys()].filter((h) => !isPeriodic(scheduleOn(h, to).rule)).map((h) => ({ h, n: streakOf({ ...h, start: h.start > from ? h.start : from }, idx, to).best })).sort((a, b) => b.n - a.n)[0];
    if (runs && runs.n > 2) out.push({ id: 'streak', part: 'habits', over: 'Tu mejor racha', value: runs.n, unit: 'días seguidos', note: runs.h.name, field: Array.from({ length: runs.n }, () => true) });
    const steady = [...met.keys()].map((h) => ({ h, r: consistency(h, idx, from, to, today) })).filter((x) => x.r.pct && x.r.due > 4).sort((a, b) => b.r.pct! - a.r.pct!).slice(0, 5);
    if (steady.length > 1) out.push({ id: 'steady', part: 'habits', over: 'Lo que más cuidaste', title: steady[0]!.h.name, rows: steady.map(({ h, r }) => ({ label: h.name, value: `${r.pct}%`, share: r.pct! / 100 })) });
    const sums = s.habits.filter((h) => !isBinary(h.kind) && h.kind !== 'limit' && h.kind !== 'reduction').map((h) => ({ h, n: [...(idx.get(h.id) ?? [])].reduce((a, [d, v]) => a + (within(d) ? v : 0), 0) })).filter((x) => x.n > 0);
    const words = ({ h, n }: (typeof sums)[number]) => (h.unit === 'min' ? (n >= 60 ? count(Math.round(n / 60), 'hora', 'horas') : `${formatNumber(n)} min`) : h.unit === 'ml' && n >= 1000 ? count(Math.round(n / 1000), 'litro', 'litros') : `${formatNumber(n)} ${h.unit}`.trim());
    if (sums.length > 1) out.push({ id: 'sums', part: 'habits', over: 'Poco a poco sumaste', rows: sums.slice(0, 6).map((x) => ({ label: x.h.name, value: words(x) })) });
    else if (sums[0]) out.push({ id: 'sums', part: 'habits', over: 'Poco a poco sumaste', title: words(sums[0]), note: sums[0].h.name });
  }

  const won = reached(s, idx, from, to), going = s.goals.filter((g) => !won.includes(g) && g.start <= to).map((g) => ({ g, p: goalProgress(g, s.habits, idx, to) })).filter((x) => x.p.pct > 0 && !x.p.done).sort((a, b) => b.p.pct - a.p.pct);
  if (won.length) out.push({ id: 'goals', part: 'goals', over: 'Tus metas', value: won.length, unit: won.length === 1 ? 'meta cumplida' : 'metas cumplidas', rows: won.slice(0, 5).map((g) => ({ label: g.name })) });
  else if (going.length) out.push({ id: 'goals', part: 'goals', over: 'Tus metas', title: 'Ya van en camino', rows: going.slice(0, 5).map(({ g, p }) => ({ label: g.name, value: `${p.pct}%`, share: p.pct / 100 })) });

  const moods = s.checkins.filter((c) => c.mood && within(c.day)), nights = s.sleep.filter((n) => within(n.day));
  if (moods.length > 3) out.push({ id: 'mood', part: 'wellbeing', over: 'Cómo te sentiste', title: MOOD[Math.round(average(moods.map((c) => c.mood!))) - 1], top: 5, bars: months((m) => { const v = moods.filter((c) => c.day.startsWith(m)); return v.length ? average(v.map((c) => c.mood!)) : null; }), note: nights.length > 3 ? `Dormiste ${hoursText(Math.round(average(nights.map((n) => n.hours)) * 60) / 60)} en promedio.` : `En promedio, en ${moods.length} días que anotaste.` });
  const wheels = s.wheels.filter((w) => within(w.day)).sort((a, b) => (a.day < b.day ? -1 : 1)), first = wheels[0], end = wheels[wheels.length - 1];
  if (first && end && first !== end) {
    const rows = s.areas.map((a) => ({ a, x: first.scores[a.id], y: end.scores[a.id] })).filter((r): r is { a: typeof r.a; x: number; y: number } => Boolean(r.x && r.y)).sort((p, q) => q.y - q.x - (p.y - p.x));
    if (rows.length) out.push({ id: 'wheel', part: 'wellbeing', over: 'Tu equilibrio', title: rows[0]!.y > rows[0]!.x ? `Lo que más creció: ${rows[0]!.a.name}` : 'Así cambió tu rueda', rows: rows.slice(0, 5).map((r) => ({ label: r.a.name, value: r.x === r.y ? `${r.y}` : `${r.x} a ${r.y}`, share: r.y / 10 })) });
  }

  if (entries.length) {
    const sheets = entries.reduce((a, e) => a + e.pages.length, 0), shots = new Set(entries.flatMap((e) => e.photos)).size, per = months((m) => entries.filter((e) => e.day.startsWith(m)).length);
    const extra = [shots && count(shots, 'foto', 'fotos'), sheets && count(sheets, 'hoja a mano', 'hojas a mano')].filter(Boolean).join(' y ');
    out.push({ id: 'diary', part: 'diary', over: 'Tu diario', value: entries.length, unit: entries.length === 1 ? 'momento guardado' : 'momentos guardados', bars: per, note: extra ? `Con ${extra}.` : undefined });
  }
  // Un momento tampoco dice, en su foto, lo que la persona pidió dejar fuera.
  const told = entries.map((e) => ({ ...e, ...(skip.includes('places') && { place: undefined }), ...(skip.includes('diary') && { title: '', text: '', song: undefined }) }));
  if (photos.length > 1) out.push({ id: 'photos', part: 'photos', over: 'Tu año en fotos', photos: photos.slice(0, 4) });
  const where = placesIn(entries); if (where.length) out.push({ id: 'places', part: 'places', over: 'Tus lugares', value: where.length, unit: where.length === 1 ? 'lugar' : 'lugares', rows: where.slice(0, 5) });
  for (const e of best(told.filter((x) => x.favorite || x.photos.length || x.mood === 5), 3)) out.push({ ...momentOf(e, `Un gran momento, ${formatDay(e.day, { day: 'numeric', month: 'long' })}`), id: `best-${e.id}` });
  if (out.length < 2) return [];
  const shown = out.filter((x) => !x.part || !skip.includes(x.part));
  return [...shown, { id: 'end', over: 'Lo que sigue', title: `Hola, ${year + 1}`, field: Array.from({ length: diffDays(`${year + 1}-12-31`, `${year}-12-31`) }, () => false), note: 'Todo esto lo hiciste tú, un día a la vez.', last: true }];
}
/** Las barras de una tarjeta, en puntos: cuántos lleva encendidos cada columna. Lo que hubo siempre enciende al menos uno. */
export function dotsOf(s: Pick<Slide, 'bars' | 'top'>): { rows: number; cols: { label: string; on: number }[] } {
  const bars = s.bars ?? [], rows = s.top && s.top <= 5 ? 5 : 8, top = s.top ?? Math.max(1, ...bars.map((b) => b.value ?? 0));
  return { rows, cols: bars.map((b) => ({ label: b.label, on: b.value ? Math.max(1, Math.round((b.value / top) * rows)) : 0 })) };
}
/** Puntos por fila, para que el campo quede más alto que ancho sin importar cuántos sean. */
export const fieldCols = (n: number) => (n > 200 ? 19 : n > 90 ? 13 : n > 35 ? 10 : 7);
