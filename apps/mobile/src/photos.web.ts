import type { Media } from '@habitos/core';
import { pick, pickDocs, shoot, shrink, shrinkFile } from './pick';

// En el navegador esta app solo se usa para pruebas: las fotos duran mientras la página siga abierta.
const memory = new Map<string, string>();
export interface Imported { id: string; w: number; h: number }
export const photoUri = (id?: string): string | null => (id && memory.get(id)) || null;
async function keep(list: Parameters<typeof shrink>[0][]): Promise<Imported[]> {
  const out: Imported[] = [];
  for (const a of list) { const r = await shrink(a), id = crypto.randomUUID(); memory.set(id, r.uri); out.push({ id, w: r.width, h: r.height }); }
  return out;
}
export const importPhotos = async (limit: number) => keep(await pick(limit));
export async function takePhoto(): Promise<Imported[] | null> { const a = await shoot(); return a && keep(a); }
export const audioUri = (id: string): string | null => memory.get(id) ?? null;
export async function saveAudio(uri: string): Promise<string> { const id = crypto.randomUUID(); memory.set(id, uri); return id; }
export interface Doc { id: string; name: string; type: string; size: number }
export async function importDocs(): Promise<{ photos: string[]; files: Doc[]; big: string[] }> {
  const out = { photos: [] as string[], files: [] as Doc[], big: [] as string[] };
  for (const a of await pickDocs()) { const id = crypto.randomUUID(), type = a.mimeType ?? ''; if (type.startsWith('image/')) { memory.set(id, (await shrinkFile(a.uri)).uri); out.photos.push(id); } else { memory.set(id, a.uri); out.files.push({ id, name: a.name, type, size: a.size ?? 0 }); } }
  return out;
}
export async function openDoc(d: Doc): Promise<boolean> { return memory.has(d.id); }
export const cleanPhotos = (_used: Set<string>, _now = false): void => {};
export const useArrivals = () => 0;
export const media: Media = {
  has: async (id) => memory.has(id),
  async read(id) { const u = memory.get(id); if (!u) return null; const r = await fetch(u); return { body: await r.arrayBuffer(), type: r.headers.get('content-type') ?? 'image/jpeg' }; },
  async write(id, _, d) { memory.set(id, URL.createObjectURL(new Blob([d.body], { type: d.type }))); },
};
