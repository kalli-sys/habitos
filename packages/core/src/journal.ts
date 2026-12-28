import { addDays, diffDays, monthStart, type DayKey } from './dates';
import { lookOf, type FirstPage } from './ink';
import type { Entry, Notebook } from './schema';
import type { AppState } from './store';
import { boardPhotos } from './vision';

export const newEntry = (id: string, day: DayKey, patch: Partial<Entry> = {}): Entry =>
  ({ id, day, title: '', text: '', photos: [], audios: [], files: [], pages: [], tags: [], favorite: false, versions: [], at: '', updatedAt: '', ...patch });
/** Una entrada en blanco no se guarda. */
export const isBlank = (e: Entry) => !e.title.trim() && !e.text.trim() && !e.photos.length && !e.audios.length && !e.files.length && !e.pages.length && !e.place?.trim() && !e.song?.title.trim();

/** Fotos, audios y hojas en uso. Todo lo demás se puede borrar del dispositivo. */
export function usedFiles(s: Pick<AppState, 'boards' | 'entries'> & Partial<Pick<AppState, 'notebooks' | 'papers'>>): Set<string> {
  const used = boardPhotos(s.boards);
  for (const n of s.notebooks ?? []) if (n.cover) used.add(n.cover);
  for (const p of s.papers ?? []) { if (p.ink) used.add(p.ink); p.photos?.forEach((x) => used.add(x)); }
  for (const e of s.entries) { e.photos.forEach((p) => used.add(p)); e.audios.forEach((a) => used.add(a.id)); e.files.forEach((f) => used.add(f.id)); e.pages.forEach((p) => { if (p.ink) used.add(p.ink); p.photos?.forEach((x) => used.add(x)); p.old?.forEach((o) => used.add(o.ink)); }); }
  return used;
}

// Texto con formato ----------------------------------------------------------
export interface Span { text: string; bold?: boolean; italic?: boolean }
export type BlockType = 'text' | 'title' | 'sub' | 'item' | 'num' | 'quote' | 'note' | 'rule' | 'photo' | 'file';
/** Cada renglón del texto es un bloque. Las fotos y los archivos guardan solo su identificador. */
export interface TextBlock { type: BlockType; spans: Span[]; id?: string }
const prefix = { title: '# ', item: '- ', quote: '> ' } as const;
const heads: [BlockType, RegExp, string][] = [['sub', /^## /, '## '], ['title', /^# /, '# '], ['item', /^- /, '- '], ['num', /^\d+\. /, '1. '], ['quote', /^> /, '> '], ['note', /^! /, '! ']];
export const blockNames: Record<BlockType, string> = { text: 'Texto', title: 'Título', sub: 'Subtítulo', item: 'Lista', num: 'Lista numerada', quote: 'Cita', note: 'Destacado', rule: 'Separador', photo: 'Imagen', file: 'Archivo' };
const marks = { bold: '**', italic: '_' } as const;
export type Format = keyof typeof prefix | keyof typeof marks;
export const formatNames: Record<Format, string> = { bold: 'Negrita', italic: 'Cursiva', title: 'Título', item: 'Lista', quote: 'Cita' };

function spansOf(text: string, on: Omit<Span, 'text'> = {}): Span[] {
  const m = /\*\*(.+?)\*\*|(?<![\p{L}\p{N}_])_([^_]+)_(?![\p{L}\p{N}_])/u.exec(text);
  if (!m) return text ? [{ text, ...on }] : [];
  return [...spansOf(text.slice(0, m.index), on), ...spansOf((m[1] ?? m[2])!, { ...on, ...(m[1] ? { bold: true } : { italic: true }) }), ...spansOf(text.slice(m.index + m[0].length), on)];
}
/** Convierte lo escrito en bloques para mostrarlos. Nunca produce HTML. */
export function blocksOf(text: string): TextBlock[] {
  return text.split('\n').map((line) => {
    if (line === '---') return { type: 'rule', spans: [] };
    const m = /^(!?)\[\]\(([\w-]{1,80})\)$/.exec(line);
    if (m) return { type: m[1] ? 'photo' : 'file', spans: [], id: m[2]! };
    const h = heads.find(([, r]) => r.test(line));
    return { type: h?.[0] ?? 'text', spans: spansOf(h ? line.replace(h[1], '') : line) };
  });
}
/** Lo contrario de `blocksOf`. */
export function textOf(blocks: TextBlock[]): string {
  let n = 0;
  return blocks.map((b) => {
    n = b.type === 'num' ? n + 1 : 0;
    if (b.type === 'rule') return '---';
    if (b.type === 'photo' || b.type === 'file') return `${b.type === 'photo' ? '!' : ''}[](${b.id})`;
    const body = b.spans.map((s) => {
      // Los espacios quedan fuera de las marcas para que siempre se vuelvan a leer igual.
      const [, a = '', t = '', z = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s.text)!; if (!t) return s.text;
      const i = s.italic && !t.includes('_') ? `_${t}_` : t; return `${a}${s.bold ? `**${i}**` : i}${z}`;
    }).join('').replace(/\n/g, ' ');
    return `${b.type === 'num' ? `${n}. ` : heads.find(([t]) => t === b.type)?.[2] ?? ''}${body}`;
  }).join('\n');
}
/** Separa un renglón en su tipo y lo que dice, para editarlo por su cuenta. */
export function lineOf(line: string): { type: BlockType; body: string; id?: string } {
  const [b] = blocksOf(line), h = heads.find(([t]) => t === b!.type);
  return { type: b!.type, body: b!.id || b!.type === 'rule' ? '' : h ? line.replace(h[1], '') : line, id: b!.id };
}
export const lineAs = (type: BlockType, body: string) => (type === 'rule' ? '---' : (heads.find(([t]) => t === type)?.[2] ?? '') + body);
/** Vuelve a contar las listas numeradas después de mover o quitar renglones. */
export function recount(lines: string[]): string {
  let n = 0;
  return lines.map((l) => { n = /^\d+\. /.test(l) ? n + 1 : 0; return n ? l.replace(/^\d+/, String(n)) : l; }).join('\n');
}
/** Fotos y archivos puestos dentro del texto. */
export const placedIn = (text: string): Set<string> => new Set(blocksOf(text).flatMap((b) => (b.id ? [b.id] : [])));
/** Lugar en el texto original que corresponde a la letra `n` de un renglón ya con formato, para poner ahí el cursor. */
export function sourceAt(line: string, n: number): number {
  const b = blocksOf(line)[0]!, seen = b.spans.map((x) => x.text).join(''); let at = heads.find(([t]) => t === b.type)?.[1].exec(line)![0].length ?? 0;
  if (n >= seen.length) return line.length;
  for (let i = 0; i < n; i++) at = line.indexOf(seen[i]!, at) + 1;
  return at;
}
export const plainText = (text: string) => blocksOf(text).map((b) => b.spans.map((x) => x.text).join('')).filter(Boolean).join(' ');

/** Pone o quita un formato en la selección y devuelve dónde queda el cursor. */
export function applyFormat(text: string, start: number, end: number, f: Format): { text: string; start: number; end: number } {
  if (f === 'bold' || f === 'italic') {
    const m = marks[f], n = m.length, picked = text.slice(start, end);
    if (text.slice(start - n, start) === m && text.slice(end, end + n) === m) return { text: text.slice(0, start - n) + picked + text.slice(end + n), start: start - n, end: end - n };
    return { text: text.slice(0, start) + m + picked + m + text.slice(end), start: start + n, end: end + n };
  }
  const from = text.lastIndexOf('\n', start - 1) + 1, stop = text.indexOf('\n', end), to = stop < 0 ? text.length : stop;
  const lines = text.slice(from, to).split('\n'), all = lines.every((l) => l.startsWith(prefix[f]));
  const next = lines.map((l) => (all ? '' : prefix[f]) + l.replace(/^(#{1,2}|[>!-]|\d+\.) /, '')).join('\n');
  const first = next.split('\n')[0]!.length - lines[0]!.length;
  return { text: text.slice(0, from) + next + text.slice(to), start: Math.max(from, start + first), end: Math.max(from, end + next.length - (to - from)) };
}

// Versiones -------------------------------------------------------------------
/** Conserva cómo estaba el texto antes de una sesión de edición. */
export function withVersion(e: Entry, old: Pick<Entry, 'title' | 'text' | 'updatedAt'>): Entry {
  if (!old.title.trim() && !old.text.trim()) return e;
  return { ...e, versions: [{ at: old.updatedAt, title: old.title, text: old.text }, ...e.versions].slice(0, 10) };
}

// Búsqueda ---------------------------------------------------------------------
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');
export interface EntryFilter { q?: string; tag?: string; notebook?: string; mood?: number; favorite?: boolean }
/** Entradas que cumplen todo, de la más reciente a la más antigua. No distingue acentos ni mayúsculas. */
export function findEntries(entries: Entry[], f: EntryFilter = {}): Entry[] {
  const words = plain(f.q ?? '').split(/\s+/).filter(Boolean);
  return entries.filter((e) => {
    if ((f.favorite && !e.favorite) || (f.tag && !e.tags.includes(f.tag)) || (f.notebook && e.notebook !== f.notebook) || (f.mood && e.mood !== f.mood)) return false;
    if (!words.length) return true;
    const all = plain([e.title, plainText(e.text), e.place, e.song?.title, e.song?.artist, ...e.tags, ...e.files.map((f) => f.name)].filter(Boolean).join(' '));
    return words.every((w) => all.includes(w));
  }).sort((a, b) => (a.day === b.day ? (a.at < b.at ? 1 : -1) : a.day < b.day ? 1 : -1));
}
/** Agrupa por mes y conserva el orden recibido. */
export function byMonth(entries: Entry[]): { month: DayKey; entries: Entry[] }[] {
  const out: { month: DayKey; entries: Entry[] }[] = [];
  for (const e of entries) { const month = monthStart(e.day), last = out[out.length - 1]; if (last?.month === month) last.entries.push(e); else out.push({ month, entries: [e] }); }
  return out;
}
/** Etiquetas de la más usada a la menos usada. */
export function tagsOf(entries: Entry[]): string[] {
  const n = new Map<string, number>();
  for (const e of entries) for (const t of e.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([t]) => t);
}
/** Separa por comas y quita «#», espacios y repetidas. */
export function parseTags(s: string): string[] {
  const seen = new Set<string>();
  return s.split(/[,\n]/).map((t) => t.replace(/^[\s#]+/, '').trim().slice(0, 30)).filter((t) => t && !seen.has(plain(t)) && seen.add(plain(t))).slice(0, 12);
}

// Archivos ---------------------------------------------------------------------
export const MAX_FILE = 25_000_000;
/** Tipo en palabras y tamaño, como «PDF, 1.2 MB». */
export function fileInfo(f: { name: string; type: string; size: number }): string {
  const ext = /\.([\p{L}\p{N}]{1,5})$/u.exec(f.name)?.[1]?.toUpperCase(), kind = f.type === 'application/pdf' ? 'PDF' : f.type.startsWith('video/') ? 'Video' : f.type.startsWith('image/') ? 'Imagen' : ext ?? 'Archivo';
  return `${kind}, ${f.size < 1_000_000 ? `${Math.max(1, Math.round(f.size / 1000))} KB` : `${(f.size / 1_000_000).toFixed(1)} MB`}`;
}

/** Páginas para empezar con algo escrito. */
export const TEMPLATES: { name: string; icon: string; title: string; text: string }[] = [
  { name: 'Mi día', icon: '☀️', title: 'Mi día', text: '## Lo mejor de hoy\n\n## Lo que aprendí\n\n## Mañana quiero sentirme\n' },
  { name: 'Gratitud', icon: '🌿', title: 'Gratitud', text: '! Tres cosas buenas de hoy, por pequeñas que sean.\n1. ' },
  { name: 'Viaje', icon: '🧭', title: '', text: '## Dónde estuve\n\n## Lo que no quiero olvidar\n- \n## Lo que comí\n' },
  { name: 'Idea', icon: '💡', title: '', text: '> Lo que se me ocurrió\n\n## Por qué me gusta\n' },
];
/** Cómo empieza una entrada nueva de un cuaderno. */
/** Las entradas que se pueden mostrar en cualquier parte: las de cuadernos privados solo se ven dentro de ellos. */
export function shownEntries(s: Pick<AppState, 'entries' | 'notebooks'>): Entry[] {
  const hidden = new Set(s.notebooks.filter((n) => n.hidden).map((n) => n.id));
  return hidden.size ? s.entries.filter((e) => !e.notebook || !hidden.has(e.notebook)) : s.entries;
}
/** Cómo empieza la primera hoja a mano de un cuaderno. */
export function firstPage(s: Pick<AppState, 'notebooks' | 'papers'>, notebook?: string): FirstPage | undefined {
  const n = s.notebooks.find((x) => x.id === notebook), own = s.papers.find((p) => p.id === n?.own);
  return own ? { ...lookOf(own), ink: own.ink } : n?.paper && { paper: n.paper };
}
export const isHidden = (s: Pick<AppState, 'notebooks'>, notebook?: string) => Boolean(notebook && s.notebooks.some((n) => n.id === notebook && n.hidden));
export function notebookStart(n?: Notebook): Partial<Entry> {
  const t = TEMPLATES.find((x) => x.name === n?.template);
  return n ? { notebook: n.id, ...(t && { title: t.title, icon: t.icon, text: t.text }) } : {};
}
export const PAGE_ICONS = ['☀️', '🌙', '⭐️', '🌿', '🌸', '🌊', '⛰️', '🌧️', '🔥', '❤️', '🫶', '😊', '🥹', '😌', '😴', '💪', '🏃', '🧘', '🚴', '🏊', '📚', '✍️', '🎧', '🎬', '🎨', '📷', '☕️', '🍽️', '🥑', '🍰', '🏡', '🛋️', '✈️', '🧭', '🚗', '🎒', '🎉', '🎁', '👨‍👩‍👧', '🐶', '🐱', '💡', '🎯', '🏆', '🧠', '🕊️', '🙏', '📝'];

export const PROMPTS = [
  '¿Qué agradeces del día de hoy?', '¿Qué aprendiste hoy?', '¿Cómo te sentiste durante el día?', '¿Qué momento te gustaría conservar?',
  '¿Qué pequeño avance lograste?', '¿Qué te acerca a tus objetivos?', '¿Qué te gustaría mejorar de ti?',
];
/** Una pregunta distinta cada día; `skip` pide otra. */
export const promptFor = (day: DayKey, skip = 0): string => PROMPTS[(((diffDays(day, '2026-01-01') + skip) % PROMPTS.length) + PROMPTS.length) % PROMPTS.length]!;
/** Minutos y segundos de un audio. */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const MAX_AUDIO_SECONDS = 600;
/** Título de una entrada en las listas. */
export const entryName = (e: Entry) => e.title.trim() || plainText(e.text).slice(0, 80) || e.place || e.song?.title || (e.photos.length ? 'Fotografías' : e.pages.length ? 'Nota a mano' : e.files[0] ? e.files[0].name : e.audios.length ? 'Nota de voz' : 'Sin título');
export const dayLabel = (day: DayKey, today: DayKey): string | null => (day === today ? 'Hoy' : day === addDays(today, -1) ? 'Ayer' : null);
