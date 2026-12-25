import * as Location from 'expo-location';
import { LocateError, placeName, roundGeo, type Geo } from '@habitos/core';

export interface Located { geo: Geo; /** Nombre del lugar según el teléfono. */ name?: string }
/** Pide la posición una sola vez, con permiso solo mientras se usa la app. Nunca se queda siguiendo. */
export async function locate(): Promise<Located> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new LocateError('denied');
  let limit: ReturnType<typeof setTimeout> | undefined;
  try {
    const slow = new Promise<never>((_, fail) => { limit = setTimeout(() => fail(new LocateError('slow')), 15_000); });
    const p = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), slow]);
    const geo = roundGeo({ lat: p.coords.latitude, lng: p.coords.longitude });
    return { geo, name: await nameOf(geo) };
  } catch (e) { throw e instanceof LocateError ? e : new LocateError('off'); } finally { clearTimeout(limit); }
}
/** Sin nombre también sirve: el punto ya queda en el mapa. */
export async function nameOf(g: Geo): Promise<string | undefined> {
  try { return placeName((await Location.reverseGeocodeAsync({ latitude: g.lat, longitude: g.lng }))[0]); } catch { return undefined; }
}
