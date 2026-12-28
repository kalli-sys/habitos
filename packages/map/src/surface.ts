import { LngLatBounds, Map as LibreMap, Marker, type GeoJSONSource } from 'maplibre-gl';
import type { Geo, MapPin } from '@habitos/core';
import { FONT, mapStyle, pinLooks, TILES, type MapTheme } from './style';

export interface Camera extends Geo { zoom: number }
export interface MapEvents {
  /** Se tocaron una o varias entradas que están en el mismo punto. */
  pins(ids: string[]): void;
  /** Entradas que caben en lo que se ve. */
  area(ids: string[], camera: Camera): void;
  pick(at: Geo): void;
  /** `true` si se ven calles; `false` si solo hay mapa general. */
  streets(on: boolean): void;
}
export interface MapOptions { theme: MapTheme; still: boolean; streets: boolean; pins: MapPin[]; /** Presente: toca o arrastra para elegir un punto. */ pick?: Geo | null; camera?: Camera }

const HOME: Camera = { lat: 23.8, lng: -102.3, zoom: 3.7 };
const reach = async () => { try { return (await fetch(TILES, { signal: AbortSignal.timeout(6000) })).ok; } catch { return false; } };
const data = (pins: MapPin[]) => ({ type: 'FeatureCollection' as const, features: pins.map((p) => ({ type: 'Feature' as const, properties: { id: p.id, trip: p.trip }, geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] } })) });

/** El mapa, sin depender de React: lo usan la web y, dentro de una página propia, la app móvil. */
export class MapSurface {
  private map: LibreMap; private streets = false; private marker?: Marker; private here?: Marker; private picking: boolean; private gone = false; private asked = 0;
  private readonly retry = () => { if (!this.streets) void this.connect(); };

  constructor(private readonly el: HTMLElement, private o: MapOptions, private readonly on: Partial<MapEvents>) {
    this.picking = o.pick !== undefined;
    const start = o.camera ?? (o.pick ? { ...o.pick, zoom: 11 } : HOME);
    this.map = new LibreMap({ container: el, style: mapStyle(o.theme, false), center: [start.lng, start.lat], zoom: start.zoom, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxZoom: 9, minZoom: 1, fadeDuration: o.still ? 0 : 200, renderWorldCopies: true });
    this.map.touchZoomRotate.disableRotation(); this.map.keyboard.disableRotation();
    this.map.getCanvas().setAttribute('aria-label', this.picking ? 'Mapa. Toca para elegir el lugar' : 'Mapa de tus entradas'); this.map.getCanvas().setAttribute('role', 'application');
    // Una parte del mapa que no llega no debe interrumpir lo demás.
    this.map.on('error', () => {});
    this.map.on('style.load', () => this.draw());
    this.map.on('moveend', () => this.tellArea());
    this.map.on('click', (e) => { if (this.picking) { const { lat, lng } = e.lngLat.wrap(); this.setPick({ lat, lng }); this.on.pick?.({ lat, lng }); } else void this.touch(e.point.x, e.point.y); });
    this.map.on('mousemove', (e) => { this.map.getCanvas().style.cursor = this.picking || this.near(e.point.x, e.point.y).length ? 'pointer' : ''; });
    if (!o.camera && !this.picking) this.fit(false);
    if (o.pick) this.setPick(o.pick);
    if (o.streets) { addEventListener('online', this.retry); void this.connect(); }
  }

  private async connect() {
    const n = ++this.asked, ok = await reach(); if (this.gone || n !== this.asked) return;
    if (ok) { this.streets = true; this.map.setMaxZoom(18); this.map.setStyle(mapStyle(this.o.theme, true), { diff: false }); if (!this.o.camera && !this.picking) this.fit(false); if (this.o.pick) this.map.jumpTo({ zoom: 14 }); }
    this.on.streets?.(ok);
  }
  private draw() {
    const k = pinLooks[this.o.theme], m = this.map; if (this.picking || m.getSource('pins')) return;
    m.addSource('pins', { type: 'geojson', data: data(this.o.pins), cluster: true, clusterRadius: 38, clusterMaxZoom: 17 });
    m.addLayer({ id: 'halo', type: 'circle', source: 'pins', filter: ['!', ['has', 'point_count']], paint: { 'circle-radius': 17, 'circle-color': ['case', ['get', 'trip'], k.trip, k.note], 'circle-opacity': 0.2 } });
    m.addLayer({ id: 'pin', type: 'circle', source: 'pins', filter: ['!', ['has', 'point_count']], paint: { 'circle-radius': 8.5, 'circle-color': ['case', ['get', 'trip'], k.trip, k.note], 'circle-stroke-width': 2.5, 'circle-stroke-color': k.ring } });
    m.addLayer({ id: 'group', type: 'circle', source: 'pins', filter: ['has', 'point_count'], paint: { 'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 100, 25], 'circle-color': k.group, 'circle-stroke-width': 2.5, 'circle-stroke-color': k.ring } });
    m.addLayer({ id: 'count', type: 'symbol', source: 'pins', filter: ['has', 'point_count'], layout: { 'text-field': ['to-string', ['get', 'point_count']], 'text-font': FONT, 'text-size': 14, 'text-allow-overlap': true }, paint: { 'text-color': k.count } });
    this.tellArea();
  }
  /** El dedo cubre más que el punto: se busca alrededor. */
  private near(x: number, y: number) { return this.map.getLayer('pin') ? this.map.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: ['pin', 'group'] }) : []; }
  private async touch(x: number, y: number) {
    const f = this.near(x, y)[0]; if (!f) { this.on.pins?.([]); return; }
    if (!f.properties.cluster) { this.on.pins?.([String(f.properties.id)]); return; }
    const src = this.map.getSource('pins') as GeoJSONSource, id = Number(f.properties.cluster_id), to = await src.getClusterExpansionZoom(id), max = this.map.getMaxZoom();
    const center = (f.geometry as unknown as { coordinates: [number, number] }).coordinates;
    if (to <= max && this.map.getZoom() < max - 0.1) this.map.easeTo({ center, zoom: to + 0.3, duration: this.o.still ? 0 : 450 });
    else this.on.pins?.((await src.getClusterLeaves(id, 1000, 0)).map((l) => String(l.properties?.id)));
  }
  private tellArea() {
    if (this.picking) return;
    const b = this.map.getBounds(), c = this.map.getCenter().wrap();
    this.on.area?.(this.o.pins.filter((p) => b.contains([p.lng, p.lat]) || b.contains([p.lng - 360, p.lat]) || b.contains([p.lng + 360, p.lat])).map((p) => p.id), { lat: c.lat, lng: c.lng, zoom: this.map.getZoom() });
  }
  private dot(name: string, drag = false) { const el = document.createElement('i'); el.className = `map-${name}`; return new Marker({ element: el, draggable: drag }); }

  /** Acerca el mapa a todo lo que hay. */
  fit(smooth = true) {
    if (!this.o.pins.length) return;
    const b = new LngLatBounds(); this.o.pins.forEach((p) => b.extend([p.lng, p.lat]));
    // A la derecha van los botones: ningún punto debe quedar debajo.
    const edge = Math.min(56, this.el.clientHeight / 5);
    this.map.fitBounds(b, { padding: { top: edge, bottom: edge, left: edge, right: edge + 28 }, maxZoom: this.streets ? 14 : 7, duration: smooth && !this.o.still ? 500 : 0 });
  }
  setPins(pins: MapPin[]) { this.o = { ...this.o, pins }; (this.map.getSource('pins') as GeoJSONSource | undefined)?.setData(data(pins)); this.tellArea(); }
  setTheme(theme: MapTheme) { if (theme === this.o.theme) return; this.o = { ...this.o, theme }; this.map.setStyle(mapStyle(theme, this.streets), { diff: false }); }
  setPick(at: Geo | null) {
    this.o = { ...this.o, pick: at };
    if (!at) { this.marker?.remove(); this.marker = undefined; return; }
    if (!this.marker) { this.marker = this.dot('pick', true); this.marker.on('dragend', () => { const { lat, lng } = this.marker!.getLngLat().wrap(); this.on.pick?.({ lat, lng }); }); }
    this.marker.setLngLat([at.lng, at.lat]).addTo(this.map);
  }
  /** Muestra dónde está el dispositivo ahora, sin guardarlo. */
  showHere(at: Geo) { (this.here ??= this.dot('here')).setLngLat([at.lng, at.lat]).addTo(this.map); this.goTo(at); }
  goTo(at: Geo) { this.map.easeTo({ center: [at.lng, at.lat], zoom: Math.max(this.map.getZoom(), this.streets ? 14 : 7), duration: this.o.still ? 0 : 500 }); }
  zoom(by: number) { this.map.easeTo({ zoom: this.map.getZoom() + by, duration: this.o.still ? 0 : 250 }); }
  /** Una imagen de lo que se ve, con el crédito que piden los datos de las calles. */
  async snap(): Promise<{ url: string; w: number; h: number }> {
    const c = await new Promise<HTMLCanvasElement>((ok) => {
      const take = () => { const src = this.map.getCanvas(), k = Math.min(1, 1400 / Math.max(src.width, src.height)), out = document.createElement('canvas'); out.width = Math.round(src.width * k); out.height = Math.round(src.height * k); out.getContext('2d')!.drawImage(src, 0, 0, out.width, out.height); ok(out); };
      // El lienzo del mapa solo tiene contenido en el instante en que se dibuja.
      this.map.once('render', take); this.map.triggerRepaint();
    });
    if (this.streets) { const x = c.getContext('2d')!, z = Math.max(11, c.width / 60), text = '© OpenStreetMap © OpenMapTiles'; x.font = `${z}px sans-serif`; const w = x.measureText(text).width; x.fillStyle = this.o.theme.endsWith('dark') ? 'rgba(18,22,20,.75)' : 'rgba(255,255,255,.75)'; x.fillRect(c.width - w - z, c.height - z * 1.7, w + z, z * 1.7); x.fillStyle = this.o.theme.endsWith('dark') ? '#C9CEC9' : '#3A423D'; x.fillText(text, c.width - w - z / 2, c.height - z * 0.55); }
    return { url: c.toDataURL('image/jpeg', 0.88), w: c.width, h: c.height };
  }
  destroy() { this.gone = true; removeEventListener('online', this.retry); this.map.remove(); }
}
