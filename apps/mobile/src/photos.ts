import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { pick, shoot, shrink } from './pick';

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
/** null si no hay permiso para usar la cámara. */
export async function takePhoto(): Promise<Imported[] | null> { const a = await shoot(); return a && keep(a); }

const sound = (id: string) => new File(folder(), `${id}.m4a`);
export function audioUri(id: string): string | null { try { const f = sound(id); return f.exists ? f.uri : null; } catch { return null; } }
export async function saveAudio(uri: string): Promise<string> { const id = randomUUID(); await new File(uri).copy(sound(id)); return id; }

/** Borra los archivos que nada usa. Espera un día para que «Deshacer» siempre los encuentre. */
export function cleanPhotos(used: Set<string>): void {
  const limit = Date.now() - 86_400_000;
  for (const f of folder().list()) if (f instanceof File && !used.has(f.name.replace(/\.(jpg|m4a)$/, '')) && (f.modificationTime ?? Date.now()) < limit) f.delete();
}
