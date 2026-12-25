import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { shrink, pick } from './pick';

/** Copias privadas dentro de la app: siguen aquí aunque la foto se borre de la fototeca. */
const folder = () => { const d = new Directory(Paths.document, 'fotos'); if (!d.exists) d.create({ intermediates: true }); return d; };
const file = (id: string) => new File(folder(), `${id}.jpg`);

export interface Imported { id: string; w: number; h: number }
/** Dirección de la foto, o null si no está en este dispositivo. */
export function photoUri(id?: string): string | null {
  if (!id) return null;
  try { const f = file(id); return f.exists ? f.uri : null; } catch { return null; }
}
export async function importPhotos(limit: number): Promise<Imported[]> {
  const out: Imported[] = [];
  for (const a of await pick(limit)) { const r = await shrink(a), id = randomUUID(); await new File(r.uri).copy(file(id)); out.push({ id, w: r.width, h: r.height }); }
  return out;
}
/** Borra las fotos que ningún tablero usa. Espera un día para que «Deshacer» siempre las encuentre. */
export function cleanPhotos(used: Set<string>): void {
  const limit = Date.now() - 86_400_000;
  for (const f of folder().list()) if (f instanceof File && !used.has(f.name.replace(/\.jpg$/, '')) && (f.modificationTime ?? Date.now()) < limit) f.delete();
}
