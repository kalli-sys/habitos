'use client';
import { createVaultLink, dayOf, emptyMemory, inRecord, inVault, MAX_FILE, readNote, readSheet, RECORD_START, syncRecord, syncVault, VAULT_DIR, VAULT_FILES, type Entry, type Store, type Taken, type Vault, type VaultConnection, type VaultFile } from '@habitos/core';
import { importAudio } from './audio';
import { loadPhotos, sheetCanvas } from './ink-surface';
import { getPhoto, importPhoto, loadImage, putPhoto } from './photos';
import { unzip, zip } from './zip';

const TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', heic: 'image/heic', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', webm: 'audio/webm', flac: 'audio/flac', pdf: 'application/pdf', mp4: 'video/mp4', mov: 'video/quicktime', txt: 'text/plain' };
const typeOf = (name: string) => TYPES[name.split('.').pop()!.toLowerCase()] ?? '';
export const skip = (name: string) => name.startsWith('.') || name === '__MACOSX';
const toUrl = (b: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error('No se pudo leer un archivo.')); r.readAsDataURL(b); });
function bytesOf(url: string): Uint8Array<ArrayBuffer> {
  const i = url.indexOf(','), body = url.slice(i + 1);
  return /;base64$/.test(url.slice(0, i)) ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(body));
}
const canvasBytes = async (c: HTMLCanvasElement, type: string) => bytesOf(c.toDataURL(type, 0.88));
/** El adjunto tal como se guarda en la carpeta. null si no está en este dispositivo. */
export async function attachment(f: VaultFile, e: Entry): Promise<Uint8Array<ArrayBuffer> | null> {
  const url = await getPhoto(f.id); if (!url) return null;
  if (f.kind === 'page') { const s = readSheet(url), p = e.pages.find((x) => x.ink === f.id); if (s) await loadPhotos(s, getPhoto); return s && p ? canvasBytes(sheetCanvas(s, p, 1600), 'image/png') : null; }
  if (f.kind !== 'photo' || url.startsWith('data:image/jpeg')) return bytesOf(url);
  const img = await loadImage(url), c = document.createElement('canvas'); c.width = img.naturalWidth || 1200; c.height = img.naturalHeight || 900; c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return canvasBytes(c, 'image/jpeg');
}
export async function keep(b: Blob, name: string, id?: string): Promise<Taken | null> {
  const type = b.type || typeOf(name), file = b.type ? b : new Blob([b], { type });
  if (b.size > MAX_FILE) return null;
  const own = id && (await getPhoto(id));
  if (type.startsWith('image/')) { if (own) return { id: id!, kind: 'photo' }; const p = id ? { id: await putPhoto(await toUrl(file), id) } : await importPhoto(file).catch(() => null); if (p) return { id: p.id, kind: 'photo' }; }
  if (type.startsWith('audio/')) { const c = await importAudio(file, undefined, id); return { ...c, kind: 'audio' }; }
  return { id: await putPhoto(await toUrl(file), undefined, false), kind: 'file', name: name.replace(/ \([\da-f]{8}\)(?=\.[^.]+$|$)/, ''), type, size: b.size };
}
export const audioExt = async (id: string) => { const t = /^data:audio\/([\w-]+)/.exec((await getPhoto(id)) ?? '')?.[1]; return ({ webm: 'webm', ogg: 'ogg', mpeg: 'mp3', wav: 'wav', 'x-wav': 'wav', flac: 'flac' } as Record<string, string>)[t ?? ''] ?? 'm4a'; };

// Carpeta del dispositivo -----------------------------------------------------------
type Dir = FileSystemDirectoryHandle & { queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>; requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState> };
type Picker = (o: { id: string; mode: 'readwrite' }) => Promise<Dir>;
/** Solo Chrome, Edge y parecidos dejan que una página trabaje con una carpeta. */
export const canConnect = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;
const missing = (x: unknown) => (x as Error).name === 'NotFoundError' || (x as Error).name === 'TypeMismatchError';

export function folderVault(root: Dir): Vault {
  let index: Map<string, FileSystemFileHandle> | null = null;
  const home = () => (root.name === VAULT_DIR ? Promise.resolve(root as FileSystemDirectoryHandle) : root.getDirectoryHandle(VAULT_DIR, { create: true }));
  async function* walk(d: FileSystemDirectoryHandle, at = '', deep = 0): AsyncGenerator<[string, FileSystemFileHandle]> {
    for await (const h of (d as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) {
      if (skip(h.name)) continue;
      if (h.kind === 'file') yield [at + h.name, h as FileSystemFileHandle]; else if (deep < 12) yield* walk(h as FileSystemDirectoryHandle, `${at}${h.name}/`, deep + 1);
    }
  }
  async function find(path: string, create = false) { const parts = path.split('/'), name = parts.pop()!; let d = await home(); for (const p of parts) d = await d.getDirectoryHandle(p, { create }); return d.getFileHandle(name, { create }); }
  async function save(h: FileSystemFileHandle, data: string | Uint8Array<ArrayBuffer>) { const w = await h.createWritable(); try { await w.write(data); } catch (x) { await w.abort().catch(() => {}); throw x; } await w.close(); return (await h.getFile()).lastModified; }
  return {
    async notes() { index = null; const out = []; for await (const [path, h] of walk(await home())) if (inVault(path)) out.push({ path, at: inRecord(path) ? 0 : (await h.getFile()).lastModified }); return out; },
    read: async (p) => (await (await find(p)).getFile()).text(),
    write: async (p, text) => save(await find(p, true), text),
    async files() { const out = new Set<string>(); try { for await (const [p] of walk(await (await home()).getDirectoryHandle(VAULT_FILES))) out.add(p); } catch (x) { if (!missing(x)) throw x; } return out; },
    audioExt,
    async put(f, e) { const data = await attachment(f, e); if (data) await save(await find(`${VAULT_FILES}/${f.name}`, true), data); },
    async take(name, id) {
      let h: FileSystemFileHandle | undefined; try { h = await find(`${VAULT_FILES}/${name}`); } catch (x) { if (!missing(x)) throw x; }
      // Obsidian guarda lo que se pega en su propia carpeta de adjuntos: se busca por nombre, sin leer lo demás.
      if (!h) { if (!index) { index = new Map(); for await (const [p, f] of walk(root)) { const n = p.split('/').pop()!; if (!index.has(n)) index.set(n, f); } } h = index.get(name); }
      return h ? keep(await h.getFile(), name, id) : null;
    },
  };
}
/** La carpeta elegida se recuerda en el navegador; el permiso lo sigue controlando la persona. */
const box = <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, bad) => {
  const r = indexedDB.open('habitos.obsidian', 1); r.onupgradeneeded = () => r.result.createObjectStore('carpeta'); r.onerror = () => bad(r.error);
  r.onsuccess = () => { const t = r.result.transaction('carpeta', mode), q = f(t.objectStore('carpeta')); t.oncomplete = () => { r.result.close(); ok(q.result); }; t.onerror = t.onabort = () => { r.result.close(); bad(t.error); }; };
});
const DENIED = 'Falta permiso para usar la carpeta.';

let shared: { store: Store; link: VaultConnection } | undefined;
export function vaultLink(store: Store): VaultConnection {
  if (shared?.store !== store) shared = { store, link: createVaultLink(store, { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => localStorage.setItem(k, v) }, () => crypto.randomUUID()) };
  return shared.link;
}
export async function connect(link: VaultConnection) {
  const dir = await (window as unknown as { showDirectoryPicker: Picker }).showDirectoryPicker({ id: 'obsidian', mode: 'readwrite' });
  await box('readwrite', (s) => s.put(dir, 'obsidian')).catch(() => {}); await link.connect(folderVault(dir), dir.name, true);
}
/** Retoma la carpeta anterior. Con `ask` puede pedir permiso, así que solo se usa al tocar un botón. */
export async function resume(link: VaultConnection, ask = false) {
  if (!link.status.on || !canConnect()) return;
  const dir = await box<Dir | undefined>('readonly', (s) => s.get('obsidian')).catch(() => undefined);
  if (!dir) { if (ask) await connect(link); return; }
  let ok = (await dir.queryPermission?.({ mode: 'readwrite' })) ?? 'granted'; if (ok === 'prompt' && ask) ok = (await dir.requestPermission?.({ mode: 'readwrite' })) ?? 'denied';
  if (ok === 'granted') { if (link.status.paused) await link.connect(folderVault(dir), dir.name, false); else await link.run(); } else link.pause(ask ? DENIED : undefined);
}
export async function forget(link: VaultConnection) { link.disconnect(); await box('readwrite', (s) => s.delete('obsidian')).catch(() => {}); }

// Sin carpeta: llevar y traer --------------------------------------------------------
const none = { read: async () => '', files: async () => new Set<string>(), audioExt, take: async () => null };
/** El diario y el registro como carpeta de Obsidian en un ZIP. */
export async function exportNotes(store: Store, record: boolean): Promise<{ blob: Blob; count: number }> {
  const files = new Map<string, Uint8Array<ArrayBuffer>>(), quiet = { ...store, saveEntry() {} }, mem = emptyMemory();
  const vault: Vault = { ...none, notes: async () => [], write: async (p, t) => { files.set(`${VAULT_DIR}/${p}`, new TextEncoder().encode(t)); return 0; }, async put(f, e) { const d = await attachment(f, e); if (d) files.set(`${VAULT_DIR}/${VAULT_FILES}/${f.name}`, d); } };
  const r = await syncVault(quiet, vault, mem, () => crypto.randomUUID()), more = record ? await syncRecord(store.getState(), vault, mem, dayOf(new Date())) : 0;
  return { blob: zip(files), count: r.sent + more };
}
/** Trae notas sueltas, sus imágenes o un ZIP con ellas. Lo elegido gana y lo anterior queda como versión. */
export async function importNotes(store: Store, list: File[]): Promise<{ got: number; failed: string[] }> {
  const all = new Map<string, Blob>();
  for (const f of list) { if (/\.zip$/i.test(f.name)) for (const [p, b] of await unzip(f)) { if (!p.split('/').some(skip)) all.set(p, b); } else all.set(f.name, f); }
  const notes = [...all.keys()].filter((p) => /\.md$/i.test(p)); if (!notes.length) throw new Error('No hay notas de Obsidian (.md) en lo que elegiste.');
  const text = new Map<string, string>(), times = new Map(list.map((f) => [f.name, f.lastModified])), byName = new Map([...all].map(([p, b]) => [p.split('/').pop()!, b]));
  const bare = (t: string) => t.replace(/!?\[\[[^\]]*\]\]|!?\[\]\([\w-]+\)/g, '').trim(), old = store.getState().entries.map((e) => ({ day: e.day, title: e.title, text: bare(e.text), media: e.photos.length + e.files.length + e.audios.length }));
  for (const p of notes) {
    const t = await all.get(p)!.text(); if (t.includes(RECORD_START)) continue; // El registro sale de la app: no es una entrada.
    const n = readNote(t, p), body = bare(n.lines.map((l) => (typeof l === 'string' ? l : '')).join('\n')), refs = [...n.cover, ...n.files, ...n.audios, ...n.lines.flatMap((l) => (typeof l === 'string' ? [] : [l.name]))].filter((x) => byName.has(x)).length;
    // Una nota sin identificador que ya se trajo antes no se repite, salvo que ahora venga con sus imágenes.
    if (!n.id && old.some((e) => e.title === n.title && e.text === body && (!n.day || e.day === n.day) && e.media >= refs)) continue;
    text.set(p, t);
  }
  const r = await syncVault(store, { ...none, notes: async () => [...text.keys()].map((path) => ({ path, at: readNote(text.get(path)!, path).id ? Date.now() + 1000 : times.get(path) ?? Date.now() })), read: async (p) => text.get(p) ?? '', write: async () => 0, put: async () => {}, take: async (name, id) => { const b = byName.get(name); return b ? keep(b, name, id) : null; } }, emptyMemory(), () => crypto.randomUUID());
  return { got: r.got, failed: r.failed };
}
