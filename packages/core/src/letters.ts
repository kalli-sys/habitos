import { diffDays, type DayKey } from './dates';
import { fixedId } from './cloud';
import { newEntry } from './journal';
import { monthsBefore } from './memories';
import type { Entry, Letter } from './schema';

export type LetterState = 'sealed' | 'ready' | 'opened';
export const letterState = (l: Letter, today: DayKey): LetterState => (l.opened ? 'opened' : l.opens <= today ? 'ready' : 'sealed');
/** Primero las que ya se pueden abrir, luego las selladas por cercanía y al final las leídas, de la más reciente. */
export function lettersOf(list: Letter[], today: DayKey): Letter[] {
  const rank = { ready: 0, sealed: 1, opened: 2 };
  return [...list].sort((a, b) => { const x = letterState(a, today), y = letterState(b, today); return rank[x] - rank[y] || (x === 'opened' ? (a.opened! < b.opened! ? 1 : -1) : a.opens < b.opens ? -1 : 1); });
}
export const readyLetters = (list: Letter[], today: DayKey) => list.filter((l) => letterState(l, today) === 'ready');
/** Fechas sugeridas, contadas desde hoy. */
export function letterDates(today: DayKey): { label: string; day: DayKey }[] {
  const year = Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0);
  return [{ label: 'En un mes', day: monthsBefore(today, -1) }, { label: 'En seis meses', day: monthsBefore(today, -6) }, { label: 'En un año', day: monthsBefore(today, -12) }, { label: `Fin de ${year}`, day: `${year}-12-31` }].filter((x, i, all) => all.findIndex((y) => y.day === x.day) === i);
}
/** Cuánto falta, en palabras. */
export function waitText(opens: DayKey, today: DayKey): string {
  const n = diffDays(opens, today);
  if (n <= 0) return 'Ya puedes abrirla';
  if (n === 1) return 'Falta un día';
  if (n < 60) return `Faltan ${n} días`;
  const m = Math.round(n / 30.44); return m < 24 ? `Faltan ${m} meses` : `Faltan ${Math.round(n / 365.25)} años`;
}
/** Copia en el diario de la nota de un amigo, el día en que se guarda. */
export const friendNoteEntry = (n: { id: string; name: string; title: string }, text: string, today: DayKey): Entry => newEntry(letterEntryId(n.id), today, { title: n.title || `Nota de ${n.name}`.slice(0, 120), icon: '✉️', text: `${text}\n\n${n.name}`, tags: ['Carta'] });
export const letterEntryId = (id: string) => fixedId(`carta/${id}`);
/** Copia de la carta para el diario, en el día en que se escribió. Siempre es la misma entrada, así no se repite. */
export const letterEntry = (l: Letter): Entry => newEntry(letterEntryId(l.id), l.written, { title: l.title || 'Carta a mi yo del futuro', icon: '✉️', text: l.text, tags: ['Carta'] });
