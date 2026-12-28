import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { shareAsync } from 'expo-sharing';
import { useSyncExternalStore } from 'react';
import { MAX_FILE, type Media, type Taken } from '@habitos/core';
import { pick, pickDocs, shoot, shrink, shrinkFile } from './pick';

/** Copias privadas dentro de la app: siguen aquí aunque la foto se borre de la fototeca. */
const folder = () => { const d = new Directory(Paths.document, 'fotos'); if (!d.exists) d.create({ intermediates: true }); return d; };
const file = (id: string) => new File(folder(), `${id}.jpg`);

export interface Imported { id: string; w: number; h: number }
/** Dirección de la foto, o null si no está en este dispositivo. */
export function photoUri(id?: string): string | null {
  if (!id) return null;
  try { const f = file(id); return f.exists ? f.uri : null; } catch { return null; }
}
async function keep(list: Parameters<typeof shrink>[0][]): Promise<Imported[]> {
  const out: Imported[] = [];
  for (const a of list) { const r = await shrink(a), id = randomUUID(); await new File(r.uri).copy(file(id)); out.push({ id, w: r.width, h: r.height }); }
  return out;
}
export const importPhotos = async (limit: number) => keep(await pick(limit));
/** Guarda la imagen de un mapa como si fuera una foto. */
export async function saveImage(url: string): Promise<string> { const id = randomUUID(); await file(id).write(url.slice(url.indexOf(',') + 1), { encoding: 'base64' }); return id; }
/** null si no hay permiso para usar la cámara. */
export async function takePhoto(): Promise<Imported[] | null> { const a = await shoot(); return a && keep(a); }

const sound = (id: string) => new File(folder(), `${id}.m4a`);
export function audioUri(id: string): string | null { try { const f = sound(id); return f.exists ? f.uri : null; } catch { return null; } }
export async function saveAudio(uri: string): Promise<string> { const id = randomUUID(); await new File(uri).copy(sound(id)); return id; }

export interface Doc { id: string; name: string; type: string; size: number }
const paper = (id: string) => new File(folder(), `${id}.doc`);
/** Las imágenes elegidas entre los archivos se tratan como fotos; `big` son los que pesan demasiado. */
export async function importDocs(): Promise<{ photos: string[]; files: Doc[]; big: string[] }> {
  const out = { photos: [] as string[], files: [] as Doc[], big: [] as string[] };
  for (const a of await pickDocs()) {
    const id = randomUUID(), type = a.mimeType ?? '', src = new File(a.uri), size = a.size ?? src.size;
    if (type.startsWith('image/')) { const r = await shrinkFile(a.uri).catch(() => null); if (r) { await new File(r.uri).copy(file(id)); out.photos.push(id); continue; } }
    if (size > MAX_FILE) { out.big.push(a.name); continue; }
    await src.copy(paper(id)); out.files.push({ id, name: a.name.slice(-200), type: type.slice(0, 120), size });
  }
  return out;
}
/** Abre el archivo con el menú del sistema, con su nombre original. Falso si no está en este dispositivo. */
export async function openDoc(d: Doc): Promise<boolean> {
  const src = paper(d.id); if (!src.exists) return false;
  const dir = new Directory(Paths.cache, 'abrir'); if (dir.exists) dir.delete(); dir.create({ intermediates: true });
  const copy = new File(dir, d.name.replace(/[/\\:]/g, '-')); await src.copy(copy);
  await shareAsync(copy.uri, { mimeType: d.type || undefined, dialogTitle: d.name });
  return true;
}

/** Borra los archivos que nada usa. Espera un día para que «Deshacer» siempre los encuentre. */
export function cleanPhotos(used: Set<string>, now = false): void {
  const limit = now ? Infinity : Date.now() - 86_400_000;
  for (const f of folder().list()) if (f instanceof File && !used.has(f.name.replace(/\.[^.]*$/, '')) && (f.modificationTime ?? Date.now()) < limit) f.delete();
}

// Obsidian -------------------------------------------------------------------------
const place = { photo: file, audio: sound, file: paper, page: (id: string) => new File(folder(), `${id}.png`) };
/** El archivo de una entrada, para copiarlo a la carpeta de Obsidian. */
export async function readMedia(kind: keyof typeof place, id: string): Promise<Uint8Array | null> { const f = place[kind](id); return f.exists ? f.bytes() : null; }
/** Trae un adjunto de Obsidian. null si pesa demasiado. */
export async function takeMedia(name: string, size: number, read: () => Promise<Uint8Array>, id?: string): Promise<Taken | null> {
  const ext = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '', photo = /^(jpe?g|png|webp|heic|heif|gif|bmp|avif)$/.test(ext), audio = /^(m4a|mp3|wav|aac|ogg|webm|flac)$/.test(ext);
  if (id && photo && file(id).exists) return { id, kind: 'photo' };
  if (id && audio && sound(id).exists) return { id, kind: 'audio', seconds: 0 };
  if (size > MAX_FILE) return null;
  const own = id ?? randomUUID(), temp = new File(Paths.cache, `traer-${own}.${ext.replace(/[^a-z0-9]/g, '') || 'bin'}`); await temp.write(await read());
  try {
    if (photo) { const r = await shrinkFile(temp.uri).catch(() => null); if (r) { await new File(r.uri).copy(file(own)); return { id: own, kind: 'photo' }; } }
    if (audio) { await temp.copy(sound(own)); return { id: own, kind: 'audio', seconds: 0 }; }
    await temp.copy(paper(own)); return { id: own, kind: 'file', name: name.replace(/ \([\da-f]{8}\)(?=\.[^.]+$|$)/, ''), type: temp.type ?? '', size };
  } finally { if (temp.exists) temp.delete(); }
}

// Escritura a mano -------------------------------------------------------------------
const paperInk = (id: string) => new File(folder(), `${id}.hoja`), pictureOf = (id: string) => new File(folder(), `${id}.png`);
/** La hoja como texto, o undefined si no está en este dispositivo. */
export async function readInk(id: string): Promise<string | undefined> { try { const f = paperInk(id); return f.exists ? await f.text() : undefined; } catch { return undefined; } }
/** La foto como dirección `data:`, para mostrarla dentro de la página de escribir. */
export async function photoData(id: string): Promise<string | undefined> { const f = file(id); return f.exists ? `data:image/jpeg;base64,${await f.base64()}` : undefined; }
export async function saveInk(id: string, json: string): Promise<void> { await paperInk(id).write(json); }
/** La imagen de la hoja, para la nota de Obsidian. */
export async function savePicture(id: string, data: string): Promise<void> { await pictureOf(id).write(data, { encoding: 'base64' }); }
export async function sharePage(kind: 'png' | 'pdf', data: string): Promise<void> {
  const f = new File(Paths.cache, `diario.${kind}`); await f.write(data, { encoding: 'base64' });
  await shareAsync(f.uri, { mimeType: kind === 'pdf' ? 'application/pdf' : 'image/png', dialogTitle: 'Hoja del diario' });
}

// Nube -----------------------------------------------------------------------------
const arrived = new Set<() => void>(); let arrivals = 0;
/** Vuelve a dibujar cuando llega un archivo desde la nube. */
export const useArrivals = () => useSyncExternalStore((f) => { arrived.add(f); return () => { arrived.delete(f); }; }, () => arrivals);
const spot = { ...place, ink: paperInk }, types = { photo: 'image/jpeg', audio: 'audio/mp4', file: 'application/octet-stream', ink: 'application/json' };
export const media: Media = {
  has: async (id, kind) => spot[kind](id).exists,
  async read(id, kind) { const f = spot[kind](id); if (!f.exists) return null; const u = await f.bytes(); return { body: u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength), type: types[kind] }; },
  async write(id, kind, d) { await spot[kind](id).write(new Uint8Array(d.body)); arrivals++; arrived.forEach((f) => f()); },
};
