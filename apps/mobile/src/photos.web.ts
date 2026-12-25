import { pick, shrink } from './pick';

// En el navegador esta app solo se usa para pruebas: las fotos duran mientras la página siga abierta.
const memory = new Map<string, string>();
export interface Imported { id: string; w: number; h: number }
export const photoUri = (id?: string): string | null => (id && memory.get(id)) || null;
export async function importPhotos(limit: number): Promise<Imported[]> {
  const out: Imported[] = [];
  for (const a of await pick(limit)) { const r = await shrink(a), id = crypto.randomUUID(); memory.set(id, r.uri); out.push({ id, w: r.width, h: r.height }); }
  return out;
}
export const cleanPhotos = (_used: Set<string>): void => {};
