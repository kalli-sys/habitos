'use client';
import { useRef, useState } from 'react';
import { LocateFixed, MapPin as PinIcon, X } from 'lucide-react';
import { findEntries, shownEntries, placesOf, type Entry, type Geo } from '@habitos/core';
import { useUi } from './context';
import { keepImage } from './photos';
import { Sheet } from './HabitDialogs';
import { Line } from './Journal';
import { useLocate } from './locate';
import { MapView, type MapHandle, type View } from './MapView';
import { Pages } from './Pages';
import { Fold } from './panels';

type Kind = 'all' | 'notes' | 'trips';
export interface PlacesView extends View { kind?: Kind }

/** Las entradas en el mapa y, debajo, las de la zona que se está viendo. */
export function Places({ view, onOpen }: { view: PlacesView; onOpen: (id: string) => void }) {
  const { state } = useUi();
  const [kind, setKind] = useState<Kind>(view.kind ?? 'all'), [area, setArea] = useState<string[] | null>(null), [some, setSome] = useState<string[]>([]);
  const { pins, loose, trips } = placesOf(state), both = pins.some((p) => p.trip) && pins.some((p) => !p.trip), mode = both ? kind : 'all';
  const shown = pins.filter((p) => mode === 'all' || p.trip === (mode === 'trips')), ids = new Set(some.length ? some : area ?? shown.map((p) => p.id)), here = new Set(shown.map((p) => p.id));
  const list = findEntries(shownEntries(state)).filter((e) => ids.has(e.id) && here.has(e.id));
  const choose = (k: Kind) => { view.kind = k; setKind(k); setSome([]); };
  return (
    <div className="journal wide places-map">
      {both && <div className="chips scrollx" role="group" aria-label="Qué mostrar">{([['all', 'Todo'], ['notes', 'Anotaciones'], ['trips', 'Salidas']] as const).map(([k, l]) => <button key={k} className="chip" aria-pressed={mode === k} onClick={() => choose(k)}>{k !== 'all' && <i className={`map-key ${k}`} aria-hidden />}{l}</button>)}</div>}
      <MapView pins={shown} view={view} onPins={setSome} onArea={(x) => { setArea(x); }} />
      {pins.length ? <section><div className="between"><h3>{some.length ? 'En este punto' : 'En esta zona'}</h3>{some.length ? <button className="linkish" onClick={() => setSome([])}>Ver toda la zona</button> : <span className="muted">{list.length}</span>}</div>
        {list.length ? <Pages items={list} label="lugares" filter={some.join() || mode}>{(l) => <ul className="page-list">{l.map((e) => <Line key={e.id} e={e} place onOpen={() => onOpen(e.id)} />)}</ul>}</Pages> : <p className="muted">Aquí no hay entradas. Aleja el mapa para ver más.</p>}</section>
        : <section className="map-empty"><h3>Tus lugares aparecerán aquí</h3><p className="muted">Agrega un lugar a cualquier entrada, o deja que se guarde solo al escribir.</p></section>}
      <PlaceSwitch />
      {loose.length > 0 && <Fold label="Falta ubicarlas en el mapa" count={loose.length}><Pages items={findEntries(loose)} label="entradas sin ubicar">{(l) => <ul className="page-list">{l.map((e) => <Line key={e.id} e={e} place onOpen={() => onOpen(e.id)} />)}</ul>}</Pages></Fold>}
    </div>
  );
}

/** Encenderlo pide el permiso en ese momento, no antes. */
export function PlaceSwitch() {
  const { state, store } = useUi(), locate = useLocate(), [busy, setBusy] = useState(false), on = Boolean(state.settings.placeNew);
  async function flip() {
    if (on) { store.setSettings({ placeNew: undefined }); return; }
    setBusy(true); const at = await locate(); setBusy(false); if (at) store.setSettings({ placeNew: true });
  }
  return <div className="inset"><button role="switch" aria-checked={on} className="switch" disabled={busy} onClick={() => void flip()}><span><b>Guardar dónde escribo</b><small>{busy ? 'Buscando tu ubicación…' : 'Solo al crear una entrada. No sigue tu recorrido.'}</small></span><i aria-hidden /></button></div>;
}

/** Elegir el lugar de una entrada: con la ubicación del dispositivo o tocando el mapa. */
export function PlaceSheet({ e, set, onClose }: { e: Entry; set: (p: Partial<Entry>) => void; onClose: () => void }) {
  const locate = useLocate(), map = useRef<MapHandle>(null), [busy, setBusy] = useState(false);
  async function here() { setBusy(true); const geo: Geo | null = await locate(); setBusy(false); if (geo) { set({ geo }); map.current?.goTo(geo); } }
  return (
    <Sheet title="Lugar" onClose={onClose}><div className="inset-stack">
      <label className="field">Nombre<input id="p-name" value={e.place ?? ''} maxLength={120} placeholder="Casa de la abuela" onChange={(x) => set({ place: x.target.value || undefined })} /></label>
      <MapView ref={map} pick={e.geo ?? null} onPick={(at) => set({ geo: { lat: Math.round(at.lat * 1e4) / 1e4, lng: Math.round(at.lng * 1e4) / 1e4 } })} />
      <div className="inset"><button disabled={busy} onClick={() => void here()}><LocateFixed size={20} strokeWidth={1.6} aria-hidden /><b>{busy ? 'Buscando tu ubicación…' : 'Usar mi ubicación'}</b></button>
        {e.geo && <button onClick={() => set({ geo: undefined })}><X size={20} strokeWidth={1.6} aria-hidden /><b>Quitar del mapa</b></button>}</div>
      {!e.geo && <p className="inset-note"><PinIcon size={14} strokeWidth={1.7} aria-hidden /> Toca el mapa para marcar el punto.</p>}
    </div></Sheet>
  );
}

/** Elegir la zona del mapa que se pega en una hoja. */
export function MapPicker({ at, onDone }: { at?: Geo; onDone: (v: { id: string; w: number; h: number } | null) => void }) {
  const map = useRef<MapHandle>(null), sent = useRef(false), [error, setError] = useState(''), [view] = useState(() => (at ? { camera: { ...at, zoom: 12 } } : {}));
  const end = (v: Parameters<typeof onDone>[0]) => { if (!sent.current) { sent.current = true; onDone(v); } };
  async function take() { try { const url = await map.current?.snap(); if (!url) throw new Error('El mapa todavía no está listo.'); end(await keepImage(url)); } catch (x) { setError((x as Error).message); } }
  return <Sheet title="Pegar un mapa" onClose={() => end(null)}><div className="inset-stack"><p className="muted">Acércalo hasta ver lo que quieres pegar. Después podrás dibujar encima.</p><MapView ref={map} view={view} />{error && <p className="error" role="alert">{error}</p>}<button className="btn accent" onClick={() => void take()}>Pegar en la hoja</button></div></Sheet>;
}
