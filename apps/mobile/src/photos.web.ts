import { pick, shoot, shrink } from './pick';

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
export const cleanPhotos = (_used: Set<string>): void => {};
