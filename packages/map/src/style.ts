import type { ExpressionSpecification, FilterSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { baseCities, baseLayer, type BaseLayer } from './base';

export const TILES = 'https://tiles.openfreemap.org/planet';
/** Colores y modo de la app, juntos. */
export type MapTheme = `${'verde' | 'negro'}-${'dark' | 'light'}`;
const looks = {
  'verde-dark': { sea: '#0B1113', land: '#161B18', green: '#18221C', town: '#1D231F', house: '#212823', road: '#2C342F', main: '#3B453E', way: '#4A554D', edge: '#3E4841', text: '#A9AFA7', soft: '#7F867E', halo: '#121614' },
  'verde-light': { sea: '#CFDCDD', land: '#F4F3EC', green: '#E0E8D8', town: '#EBEAE1', house: '#E3E2D8', road: '#FFFFFF', main: '#FFFFFF', way: '#FBF3DC', edge: '#B9BDB1', text: '#454C46', soft: '#767D75', halo: '#F8F7F1' },
  'negro-dark': { sea: '#0B0C0F', land: '#1A1C21', green: '#1D2024', town: '#202329', house: '#262A31', road: '#31353E', main: '#40454F', way: '#4F5560', edge: '#454A55', text: '#B0B4BE', soft: '#868B97', halo: '#16181C' },
  'negro-light': { sea: '#CDD1DA', land: '#F3F4F7', green: '#E8EAEE', town: '#E8EAEF', house: '#DEE0E7', road: '#FFFFFF', main: '#FFFFFF', way: '#FFFFFF', edge: '#B4B8C2', text: '#454954', soft: '#70757F', halo: '#F7F8FA' },
} as const;
export const pinLooks = {
  'verde-dark': { note: '#8CCBAA', trip: '#D9C08C', ring: '#0A0D0C', group: '#F3F1EA', count: '#141816' },
  'verde-light': { note: '#1F6B4F', trip: '#A07A1C', ring: '#FFFFFF', group: '#151A17', count: '#F7F6F0' },
  'negro-dark': { note: '#F0F1F4', trip: '#CBF53C', ring: '#0D0E11', group: '#F4F5F7', count: '#121316' },
  'negro-light': { note: '#17181C', trip: '#CBF53C', ring: '#17181C', group: '#17181C', count: '#FFFFFF' },
} as const;
// Sin letra descargada: se usa la del sistema, igual que en la app.
export const FONT = ['Outfit Variable', 'Outfit', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'];

const zoom = (...stops: number[]): ExpressionSpecification => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as unknown as ExpressionSpecification;
const kind = (...c: string[]): FilterSpecification => ['match', ['get', 'class'], c, true, false] as unknown as FilterSpecification;
const all = (...f: unknown[]) => ['all', ...f] as unknown as FilterSpecification;

/** Calles de todo el mundo si hay internet; si no, el mapa general incluido en la app. */
export function mapStyle(theme: MapTheme, streets: boolean): StyleSpecification {
  const k = looks[theme], label = (size: ExpressionSpecification | number, color: string = k.text) => ({ layout: { 'text-font': FONT, 'text-size': size, 'text-max-width': 8 }, paint: { 'text-color': color, 'text-halo-color': k.halo, 'text-halo-width': 1.4 } });
  if (!streets) {
    const src = (n: BaseLayer) => ({ type: 'geojson' as const, data: baseLayer(n), tolerance: 0.2 }), fill = (n: BaseLayer, color: string): LayerSpecification => ({ id: n, type: 'fill', source: n, paint: { 'fill-color': color } });
    return {
      version: 8, sources: { land: src('land'), lakes: src('lakes'), urban: src('urban'), roads: src('roads'), states: src('states'), borders: src('borders'), cities: { type: 'geojson', data: baseCities() } },
      layers: [
        { id: 'sea', type: 'background', paint: { 'background-color': k.sea } }, fill('land', k.land), fill('urban', k.house), fill('lakes', k.sea),
        { id: 'roads', type: 'line', source: 'roads', minzoom: 4.5, paint: { 'line-color': k.main, 'line-width': zoom(5, 0.4, 10, 2.2) } },
        { id: 'states', type: 'line', source: 'states', minzoom: 3.5, paint: { 'line-color': k.edge, 'line-width': 0.8, 'line-dasharray': [3, 2] } },
        { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': k.edge, 'line-width': 1.1 } },
        { id: 'cities', type: 'symbol', source: 'cities', filter: ['<=', ['get', 'rank'], ['step', ['zoom'], 60, 3, 220, 5, 2000]] as unknown as FilterSpecification, layout: { ...label(zoom(3, 11, 9, 15)).layout, 'text-field': ['get', 'name'], 'symbol-sort-key': ['get', 'rank'], 'text-padding': 6 }, paint: label(1).paint },
      ],
    };
  }
  const t = { source: 'map' }, name = ['coalesce', ['get', 'name:es'], ['get', 'name']] as unknown as ExpressionSpecification;
  const road = (id: string, classes: string[], color: string, width: ExpressionSpecification, minzoom: number): LayerSpecification => ({ id, type: 'line', ...t, 'source-layer': 'transportation', minzoom, filter: kind(...classes), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width } });
  const place = (id: string, classes: string[], size: ExpressionSpecification, minzoom: number, maxzoom: number, color?: string): LayerSpecification => ({ id, type: 'symbol', ...t, 'source-layer': 'place', minzoom, maxzoom, filter: kind(...classes), layout: { ...label(size).layout, 'text-field': name, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] as unknown as ExpressionSpecification, 'text-padding': 6 }, paint: label(1, color).paint });
  return {
    version: 8, sources: { map: { type: 'vector', url: TILES } },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': k.land } },
      { id: 'green', type: 'fill', ...t, 'source-layer': 'landcover', filter: kind('wood', 'grass', 'wetland'), paint: { 'fill-color': k.green, 'fill-opacity': 0.7 } },
      { id: 'town', type: 'fill', ...t, 'source-layer': 'landuse', filter: kind('residential', 'commercial', 'industrial', 'retail'), paint: { 'fill-color': k.town } },
      { id: 'park', type: 'fill', ...t, 'source-layer': 'park', paint: { 'fill-color': k.green } },
      { id: 'water', type: 'fill', ...t, 'source-layer': 'water', paint: { 'fill-color': k.sea } },
      { id: 'river', type: 'line', ...t, 'source-layer': 'waterway', minzoom: 8, paint: { 'line-color': k.sea, 'line-width': zoom(8, 0.6, 16, 5) } },
      { id: 'house', type: 'fill', ...t, 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': k.house } },
      road('path', ['path', 'track'], k.road, zoom(14, 0.5, 18, 2), 14), road('small', ['minor', 'service'], k.road, zoom(12, 0.4, 18, 12), 12), road('middle', ['secondary', 'tertiary'], k.main, zoom(9, 0.4, 18, 17), 9),
      road('main', ['primary', 'trunk'], k.main, zoom(7, 0.6, 18, 22), 7), road('way', ['motorway'], k.way, zoom(5, 0.6, 18, 24), 5),
      { id: 'states', type: 'line', ...t, 'source-layer': 'boundary', filter: all(['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]), paint: { 'line-color': k.edge, 'line-width': 0.8, 'line-dasharray': [3, 2] } },
      { id: 'borders', type: 'line', ...t, 'source-layer': 'boundary', filter: all(['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]), paint: { 'line-color': k.edge, 'line-width': 1.2 } },
      { id: 'street', type: 'symbol', ...t, 'source-layer': 'transportation_name', minzoom: 13, layout: { ...label(zoom(13, 11, 18, 14)).layout, 'text-field': name, 'symbol-placement': 'line' }, paint: label(1, k.soft).paint },
      place('area', ['suburb', 'quarter', 'neighbourhood'], zoom(11, 11, 16, 14), 11, 16.5, k.soft), place('village', ['village', 'hamlet'], zoom(10, 11, 15, 15), 10, 16), place('townname', ['town'], zoom(8, 11, 14, 17), 7, 15), place('city', ['city'], zoom(4, 11, 11, 20), 3, 13), place('state', ['state'], zoom(4, 10, 8, 14), 4.5, 7.5, k.soft), place('country', ['country'], zoom(1, 11, 6, 17), 0, 7),
    ],
  };
}
