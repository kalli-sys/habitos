import { dayOf, type DayKey } from './dates';
import { blocksOf, entryName, isBlank, isHidden, newEntry, parseTags, placedIn, withVersion } from './journal';
import { parseGeo } from './places';
import { syncRecord } from './record';
import type { Entry, Geo } from './schema';
import type { Store } from './store';

/** Carpeta de Habitos dentro de la de Obsidian. Las demás notas no se leen. */
export const VAULT_DIR = 'Habitos';
export const VAULT_FILES = 'Adjuntos';
/** El registro de hábitos, metas y bienestar (`record.ts`). No son entradas: nunca se traen al diario. */
export const RECORD_DIR = 'Registro';
export const inRecord = (path: string) => /^(?:Habitos\/)?Registro\//.test(path);
/** Los archivos que `Vault.notes()` debe listar: las notas y el mapa visual del registro. */
export const inVault = (path: string) => (/\.md$/i.test(path) && !path.startsWith(`${VAULT_FILES}/`)) || (inRecord(path) && /\.canvas$/i.test(path));
export const MOOD_WORDS = ['Muy mal', 'Mal', 'Neutral', 'Bien', 'Excelente'];
const OWN = ['habitos', 'titulo', 'fecha', 'icono', 'animo', 'lugar', 'ubicacion', 'cancion', 'artista', 'favorita', 'tags', 'portada', 'archivos', 'audios', 'hojas'];

/** Nombre que aceptan Obsidian, iOS, Android y Windows. */
export const safeName = (s: string) => s.normalize('NFC').replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|[. ]+$/g, '').slice(0, 80).trim();
export const notePath = (e: Entry) => `${`${e.day} ${safeName(entryName(e)).slice(0, 60)}`.trim()}.md`;
const extOf = (name: string) => /\.([\p{L}\p{N}]{1,8})$/u.exec(name)?.[1]?.toLowerCase() ?? '';

// Adjuntos ---------------------------------------------------------------------
export type VaultKind = 'photo' | 'file' | 'audio' | 'page';
export interface VaultFile { id: string; name: string; kind: VaultKind }
/** Nombres de los adjuntos de una entrada. Llevan el identificador para reconocerlos al volver. */
export function vaultFiles(e: Entry, audioExt: (id: string) => string = () => 'm4a'): VaultFile[] {
  return [
    ...e.photos.map((id) => ({ id, name: `foto-${id}.jpg`, kind: 'photo' as const })),
    ...e.files.map((f) => { const x = extOf(f.name), base = safeName(x ? f.name.slice(0, -x.length - 1) : f.name).slice(0, 60) || 'Archivo'; return { id: f.id, name: `${base} (${f.id.slice(0, 8)})${x && `.${x}`}`, kind: 'file' as const }; }),
    ...e.audios.map((a) => ({ id: a.id, name: `audio-${a.id}.${audioExt(a.id)}`, kind: 'audio' as const })),
    ...e.pages.flatMap((p) => (p.ink ? [{ id: p.ink, name: `hoja-${p.ink}.png`, kind: 'page' as const }] : [])),
  ];
}
const slug = (tag: string) => tag.trim().replace(/\s+/g, '-');

// Texto --------------------------------------------------------------------------
const listed = (l: string) => /^([-*+]|\d+\.) /.test(l), plainLine = (l: string) => !/^(#{1,6} |>|[-*+] |\d+\. )/.test(l);
const callout = (l: string) => /^> ?\[!/.test(l);
/** Renglones que Markdown uniría si no hubiera uno en blanco entre ellos. */
const joins = (a: string, b: string) => Boolean(a && b) && (b === '---' || (a.startsWith('>') && (b.startsWith('>') ? callout(b) || /^> ?\[!note\] \S/i.test(a) : plainLine(b))) || (listed(a) && plainLine(b)));
/** Agrega (o quita) el renglón en blanco que separa esos casos. */
function spaced(lines: string[], by: 1 | -1): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length;) {
    out.push(lines[i]!); if (!lines[i]) { i++; continue; }
    let n = 0; while (lines[i + 1 + n] === '') n++;
    const next = lines[i + 1 + n];
    out.push(...Array<string>(next !== undefined && joins(lines[i]!, next) ? Math.max(0, n + by) : n).fill(''));
    i += n + 1;
  }
  return out;
}

const q = (s: string) => JSON.stringify(s), links = (names: string[]) => names.map((n) => `\n  - ${q(`[[${n}]]`)}`).join('');
/** La entrada como nota de Obsidian. `rest` son las propiedades que la persona agregó allá y se conservan tal cual. */
export function toNote(e: Entry, files: VaultFile[] = vaultFiles(e), rest = ''): string {
  const placed = placedIn(e.text), name = new Map(files.map((f) => [f.id, f.name])), of = (kind: VaultKind) => links(files.filter((f) => f.kind === kind && !placed.has(f.id)).map((f) => f.name));
  const body = e.text.split('\n').map((line) => {
    const b = blocksOf(line)[0]!;
    if (b.id) return name.has(b.id) ? `${b.type === 'photo' ? '!' : ''}[[${name.get(b.id)}]]` : line;
    return b.type === 'note' ? `> [!note] ${line.slice(2)}` : line;
  });
  const props = ([
    ['habitos', e.id], ['titulo', e.title.trim() && q(e.title.trim())], ['fecha', e.day], ['icono', e.icon && q(e.icon)], ['animo', e.mood && MOOD_WORDS[e.mood - 1]], ['lugar', e.place && q(e.place)], ['ubicacion', e.geo && q(`${e.geo.lat}, ${e.geo.lng}`)],
    ['cancion', e.song?.title && q(e.song.title)], ['artista', e.song?.artist && q(e.song.artist)], ['favorita', e.favorite && 'true'], ['tags', e.tags.map((t) => `\n  - ${q(slug(t))}`).join('')],
    ['portada', of('photo')], ['archivos', of('file')], ['audios', of('audio')], ['hojas', of('page')],
  ] as const).filter(([, v]) => v).map(([k, v]) => `${k}:${String(v).startsWith('\n') ? '' : ' '}${v}`);
  return `---\n${[...props, ...(rest ? [rest] : [])].join('\n')}\n---\n${spaced(body, 1).join('\n')}\n`;
}

/** Un adjunto que la nota menciona, en el lugar donde va. */
export interface NoteRef { name: string; embed: boolean }
export interface ParsedNote {
  id?: string; title?: string; day?: DayKey; icon?: string; mood?: number; place?: string; geo?: Geo; song?: Entry['song']; favorite: boolean; tags: string[];
  cover: string[]; files: string[]; audios: string[]; lines: (string | NoteRef)[]; rest: string;
}
function scalar(v: string): string {
  const s = v.trim();
  if (s.startsWith('"')) { try { return String(JSON.parse(s)); } catch { return s.replace(/^"|"$/g, ''); } }
  return s.startsWith("'") ? s.replace(/^'|'$/g, '').replace(/''/g, "'") : s.replace(/ #.*$/, '');
}
function listOf(raw: string): string[] {
  const [first = '', ...more] = raw.split('\n'), one = first.trim();
  if (/^\[(?!\[).*\]$/.test(one)) return (one.slice(1, -1).match(/"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,]+/g) ?? []).map(scalar).filter(Boolean);
  return [...(one ? [scalar(one)] : []), ...more.flatMap((l) => { const m = /^\s*- (.*)$/.exec(l); return m ? [scalar(m[1]!)] : []; })].filter(Boolean);
}
const target = (s: string) => /^!?\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]$/.exec(s.trim())?.[1]?.split('/').pop()?.trim();
const realDay = (s?: string) => { const m = /\b(\d{4}-\d{2}-\d{2})\b/.exec(s ?? '')?.[1]; return m && !Number.isNaN(Date.parse(m)) && new Date(m).toISOString().startsWith(m) ? m : undefined; };

/** Lee una nota de Obsidian, la haya creado Habitos o la persona. */
export function readNote(raw: string, path: string): ParsedNote {
  const src = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), m = /^---\n([\s\S]*?)(?:^|\n)---(?:\n|$)/.exec(src), own = new Map<string, string>(), rest: string[] = [];
  let into: string[] | null = null, key = '';
  for (const l of m ? m[1]!.split('\n') : []) {
    const k = /^([^\s#:-][^:]*):(?:\s|$)(.*)$/.exec(l) ?? /^([^\s#:-][^:]*):$/.exec(l);
    if (k) { key = k[1]!.trim().toLowerCase(); into = OWN.includes(key) ? null : rest; if (!into) { own.set(key, k[2] ?? ''); continue; } }
    if (into || !key) { if (l || into) (into ?? rest).push(l); } else own.set(key, `${own.get(key)}\n${l}`);
  }
  const get = (k: string) => { const v = own.get(k); return v === undefined ? undefined : scalar(v.split('\n')[0]!) || undefined; }, names = (k: string) => listOf(own.get(k) ?? '').flatMap((x) => target(x) ?? []);
  const body = spaced((m ? src.slice(m[0].length) : src).replace(/\n$/, '').split('\n'), -1), lines: ParsedNote['lines'] = [];
  for (let i = 0; i < body.length; i++) {
    const l = body[i]!, ref = target(l);
    if (ref && extOf(ref) && extOf(ref) !== 'md') lines.push({ name: ref, embed: l.trim().startsWith('!') });
    else if (/^> ?\[!note\][+-]?\s*$/i.test(l) && /^> ?\S/.test(body[i + 1] ?? '')) lines.push(`! ${body[++i]!.replace(/^> ?/, '')}`);
    else if (/^(\*\*\*|___)$/.test(l)) lines.push('---');
    else lines.push(l.replace(/^> ?\[!note\][+-]? /i, '! ').replace(/^[*+] /, '- ').replace(/^!?\[\]\([\w-]+\)$/, ' $&'));
  }
  const file = path.split('/').pop()!.replace(/\.md$/i, ''), mood = MOOD_WORDS.findIndex((w) => w.toLowerCase() === get('animo')?.toLowerCase()) + 1, song = get('cancion'), id = get('habitos');
  const date = realDay(get('fecha')) ?? realDay(rest.find((l) => /^(date|created|creado):/i.test(l))) ?? realDay(file);
  return {
    id: id && /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id) ? id.toLowerCase() : undefined,
    title: (get('titulo') ?? (id ? '' : file.replace(/^\d{4}-\d{2}-\d{2}\s*[-–]?\s*/, ''))).slice(0, 120), day: date, icon: get('icono')?.slice(0, 16), mood: mood || undefined, place: get('lugar')?.slice(0, 120), geo: parseGeo(get('ubicacion')),
    song: song ? { title: song.slice(0, 120), artist: get('artista')?.slice(0, 120) } : undefined, favorite: get('favorita') === 'true', tags: parseTags(listOf(own.get('tags') ?? '').join(',')),
    cover: names('portada'), files: names('archivos'), audios: names('audios'), lines, rest: rest.join('\n').replace(/\n+$/, ''),
  };
}

// Sincronización -------------------------------------------------------------------
export interface Taken { id: string; kind: 'photo' | 'file' | 'audio'; name?: string; type?: string; size?: number; seconds?: number }
/** Lo que cada plataforma sabe hacer con la carpeta. Las rutas son relativas a la carpeta Habitos. */
export interface Vault {
  notes(): Promise<{ path: string; at: number; /** Está en la nube y todavía no se descarga. */ away?: boolean }[]>;
  read(path: string): Promise<string>;
  /** Devuelve la hora de modificación que quedó. */
  write(path: string, text: string): Promise<number>;
  /** Nombres que ya están en la carpeta de adjuntos. */
  files(): Promise<Set<string>>;
  audioExt(id: string): Promise<string>;
  put(f: VaultFile, e: Entry): Promise<void>;
  /** Trae un adjunto a la app; con `id` conserva su identificador. null si no se encuentra. */
  take(name: string, id?: string): Promise<Taken | null>;
}
/** Cómo quedó cada nota la última vez: con eso se sabe qué lado cambió. */
export interface VaultLink { path: string; at: number; note: string; entry: string; /** Ya no está en la carpeta. */ gone?: boolean; /** Se eliminó en Habitos: la nota no se vuelve a traer. */ off?: boolean }
export interface VaultMemory { links: Record<string, VaultLink>; /** Notas que no se pudieron traer, para no insistir si no cambian. */ failed: Record<string, string>; /** Notas del registro: archivo y huella de lo último que se escribió. */ record?: Record<string, { path: string; print: string; file?: string }> }
export interface VaultResult { sent: number; got: number; failed: string[] }
export const emptyMemory = (): VaultMemory => ({ links: {}, failed: {} });

export function digest(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${s.length.toString(36)}`;
}
/** Entradas abiertas en pantalla: no se cambian mientras alguien escribe en ellas. */
export const openEntries = new Set<string>();

/**
 * Pone al día los dos lados. Eliminar en uno nunca borra en el otro. Si ambos cambiaron gana el más reciente
 * y el otro texto queda en «Versiones anteriores».
 */
export async function syncVault(store: Store, vault: Vault, mem: VaultMemory, uuid: () => string): Promise<VaultResult> {
  const out: VaultResult = { sent: 0, got: 0, failed: [] }, notes = (await vault.notes()).filter((n) => !inRecord(n.path)), have = await vault.files(), taken = new Set(notes.map((n) => n.path.toLowerCase())), seen = new Set<string>();
  const entry = (id: string) => store.getState().entries.find((e) => e.id === id), byPath = new Map(Object.entries(mem.links).map(([id, l]) => [l.path, id]));
  async function filesOf(e: Entry) { const ext = new Map<string, string>(); for (const a of e.audios) ext.set(a.id, await vault.audioExt(a.id)); return vaultFiles(e, (id) => ext.get(id) ?? 'm4a'); }
  const printOf = async (e: Entry) => digest(toNote(e, await filesOf(e)));

  async function send(e: Entry, path: string, old: string) {
    const files = await filesOf(e), text = toNote(e, files, old && readNote(old, path).rest);
    for (const f of files) if (!have.has(f.name)) { await vault.put(f, e); have.add(f.name); }
    const at = await vault.write(path, text);
    mem.links[e.id] = { path, at, note: digest(text), entry: digest(toNote(e, files)) }; out.sent++;
  }
  /** Lleva la nota a la app. Falso si no se pudo o no había nada que traer. */
  async function bring(p: ParsedNote, id: string, path: string, at: number, print: string, before?: Entry): Promise<boolean> {
    const known = new Map((before ? await filesOf(before) : []).map((f) => [f.name, f])), got = new Map<string, Taken | null>();
    for (const n of [...p.cover, ...p.files, ...p.audios, ...p.lines.flatMap((l) => (typeof l === 'string' ? [] : [l.name]))]) {
      if (got.has(n)) continue;
      const f = known.get(n);
      got.set(n, f && f.kind !== 'page' ? { id: f.id, kind: f.kind } : await vault.take(n, /^(?:foto|audio)-([\da-f-]{36})\./.exec(n)?.[1]));
    }
    // Mientras se leían los adjuntos la persona pudo haber seguido escribiendo.
    const now = entry(id); if (openEntries.has(id) || now?.updatedAt !== before?.updatedAt) return false;
    const base = before ?? newEntry(id, p.day ?? new Date(at).toLocaleDateString('sv')), inline: Taken[] = [];
    const text = p.lines.map((l) => { if (typeof l === 'string') return l; const t = got.get(l.name); if (!t || t.kind === 'audio') return `${l.embed ? '!' : ''}[[${l.name}]]`; inline.push(t); return `${t.kind === 'photo' ? '!' : ''}[](${t.id})`; }).join('\n');
    const all = [...p.cover, ...p.files, ...p.audios].flatMap((n) => got.get(n) ?? []).concat(inline).filter((t, i, l) => l.findIndex((x) => x.id === t.id) === i), kind = (k: Taken['kind']) => all.filter((t) => t.kind === k);
    let next: Entry = {
      ...base, day: p.day ?? base.day, title: p.title ?? '', text, icon: p.icon, mood: p.mood, place: p.place, geo: p.geo, song: p.song, favorite: p.favorite,
      tags: p.tags.map((t) => base.tags.find((o) => slug(o).toLowerCase() === t.toLowerCase()) ?? t), photos: kind('photo').map((t) => t.id),
      files: kind('file').map((t) => base.files.find((f) => f.id === t.id) ?? { id: t.id, name: (t.name ?? 'Archivo').slice(-200), type: t.type ?? '', size: t.size ?? 0 }),
      audios: kind('audio').map((t) => base.audios.find((a) => a.id === t.id) ?? { id: t.id, seconds: t.seconds ?? 0 }),
    };
    // Una nota vacía, recién creada o que se vació allá, no crea ni borra entradas.
    if (isBlank(next) || (!p.id && !text.trim() && !all.length)) { if (before) mem.links[id] = { path, at, note: print, entry: await printOf(before) }; return false; }
    if (before && (before.text !== next.text || before.title !== next.title)) next = withVersion(next, before);
    try { store.saveEntry(next); } catch { mem.failed[path] = print; out.failed.push(path); return false; }
    delete mem.failed[path]; mem.links[id] = { path, at, note: print, entry: await printOf(entry(id)!) }; out.got++;
    return true;
  }

  for (const n of notes) {
    let id = byPath.get(n.path); const link = id ? mem.links[id] : undefined;
    if (n.away) { if (id) seen.add(id); continue; }
    if (link?.off && id && !entry(id)) { seen.add(id); continue; }
    if (link && id && link.at === n.at && !link.gone && entry(id)) { seen.add(id); if ((await printOf(entry(id)!)) !== link.entry) await send(entry(id)!, n.path, await vault.read(n.path)); continue; }
    const raw = await vault.read(n.path), print = digest(raw), p = readNote(raw, n.path);
    if (mem.failed[n.path] === print) { if (id) seen.add(id); out.failed.push(n.path); continue; }
    // Una nota movida se reconoce por su identificador; una copia pasa a ser otra entrada.
    if (!id) { id = p.id && !seen.has(p.id) && !notes.some((x) => x.path === mem.links[p.id!]?.path) ? p.id : uuid(); if (mem.links[id]?.off && !entry(id)) { mem.links[id] = { ...mem.links[id]!, path: n.path }; seen.add(id); continue; } }
    seen.add(id);
    const e = entry(id), was = mem.links[id];
    if (!e) { if (was && !was.gone) { mem.links[id] = { ...was, path: n.path, off: true }; continue; } await bring(p, id, n.path, n.at, print); continue; }
    const mine = await printOf(e), theirs = digest(toNote(e, await filesOf(e), p.rest)) === print;
    const changedHere = was ? was.entry !== mine : !theirs, changedThere = was ? was.note !== print : !theirs;
    if (!changedThere && !changedHere) { mem.links[id] = { path: n.path, at: n.at, note: print, entry: mine }; continue; }
    if (!changedThere) { await send(e, n.path, raw); continue; }
    if (!changedHere) { await bring(p, id, n.path, n.at, print, e); continue; }
    if (openEntries.has(id)) continue;
    if (n.at > Date.parse(e.updatedAt)) { await bring(p, id, n.path, n.at, print, e); continue; }
    const theirText = p.lines.map((l) => (typeof l === 'string' ? l : `${l.embed ? '!' : ''}[[${l.name}]]`)).join('\n');
    if (theirText !== e.text) store.saveEntry(withVersion(e, { title: p.title ?? '', text: theirText, updatedAt: new Date(n.at).toISOString() }));
    await send(entry(id)!, n.path, raw);
  }
  for (const e of store.getState().entries) {
    // Lo privado no sale a la carpeta, que cualquiera puede abrir.
    if (seen.has(e.id) || isHidden(store.getState(), e.notebook)) continue;
    const link = mem.links[e.id];
    // Si la nota se quitó de Obsidian, solo se vuelve a crear cuando la entrada cambia aquí.
    if (link && !link.off && link.entry === (await printOf(e))) { link.gone = true; continue; }
    let path = notePath(e); for (let i = 2; taken.has(path.toLowerCase()); i++) path = notePath(e).replace(/\.md$/, ` ${i}.md`);
    taken.add(path.toLowerCase()); await send(e, path, '');
  }
  for (const [id, l] of Object.entries(mem.links)) if (!entry(id)) { if (seen.has(id)) l.off = true; else delete mem.links[id]; }
  return out;
}

export interface VaultStatus { on: boolean; name: string; busy: boolean; /** Falta que la persona vuelva a dar permiso. */ paused: boolean; at?: string; error?: string; failed: string[]; got: number; sent: number; /** Lleva también hábitos, metas y bienestar. */ record: boolean }
/** Mantiene la conexión: sincroniza al abrir, al volver a la app y poco después de cada cambio. */
export function createVaultLink(store: Store, kv: { get(k: string): string | null; set(k: string, v: string): void }, uuid: () => string) {
  const KEY = 'habitos.obsidian', off: VaultStatus = { on: false, name: '', busy: false, paused: false, failed: [], got: 0, sent: 0, record: true }, subs = new Set<() => void>();
  let mem = emptyMemory(), status = off, vault: Vault | null = null, timer: ReturnType<typeof setTimeout> | undefined, again = false, turn = 0;
  try { const s = JSON.parse(kv.get(KEY) ?? 'null') as { name: string; at?: string; record?: boolean; mem: VaultMemory } | null; if (s?.mem?.links) { mem = { ...emptyMemory(), ...s.mem }; status = { ...off, on: true, paused: true, name: s.name, at: s.at, record: s.record !== false }; } } catch { /* se vuelve a conectar */ }
  const set = (p: Partial<VaultStatus>) => { status = { ...status, ...p }; subs.forEach((f) => f()); }, keep = () => { try { kv.set(KEY, JSON.stringify(status.on ? { name: status.name, at: status.at, record: status.record, mem } : null)); } catch { /* sin espacio: la próxima vez se compara todo de nuevo */ } };
  async function run(): Promise<void> {
    clearTimeout(timer); if (!vault) return; if (status.busy) { again = true; return; }
    const mine = turn; set({ busy: true });
    try { const r = await syncVault(store, vault, mem, uuid); if (mine === turn && vault && status.record) await syncRecord(store.getState(), vault, mem, dayOf(new Date())); if (mine === turn) set({ at: new Date().toISOString(), error: undefined, ...r }); }
    catch (x) { if (mine === turn) set({ error: (x as Error).message || 'No se pudo abrir la carpeta de Obsidian.' }); }
    if (mine !== turn) return;
    set({ busy: false }); keep(); if (again) { again = false; later(); }
  }
  function later(ms = 2500) { clearTimeout(timer); if (vault) timer = setTimeout(() => void run(), ms); }
  let last = store.getState(); store.subscribe(() => { const s = store.getState(), changed = s.entries !== last.entries || (status.record && s !== last); last = s; if (changed) later(); });
  return {
    get status() { return status; }, subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }, run, later,
    /** `fresh` cuando se eligió una carpeta; sin él se retoma la anterior. */
    async connect(v: Vault, name: string, fresh: boolean) { turn++; again = false; vault = v; if (fresh) mem = emptyMemory(); set({ ...off, record: status.record, at: fresh ? undefined : status.at, on: true, name }); await run(); },
    async setRecord(record: boolean) { set({ record }); keep(); await run(); },
    pause(error?: string) { turn++; vault = null; set({ paused: true, busy: false, error }); },
    disconnect() { turn++; clearTimeout(timer); vault = null; mem = emptyMemory(); set(off); keep(); },
    pathOf: (id: string) => { const l = mem.links[id]; return l && !l.gone && !l.off ? `${VAULT_DIR}/${l.path}` : undefined; },
  };
}
export type VaultConnection = ReturnType<typeof createVaultLink>;
