import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import data from './base.json';

// Mapa general sin internet: costas, fronteras, estados y carreteras de México. Datos de dominio público de Natural Earth.
type Raw = { scale: number[]; translate: number[]; arcs: number[][][]; objects: Record<string, [string, unknown][]>; cities: [string, number, number][] };
const raw = data as unknown as Raw;
export type BaseLayer = 'land' | 'borders' | 'states' | 'roads' | 'lakes' | 'urban';

let lines: Position[][] | undefined;
const arcs = () => (lines ??= raw.arcs.map((a) => { let x = 0, y = 0; return a.map((d) => { x += d[0]!; y += d[1]!; return [x * raw.scale[0]! + raw.translate[0]!, y * raw.scale[1]! + raw.translate[1]!]; }); }));
const join = (ids: number[]): Position[] => ids.flatMap((i, n) => { const a = i < 0 ? [...arcs()[~i]!].reverse() : arcs()[i]!; return n ? a.slice(1) : a; });
const collect = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });

export function baseLayer(name: BaseLayer): FeatureCollection {
  return collect(raw.objects[name]!.map(([type, a]) => {
    const coordinates = type === 'LineString' ? join(a as number[]) : type === 'MultiPolygon' ? (a as number[][][]).map((p) => p.map(join)) : (a as number[][]).map(join);
    return { type: 'Feature', properties: {}, geometry: { type, coordinates } as Geometry };
  }));
}
/** De la más poblada a la menos: `rank` decide cuál se ve primero. */
export const baseCities = (): FeatureCollection => collect(raw.cities.map(([name, x, y], rank) => ({ type: 'Feature', properties: { name, rank }, geometry: { type: 'Point', coordinates: [x, y] } })));
