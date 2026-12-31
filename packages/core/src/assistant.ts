import { timeText } from './routines';
import { addDays, formatDay, monthStart, weekStart, type DayKey } from './dates';
import { hoursText, inGlasses } from './day';
import { activeDayStreak, consistency, formatNumber, isBinary, isMet, streakOf, type Habit, type HabitKind, type LogIndex } from './habits';
import { findEntries, shownEntries } from './journal';
import { habitScore, parseQuick, plainWords, type QuickItem } from './quick';
import type { SlideRow } from './memories';
import type { Entry } from './schema';
import type { AppState, Store } from './store';
import type { AreaId } from './tokens';

/** Hábito que se propone. Nada se crea hasta que la persona lo acepta. */
export interface HabitIdea { name: string; kind: HabitKind; unit: string; target: number; step: number; area: AreaId; icon: string }
export type Reply =
  | { type: 'records'; items: QuickItem[] }
  | { type: 'answer'; title: string; text?: string; rows?: SlideRow[]; go?: { tab: string; sub: string; label: string } }
  | { type: 'entries'; q: string; entries: Entry[] }
  | { type: 'propose'; text: string; habit: HabitIdea; /** Nombre sugerido para una meta. */ goal?: string }
  | { type: 'note'; text: string };

/** Ejemplos de lo que se puede pedir. */
export const ASKS = ['Resume mi semana', '¿Qué hábitos he mejorado?', 'Quiero aprender francés', 'Busca mar en mi diario'];
const cap = (s: string) => s.charAt(0).toLocaleUpperCase('es') + s.slice(1);
const live = (s: AppState) => s.habits.filter((h) => !h.archived);

/** El periodo del que se habla. */
function periodIn(t: string, today: DayKey): { from: DayKey; to: DayKey; name: string } {
  if (/\bayer\b/.test(t)) return { from: addDays(today, -1), to: addDays(today, -1), name: 'ayer' };
  if (/\bhoy\b/.test(t)) return { from: today, to: today, name: 'hoy' };
  if (/semana pasada/.test(t)) { const to = addDays(weekStart(today), -1); return { from: weekStart(to), to, name: 'la semana pasada' }; }
  if (/mes pasado/.test(t)) { const to = addDays(monthStart(today), -1); return { from: monthStart(to), to, name: 'el mes pasado' }; }
  if (/\bmes\b/.test(t)) return { from: monthStart(today), to: today, name: 'este mes' };
  if (/\bano\b/.test(t)) return { from: `${today.slice(0, 4)}-01-01`, to: today, name: 'este año' };
  // «Mi semana» son los últimos siete días: un lunes, la semana del calendario estaría casi vacía.
  return { from: addDays(today, -6), to: today, name: 'los últimos 7 días' };
}
const amountOf = (h: Habit, n: number) => (inGlasses(h) ? `${formatNumber(n / 250)} vasos` : h.unit === 'min' && n >= 60 ? hoursText(n / 60) : `${formatNumber(n)} ${h.unit}`.trim());

function summary(s: AppState, idx: LogIndex, t: string, today: DayKey): Reply {
  const p = periodIn(t, today), rows: SlideRow[] = [], rates = live(s).map((h) => ({ h, r: consistency(h, idx, p.from, p.to, today) })).filter((x) => x.r.due), done = rates.reduce((a, x) => a + x.r.done, 0), due = rates.reduce((a, x) => a + x.r.due, 0);
  for (const { h, r } of [...rates].sort((a, b) => (b.r.pct ?? 0) - (a.r.pct ?? 0)).slice(0, 6)) rows.push({ label: h.name, value: `${r.done} de ${r.due}`, share: (r.pct ?? 0) / 100 });
  const inside = (d: DayKey) => d >= p.from && d <= p.to, nights = s.sleep.filter((n) => inside(n.day)), moods = s.checkins.filter((c) => c.mood && inside(c.day)), entries = shownEntries(s).filter((e) => inside(e.day)).length;
  const more = [nights.length > 0 && `dormiste ${hoursText(nights.reduce((a, n) => a + n.hours, 0) / nights.length)} en promedio`, moods.length > 0 && `tu ánimo fue ${['muy bajo', 'bajo', 'neutral', 'bueno', 'excelente'][Math.round(moods.reduce((a, c) => a + c.mood!, 0) / moods.length) - 1]}`, entries > 0 && `escribiste ${entries} ${entries === 1 ? 'entrada' : 'entradas'}`].filter(Boolean) as string[];
  if (!due && !more.length) return { type: 'answer', title: `Aún no hay registros de ${p.name}`, text: 'Cuéntame algo que hayas hecho y empezamos.' };
  const text = more.length ? `${cap(more.length > 1 ? `${more.slice(0, -1).join(', ')} y ${more[more.length - 1]}` : more[0]!)}.` : undefined;
  return { type: 'answer', title: due ? `${cap(p.name)}: ${done} de ${due} hábitos cumplidos` : cap(p.name), rows, text, go: { tab: 'habitos', sub: 'estadisticas', label: 'Ver estadísticas' } };
}
/** Compara las últimas cuatro semanas con las cuatro anteriores. */
function progress(s: AppState, idx: LogIndex, today: DayKey, all: boolean): Reply {
  const list = live(s).flatMap((h) => { const a = consistency(h, idx, addDays(today, -28), addDays(today, -1), today), b = consistency(h, idx, addDays(today, -56), addDays(today, -29), today); return a.due > 2 && b.due > 2 ? [{ h, now: a.pct!, by: a.pct! - b.pct! }] : []; }).sort((a, b) => b.by - a.by);
  const up = list.filter((x) => x.by > 0), shown = (all ? list : up).slice(0, 6);
  if (!list.length) return { type: 'answer', title: 'Todavía es pronto para comparar', text: 'Con unas ocho semanas de registros podré decirte qué ha cambiado.' };
  return { type: 'answer', title: up.length ? `${up[0]!.h.name} es lo que más mejoró` : 'Te mantienes estable', text: 'Últimas cuatro semanas frente a las cuatro anteriores.', rows: (shown.length ? shown : list.slice(0, 4)).map((x) => ({ label: x.h.name, value: x.by ? `${x.by > 0 ? '+' : ''}${x.by} puntos` : 'igual', share: x.now / 100 })), go: { tab: 'habitos', sub: 'estadisticas', label: 'Ver estadísticas' } };
}
/** Qué ayudaría: el día de la semana más flojo del hábito que más cuesta, sin reproches. */
function steadier(s: AppState, idx: LogIndex, today: DayKey): Reply {
  const list = live(s).map((h) => ({ h, r: consistency(h, idx, addDays(today, -42), addDays(today, -1), today) })).filter((x) => x.r.due > 6).sort((a, b) => a.r.pct! - b.r.pct!), low = list[0];
  if (!low || low.r.pct! >= 85) return { type: 'answer', title: low ? 'Vas muy bien' : 'Empecemos por poco', text: low ? 'Todos tus hábitos pasan del 85%. Mantén el ritmo y agrega algo nuevo solo si te hace ilusión.' : 'Elige un solo hábito, pequeño, y márcalo unos días. Con eso podré sugerirte ajustes.' };
  const half = isBinary(low.h.kind) || low.h.schedules.at(-1)!.target <= low.h.step ? null : amountOf(low.h, Math.max(low.h.step, Math.round(low.h.schedules.at(-1)!.target / 2 / low.h.step) * low.h.step));
  const best = list[list.length - 1]!;
  return { type: 'answer', title: `Empieza por ${low.h.name}`, text: `${half ? `Prueba con ${half} durante dos semanas; ya habrá tiempo de subir. ` : 'Prueba con menos días por semana y súbelos poco a poco. '}${best !== low ? `Hacerlo justo después de «${best.h.name}», que ya tienes firme, ayuda a recordarlo.` : ''}`.trim(), rows: [low, ...(best !== low ? [best] : [])].map((x) => ({ label: x.h.name, value: `${x.r.pct}%`, share: x.r.pct! / 100 })) };
}
function howMuch(s: AppState, idx: LogIndex, t: string, today: DayKey): Reply | null {
  const p = periodIn(t, today), within = (d: DayKey) => d >= p.from && d <= p.to;
  if (/\bdorm/.test(t)) { const n = s.sleep.filter((x) => within(x.day)); return { type: 'answer', title: n.length ? `${hoursText(n.reduce((a, x) => a + x.hours, 0) / n.length)} por noche` : `Sin registros de sueño, ${p.name}`, text: n.length ? `En promedio, ${p.name}.` : undefined }; }
  const h = live(s).map((x) => ({ x, n: habitScore(t, x) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0]?.x; if (!h) return null;
  let sum = 0; for (const [d, v] of idx.get(h.id) ?? []) if (within(d)) sum += isBinary(h.kind) ? Number(isMet(h, idx, d)) : v;
  return { type: 'answer', title: isBinary(h.kind) ? `${sum} ${sum === 1 ? 'vez' : 'veces'}` : amountOf(h, sum), text: `${h.name}, ${p.name}.` };
}
const KNOWN: [RegExp, Omit<HabitIdea, 'name'>][] = [
  [/\bleer|lectura|libro/, { kind: 'quantity', unit: 'páginas', target: 10, step: 5, area: 'learning', icon: 'book' }],
  [/medit|respirar/, { kind: 'duration', unit: 'min', target: 5, step: 5, area: 'wellness', icon: 'flower' }],
  [/correr|caminar|ejercicio|entrenar|gimnasio|nadar|bici|yoga/, { kind: 'duration', unit: 'min', target: 20, step: 5, area: 'health', icon: 'dumbbell' }],
  [/agua/, { kind: 'accumulate', unit: 'ml', target: 2000, step: 250, area: 'water', icon: 'droplet' }],
  [/aprender|estudiar|practicar|tocar|idioma/, { kind: 'duration', unit: 'min', target: 15, step: 5, area: 'learning', icon: 'brain' }],
  [/escribir|diario/, { kind: 'check', unit: '', target: 1, step: 1, area: 'journal', icon: 'pen' }],
];
function propose(wish: string): Reply {
  const w = wish.replace(/[.!¡¿?]+/g, '').trim(), t = plainWords(w), stop = /^(?:dejar de|no) (.+)$/i.exec(w);
  if (stop) return { type: 'propose', text: 'Puedes llevar la cuenta de los días que lo logras. Si un día no sale, la cuenta vuelve a empezar y ya.', habit: { name: cap(`no ${stop[1]!}`).slice(0, 80), kind: 'abstain', unit: '', target: 1, step: 1, area: 'health', icon: /fum/.test(t) ? 'nosmoke' : 'leaf' } };
  const known = KNOWN.find(([r]) => r.test(t))?.[1] ?? { kind: 'check' as const, unit: '', target: 1, step: 1, area: 'growth' as const, icon: 'sparkles' };
  return { type: 'propose', text: known.kind === 'check' ? 'Un paso pequeño cada día basta para empezar.' : `Empieza con ${known.unit === 'ml' ? '8 vasos' : `${known.target} ${known.unit}`} al día. Podrás cambiarlo cuando quieras.`, habit: { ...known, name: cap(w).slice(0, 80) }, goal: cap(w).slice(0, 120) };
}

/**
 * Entiende lo que la persona escribe o dicta. Todo ocurre en el dispositivo: no se envía nada a ningún servicio.
 * No guarda: devuelve lo que entendió para que la persona lo confirme. No busca en cuadernos privados.
 */
export function interpret(text: string, s: AppState, idx: LogIndex, today: DayKey): Reply {
  const raw = text.trim(), t = plainWords(raw).replace(/^[¿¡\s]+/, ''), ask = /[¿?]/.test(raw);
  const note = /^(?:guarda|anota|apunta|escribe)(?:me)?\s+(?:(?:esto|esta?\s+(?:reflexi[oó]n|nota|idea|recuerdo|frase))(?:\s+en\s+(?:mi|el)\s+diario)?|en\s+(?:mi|el)\s+diario(?:\s+que)?)\s*[:,]?\s*([\s\S]+)$/i.exec(raw);
  if (note) return { type: 'note', text: cap(note[1]!.trim()) };
  const find = /^(?:busca|encuentra|buscar)(?:me)?\s+([\s\S]+)$/i.exec(raw);
  if (find) { const q = find[1]!.replace(/\s*\b(?:en|dentro de)\s+(?:mi|el)\s+diario\b\s*/gi, ' ').replace(/^\s*(?:esta\s+)?(?:frase|palabra|entradas?\s+(?:de|sobre|con))\s*:?\s*/i, '').replace(/[«»"“”?¿.]/g, '').trim(); if (q) return { type: 'entries', q, entries: findEntries(shownEntries(s), { q }) }; }
  if (/(ser|soy) (mas|mejor) constante|mas constancia|ayudame a (?:ser|tener)/.test(t)) return steadier(s, idx, today);
  if (/como he cambiado|resum\w* (de )?(mi|el|este|del) ano|mi ano\b/.test(t)) return { type: 'answer', title: 'Tu año, en tarjetas', text: 'Reúne tus hábitos, rachas, metas y mejores momentos.', go: { tab: 'diario', sub: 'recuerdos', label: 'Ver mi año' } };
  if (/^(resum|informe|como (voy|me fue|me ha ido|va mi))/.test(t)) return summary(s, idx, t, today);
  if (/mejorad|que ha cambiado|como van mis habitos|progres/.test(t) && (ask || /^(que|como|cuales)/.test(t))) return progress(s, idx, today, /como van/.test(t));
  if (/racha/.test(t)) { const best = live(s).map((h) => ({ h, r: streakOf(h, idx, today) })).filter((x) => x.r.current > 0).sort((a, b) => b.r.current - a.r.current).slice(0, 5), day = activeDayStreak(live(s), idx, today); return { type: 'answer', title: day.current ? `Llevas ${day.current} ${day.current === 1 ? 'día seguido' : 'días seguidos'}` : 'Tu próxima racha empieza hoy', text: day.best ? `Tu mejor racha: ${day.best} días.` : undefined, rows: best.map((x) => ({ label: x.h.name, value: `${x.r.current} ${x.r.unit}` })) }; }
  if (/^cuant[oa]s?\b/.test(t)) { const a = howMuch(s, idx, t, today); if (a) return a; }
  const wish = /^(?:quiero|quisiera|me gustar[ií]a|voy a empezar a)\s+([\s\S]+)$/i.exec(raw);
  if (wish) return propose(wish[1]!);
  return { type: 'records', items: parseQuick(raw, s.habits, today) };
}

/** Avisa si algo ya estaba registrado ese día, para no contarlo dos veces. */
export function repeated(i: QuickItem, s: AppState, idx: LogIndex): string | null {
  if (i.type === 'habit') {
    if (isBinary(i.habit.kind)) return isMet(i.habit, idx, i.day) ? 'Ya estaba marcado' : null;
    return s.logs.some((l) => !l.deleted && l.habitId === i.habit.id && l.day === i.day && l.value === i.value) ? `Ya hay un registro igual de ${amountOf(i.habit, i.value)}` : null;
  }
  if (i.type === 'sleep') { const old = s.sleep.find((x) => x.day === i.day); return old ? `Reemplaza las ${hoursText(old.hours)} anotadas` : null; }
  if (i.type === 'mood') return s.checkins.find((c) => c.day === i.day)?.mood ? 'Reemplaza el ánimo de ese día' : null;
  return null;
}
/** «ayer», «martes 29» o nada si es hoy. */
export const whenText = (day: DayKey, today: DayKey) => (day === today ? '' : day === addDays(today, -1) ? 'ayer' : formatDay(day, { weekday: 'long', day: 'numeric' }));
const MOOD = ['Muy mal', 'Mal', 'Neutral', 'Bien', 'Excelente'];
/** Lo entendido, en dos partes: qué es y cuánto. */
export function itemText(i: QuickItem, today: DayKey): [string, string] {
  const when = i.type === 'unknown' || i.day === today ? '' : `, ${whenText(i.day, today)}`;
  if (i.type === 'habit') return [i.habit.name, `${isBinary(i.habit.kind) ? 'completado' : `+${amountOf(i.habit, i.value)}`}${when}`];
  if (i.type === 'sleep') return ['Sueño', `${hoursText(i.hours)}${i.from ? `, de ${timeText(i.from)} a ${timeText(i.to!)}` : ''}${when}`];
  if (i.type === 'mood') return ['Ánimo', `${MOOD[i.mood - 1]}${when}`];
  return [i.text, i.type === 'ask' ? '¿Cuál es?' : 'no lo reconocí'];
}
/** Guarda lo confirmado. Devuelve cuántos registros fueron. */
export function saveItems(store: Store, items: QuickItem[]): number {
  let n = 0;
  for (const i of items) {
    if (i.type === 'habit') { if (isBinary(i.habit.kind)) store.toggle(i.habit, i.day, true); else store.addLog(i.habit.id, i.day, i.value); }
    else if (i.type === 'sleep') { if (i.from && i.to) store.setSleepTimes(i.day, i.from, i.to); else store.setSleep(i.day, i.hours); }
    else if (i.type === 'mood') store.setCheckin(i.day, { mood: i.mood });
    else continue;
    n++;
  }
  return n;
}
/** Convierte la propuesta aceptada en un hábito diario que empieza hoy. */
export const habitFrom = (h: HabitIdea, id: string, today: DayKey): Habit => ({ id, name: h.name, motivation: '', icon: h.icon, area: h.area, kind: h.kind, unit: h.unit, step: h.step, start: today, schedules: [{ from: today, rule: { type: 'daily' }, target: h.target }], pauses: [], archived: false, updatedAt: '' });
