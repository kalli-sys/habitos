'use client';
import { useEffect, useState } from 'react';

/** Las fotos y los audios viven en IndexedDB, fuera del estado: así no llenan el espacio de los registros. */
interface Saved { url: string; at: number }
const memory = new Map<string, Saved>();
let db: Promise<IDBDatabase | null> | undefined;
/** Verdadero cuando el navegador no deja guardar: las fotos durarían solo mientras la página siga abierta. */
export let volatile = false;

const open = () => (db ??= new Promise((done) => {
  try {
    const r = indexedDB.open('habitos.fotos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('fotos');
    r.onsuccess = () => done(r.result);
    r.onerror = r.onblocked = () => { volatile = true; done(null); };
  } catch { volatile = true; done(null); }
}));
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const d = await open();
  if (!d) return undefined;
  return new Promise((ok, bad) => {
    const t = d.transaction('fotos', mode), r = f(t.objectStore('fotos'));
    t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => bad(t.error);
  });
}
/** Avisa cuando llega un archivo, por ejemplo desde la nube. */
const arrived = new Set<(id: string) => void>();
export async function putPhoto(url: string, id: string = crypto.randomUUID(), cache = true): Promise<string> {
  const v = { url, at: Date.now() };
  if (cache || !(await open())) memory.set(id, v);
  try { await run('readwrite', (s) => s.put(v, id)); arrived.forEach((f) => f(id)); } catch { memory.delete(id); throw new Error('No hay espacio para guardar el archivo en este dispositivo.'); }
  return id;
}
export async function getPhoto(id: string): Promise<string | undefined> {
  const m = memory.get(id);
  if (m) return m.url;
  const v = await run<Saved>('readonly', (s) => s.get(id)).catch(() => undefined);
  // Los documentos pueden pesar mucho: solo se conservan en memoria las fotos, los audios y las hojas.
  if (v && !/^data:(application|video|text)\//.test(v.url)) memory.set(id, v);
  return v?.url;
}
export const hasPhoto = async (id: string): Promise<boolean> => memory.has(id) || Boolean(await run<number>('readonly', (s) => s.count(id)).catch(() => 0));
/** Borra los archivos que nada usa. Espera un día para que «Deshacer» siempre las encuentre. */
export async function cleanPhotos(used: Set<string>, now = false): Promise<void> {
  const d = await open();
  if (!d) return;
  if (now) memory.clear();
  const limit = now ? Infinity : Date.now() - 86_400_000, s = d.transaction('fotos', 'readwrite').objectStore('fotos'), r = s.openCursor();
  r.onsuccess = () => { const c = r.result; if (!c) return; if (!used.has(String(c.key)) && (c.value as Saved).at < limit) c.delete(); c.continue(); };
}
/** null mientras carga; cadena vacía si la foto no está en este dispositivo. */
export function usePhoto(id?: string): string | null {
  const [got, setGot] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    let on = true; const load = () => void getPhoto(id).then((url) => { if (on) setGot({ id, url: url ?? '' }); }), late = (x: string) => { if (x === id) load(); };
    load(); arrived.add(late); return () => { on = false; arrived.delete(late); };
  }, [id]);
  return id ? memory.get(id)?.url ?? (got?.id === id ? got.url : null) : null;
}
export const loadImage = (url: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('No se pudo abrir esa imagen. Prueba con una JPG o PNG.')); i.src = url; });

/** Copia reducida de la foto. Al redibujarla se pierden la ubicación y demás datos ocultos del archivo original. */
/** Guarda un mapa como si fuera una foto. */
export async function keepImage(url: string): Promise<{ id: string; w: number; h: number }> { const i = await loadImage(url); return { id: await putPhoto(url), w: i.naturalWidth, h: i.naturalHeight }; }
export async function importPhoto(file: Blob): Promise<{ id: string; w: number; h: number }> {
  const src = URL.createObjectURL(file);
  try {
    const img = await loadImage(src), k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return { id: await putPhoto(c.toDataURL('image/jpeg', 0.84)), w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(src); }
}
