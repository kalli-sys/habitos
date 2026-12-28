'use client';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Minus, Plus, LocateFixed, Maximize } from 'lucide-react';
import { paletteOf, type Geo, type MapPin } from '@habitos/core';
import type { Camera, MapSurface } from '@habitos/map';
import { useUi } from './context';
import { useLocate } from './locate';

/** Recuerda la zona mientras el mapa no está en pantalla. */
export interface View { camera?: Camera }
export interface MapHandle { goTo: (at: Geo) => void; snap: () => Promise<string | undefined> }

export function MapView({ pins = [], pick, view, onPins, onArea, onPick, ref }: { pins?: MapPin[]; pick?: Geo | null; view?: View; onPins?: (ids: string[]) => void; onArea?: (ids: string[]) => void; onPick?: (at: Geo) => void; ref?: Ref<MapHandle> }) {
  const { state, host } = useUi(), locate = useLocate(), theme = `${paletteOf(state.settings)}-${state.settings.theme}` as const, choosing = pick !== undefined, streets = host.streets !== false;
  const box = useRef<HTMLDivElement>(null), map = useRef<MapSurface | null>(null), now = useRef({ pins, pick, onPins, onArea, onPick, view, theme }), [status, setStatus] = useState<'' | 'ready' | 'failed'>(''), [plain, setPlain] = useState(!streets), [busy, setBusy] = useState(false);
  useEffect(() => { now.current = { pins, pick, onPins, onArea, onPick, view, theme }; });
  useEffect(() => {
    let on = true;
    void import('@habitos/map').then(({ MapSurface, mapCss }) => {
      if (!on || !box.current) return;
      if (!document.getElementById('map-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'map-css', textContent: mapCss }));
      const o = now.current, still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
      map.current = new MapSurface(box.current, { theme: o.theme, still, streets, pins: o.pins, pick: o.pick, camera: o.view?.camera }, {
        pins: (ids) => now.current.onPins?.(ids), pick: (at) => now.current.onPick?.(at), streets: (x) => setPlain(!x),
        area: (ids, camera) => { if (now.current.view) now.current.view.camera = camera; now.current.onArea?.(ids); },
      });
      setStatus('ready');
    }).catch(() => { if (on) setStatus('failed'); });
    return () => { on = false; map.current?.destroy(); map.current = null; };
  }, [streets]);
  useEffect(() => { map.current?.setTheme(theme); }, [theme]);
  const key = pins.map((p) => `${p.id}${p.lat},${p.lng}${p.trip}`).join();
  useEffect(() => { map.current?.setPins(now.current.pins); }, [key]);
  useEffect(() => { if (choosing) map.current?.setPick(now.current.pick ?? null); }, [choosing, pick?.lat, pick?.lng]);
  useImperativeHandle(ref, () => ({ goTo: (at) => map.current?.goTo(at), snap: async () => (await map.current?.snap())?.url }), []);
  async function here() { setBusy(true); const at = await locate(); setBusy(false); if (at) map.current?.showHere(at); }
  return (
    <figure className="map" data-choose={choosing}><div ref={box} />
      {status === 'failed' && <p className="muted">Este navegador no puede mostrar el mapa.</p>}
      {status === 'ready' && <><div className="map-tools">
        {!choosing && <button className="icon-btn" aria-label="Ver dónde estoy" title="Ver dónde estoy" disabled={busy} data-busy={busy} onClick={() => void here()}><LocateFixed size={19} strokeWidth={1.7} /></button>}
        {pins.length > 1 && <button className="icon-btn" aria-label="Ver todo en el mapa" title="Ver todo en el mapa" onClick={() => map.current?.fit()}><Maximize size={18} strokeWidth={1.7} /></button>}
        <button className="icon-btn" aria-label="Acercar" onClick={() => map.current?.zoom(1)}><Plus size={19} strokeWidth={1.7} /></button><button className="icon-btn" aria-label="Alejar" onClick={() => map.current?.zoom(-1)}><Minus size={19} strokeWidth={1.7} /></button></div>
        <figcaption>{plain ? <>Mapa general, sin calles</> : <><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a> <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a> <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a></>}</figcaption></>}
    </figure>
  );
}
