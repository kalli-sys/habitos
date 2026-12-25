import { geoSchema } from './schema';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Cloud, CloudRow, MediaData, TripPhoto } from './cloud';

export const CLOUD_SCHEMA = 'habitos', CLOUD_BUCKET = 'habitos';
const geoOf = (lat?: number | null, lng?: number | null) => { const g = geoSchema.safeParse({ lat, lng }); return g.success ? g.data : undefined; };
interface TripRow { id: string; title: string | null; starts_on: string | null; ends_on: string | null; place: string | null; lat?: number | null; lng?: number | null; photos: TripPhoto[] | null; updated_at: string | null }

function fail(e: { code?: string; message?: string }, status?: number): never {
  if (status === 401 || e.code === 'PGRST301' || e.code === '42501') throw new Error('Tu sesión venció. Entra de nuevo para seguir sincronizando.');
  if (e.code === 'PGRST106') throw new Error('La nube todavía no está lista para Habitos.');
  throw new Error('No se pudo sincronizar. Revisa tu conexión; se intentará de nuevo.');
}

/** La nube sobre Supabase. Cada llamada va con la sesión de la persona; las reglas del servidor limitan qué puede ver. */
export function supabaseCloud(sb: SupabaseClient, user: string): Cloud {
  const db = sb.schema(CLOUD_SCHEMA), bucket = sb.storage.from(CLOUD_BUCKET), path = (id: string) => `${user}/${encodeURIComponent(id)}`;
  /** Con una dirección temporal funciona igual en el navegador y en el teléfono. */
  async function open(from: string, at: string): Promise<MediaData | null> {
    const { data, error } = await sb.storage.from(from).createSignedUrl(at, 60);
    if (error) { const s = Number((error as { status?: number; statusCode?: string }).status ?? (error as { statusCode?: string }).statusCode); if (s === 400 || s === 404) return null; fail(error, s); }
    const r = await fetch(data.signedUrl); if (r.status === 400 || r.status === 404) return null; if (!r.ok) fail({}, r.status);
    return { body: await r.arrayBuffer(), type: r.headers.get('content-type')?.split(';')[0] || 'application/octet-stream' };
  }
  return {
    // Sin reintentos aquí: la conexión ya vuelve a intentarlo sola y así el aviso no tarda.
    async pull(after) { const { data, error, status } = await db.from('records').select('kind,id,data,seq').gt('seq', after).order('seq').limit(300).retry(false); if (error) fail(error, status); return data as CloudRow[]; },
    async push(list) { const { data, error, status } = await db.rpc('push', { items: list }).retry(false); if (error) fail(error, status); return data as CloudRow[]; },
    async trips(since) {
      const { data, error, status } = await db.from('trips').select('id,title,starts_on,ends_on,place,lat,lng,photos,updated_at').gte('ends_on', since).order('ends_on').limit(100).retry(false);
      // La vista aparece cuando se conecta la app de familia. Un problema con ella no detiene lo demás.
      if (error) { if (status === 401) fail(error, status); return null; }
      return (data as TripRow[]).flatMap((t) => { const to = t.ends_on ?? t.starts_on; return to && t.id ? [{ id: t.id, title: t.title ?? '', from: t.starts_on ?? to, to, place: t.place ?? undefined, geo: geoOf(t.lat, t.lng), photos: (t.photos ?? []).filter((p) => p?.bucket && p.path), updatedAt: new Date(t.updated_at ?? to).toISOString() }] : []; });
    },
    tripPhoto: (p) => open(p.bucket, p.path),
    async upload(id, d) { const { error } = await bucket.upload(path(id), d.body, { contentType: d.type, upsert: true }); if (error) fail(error, Number((error as { status?: number }).status)); },
    download: (id) => open(CLOUD_BUCKET, path(id)),
    async removeFiles(ids) { const { error } = await bucket.remove(ids.map(path)); if (error) fail(error); },
  };
}
