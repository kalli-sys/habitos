import { tripEntryId } from './cloud';
import { shownEntries } from './journal';
import type { Entry, Geo } from './schema';
import type { AppState } from './store';

/** Unos diez metros: suficiente para reconocer el lugar. */
export const roundGeo = (g: Geo): Geo => ({ lat: Math.round(g.lat * 1e4) / 1e4, lng: Math.round(g.lng * 1e4) / 1e4 });
export const geoText = (g: Geo) => `${g.lat.toFixed(4)}, ${g.lng.toFixed(4)}`;
export function parseGeo(s?: string): Geo | undefined {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(s ?? ''); if (!m) return undefined;
  const g = { lat: Number(m[1]), lng: Number(m[2]) }; return Math.abs(g.lat) <= 90 && Math.abs(g.lng) <= 180 ? g : undefined;
}

const OUTING = /^(salidas?|viajes?|paseos?|excursi[oó]n(es)?)$/i;
/** Un viaje de la app de familia, o una entrada que la persona etiquetó como salida, viaje o paseo. */
export function outings(s: Pick<AppState, 'entries' | 'trips' | 'notebooks'>): Set<string> {
  const trips = new Set(s.trips.map((t) => tripEntryId(t.id)));
  return new Set(shownEntries(s).filter((e) => trips.has(e.id) || e.tags.some((t) => OUTING.test(t.trim()))).map((e) => e.id));
}
export interface MapPin extends Geo { id: string; trip: boolean }
/** Lo que se dibuja en el mapa y lo que tiene lugar escrito pero todavía no un punto. */
export function placesOf(s: Pick<AppState, 'entries' | 'trips' | 'notebooks'>): { pins: MapPin[]; loose: Entry[]; trips: Set<string> } {
  const trips = outings(s);
  return { trips, pins: shownEntries(s).flatMap((e) => (e.geo ? [{ id: e.id, ...e.geo, trip: trips.has(e.id) }] : [])), loose: shownEntries(s).filter((e) => !e.geo && e.place?.trim()) };
}
/** Dirección corta a partir de lo que devuelve el teléfono. */
export function placeName(a: { name?: string | null; street?: string | null; district?: string | null; city?: string | null; subregion?: string | null; region?: string | null } | undefined): string | undefined {
  if (!a) return undefined;
  const town = a.city ?? a.subregion ?? a.region, near = a.district ?? a.street;
  return [...new Set([near, town].filter(Boolean))].join(', ').slice(0, 120) || undefined;
}

export type LocateProblem = 'denied' | 'off' | 'slow';
export const locateText: Record<LocateProblem, string> = {
  denied: 'Habitos no tiene permiso para usar tu ubicación. Puedes darlo en los ajustes de tu dispositivo.',
  off: 'No se pudo saber dónde estás. Revisa que la ubicación esté encendida.',
  slow: 'Tu ubicación tardó demasiado. Inténtalo de nuevo o toca el mapa.',
};
export class LocateError extends Error { constructor(readonly why: LocateProblem) { super(locateText[why]); } }
