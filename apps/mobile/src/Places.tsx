import { useContext, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Linking, Pressable, ScrollView, Switch, Text as RNText, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FileText, Heart, LocateFixed, Maximize, Minus, Plus, X, type LucideIcon } from 'lucide-react-native';
import { paletteOf, entryName, findEntries, formatDay, placesOf, roundGeo, shownEntries, type Entry, type Geo, type MapPin } from '@habitos/core';
import type { Camera, ToMap } from '@habitos/map';
import { locate, nameOf } from './locate';
import { saveImage } from './photos';
import { mapPage } from './map-page';
import { WebPage, type FrameHandle } from './WebPage';
import { Hold, Pages } from './Pages';
import { Fold } from './panels';
import { Sheet, useCloseSheet } from './Sheet';
import { store } from './storage';
import { Chip, Field, Inset, InsetRow, Pad, s, Small, Text, Title, useUi } from './ui';

type Kind = 'all' | 'notes' | 'trips';
interface Snap { url: string; w: number; h: number }
interface MapHandle { goTo: (at: Geo) => void; snap: () => Promise<Snap | null> }

function MapView({ pins = [], pick, height, start, onPins, onArea, onPick, ref }: { /** Dónde empieza. */ start?: Camera; pins?: MapPin[]; pick?: Geo | null; height: number; onPins?: (ids: string[]) => void; onArea?: (ids: string[]) => void; onPick?: (at: Geo) => void; ref?: Ref<MapHandle> }) {
  const { c, state, still, toast } = useUi(), hold = useContext(Hold), theme = `${paletteOf(state.settings)}-${state.settings.theme}` as const, choosing = pick !== undefined;
  const frame = useRef<FrameHandle>(null), camera = useRef<Camera>(start), taken = useRef<((v: Snap | null) => void) | null>(null), [status, setStatus] = useState<'' | 'ready' | 'failed'>(''), [plain, setPlain] = useState(true), [busy, setBusy] = useState(false);
  const send = (m: ToMap) => frame.current?.send(m), ready = status === 'ready';
  useEffect(() => () => hold(false), [hold]);
  function hear(text: string) {
    let m: { map?: string; value: unknown; extra: unknown }; try { m = JSON.parse(text) as typeof m; } catch { return; }
    // «open» llega también si el sistema vuelve a cargar la página para ahorrar memoria.
    if (m.map === 'open') send({ do: 'start', options: { theme, still, streets: true, pins, pick, camera: camera.current } });
    else if (m.map === 'ready' || m.map === 'failed') setStatus(m.map);
    else if (m.map === 'streets') setPlain(!m.value);
    else if (m.map === 'hold') hold(Boolean(m.value));
    else if (m.map === 'pins') onPins?.(m.value as string[]);
    else if (m.map === 'area') { camera.current = m.extra as Camera; onArea?.(m.value as string[]); }
    else if (m.map === 'snap') { taken.current?.(m.value as Snap | null); taken.current = null; }
    else if (m.map === 'pick') onPick?.(roundGeo(m.value as Geo));
  }
  const key = pins.map((p) => `${p.id}${p.lat},${p.lng}${p.trip}`).join(), latest = useRef({ pins, pick });
  useEffect(() => { latest.current = { pins, pick }; });
  useEffect(() => { if (ready) frame.current?.send({ do: 'pins', pins: latest.current.pins }); }, [key, ready]);
  useEffect(() => { if (ready && choosing) frame.current?.send({ do: 'pick', at: latest.current.pick ?? null }); }, [choosing, ready, pick?.lat, pick?.lng]);
  useEffect(() => { if (ready) frame.current?.send({ do: 'theme', theme }); }, [theme, ready]);
  useImperativeHandle(ref, () => ({ goTo: (at) => frame.current?.send({ do: 'go', at }), snap: () => new Promise((ok) => { taken.current = ok; frame.current?.send({ do: 'snap' }); setTimeout(() => ok(null), 8000); }) }), []);
  async function here() { setBusy(true); try { send({ do: 'here', at: (await locate()).geo }); } catch (e) { toast((e as Error).message); } setBusy(false); }
  const tool = (I: LucideIcon, label: string, onPress: () => void, off = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1 }}><I size={19} strokeWidth={1.7} color={c.ink} /></Pressable>;
  const credit = (label: string, url: string) => <Small size={11.5} accessibilityRole="link" style={{ color: c.ink2 }} onPress={() => void Linking.openURL(url).catch(() => {})}>{label}</Small>;
  return (
    <View style={{ height, borderRadius: 24, overflow: 'hidden', backgroundColor: c.card, boxShadow: c.panel }}><WebPage html={mapPage} title="Mapa" ref={frame} onText={hear} />
      {status === 'failed' && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', padding: 24 }}><Text dim>Este dispositivo no puede mostrar el mapa.</Text></View>}
      {ready && <><View style={{ position: 'absolute', right: 10, top: 10, borderRadius: 22, backgroundColor: `${c.card}E6`, boxShadow: c.panel }}>
        {!choosing && tool(LocateFixed, 'Ver dónde estoy', () => void here(), busy)}{pins.length > 1 && tool(Maximize, 'Ver todo en el mapa', () => send({ do: 'fit' }))}{tool(Plus, 'Acercar', () => send({ do: 'zoom', by: 1 }))}{tool(Minus, 'Alejar', () => send({ do: 'zoom', by: -1 }))}</View>
        <View style={{ position: 'absolute', left: 0, bottom: 0, flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 4, borderTopRightRadius: 10, backgroundColor: `${c.card}C4` }}>{plain ? <Small size={11.5} style={{ color: c.ink2 }}>Mapa general, sin calles</Small> : <>{credit('© OpenStreetMap', 'https://www.openstreetmap.org/copyright')}{credit('© OpenMapTiles', 'https://openmaptiles.org/')}{credit('OpenFreeMap', 'https://openfreemap.org')}</>}</View></>}
    </View>
  );
}

function Rows({ list }: { list: Entry[] }) {
  const { c } = useUi(), router = useRouter();
  return <View>{list.map((e) => { const name = entryName(e), place = e.place && e.place !== name ? e.place : ''; return (
    <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${formatDay(e.day)}: ${name}${place && `, ${place}`}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, marginHorizontal: -10, paddingHorizontal: 10, borderRadius: 12, backgroundColor: pressed ? `${c.ink}10` : 'transparent' })}>
      <View style={{ width: 26, alignItems: 'center' }}>{e.icon ? <RNText style={{ fontSize: 20 }}>{e.icon}</RNText> : <FileText size={18} strokeWidth={1.5} color={c.ink3} />}</View><View style={{ flex: 1, gap: 2 }}><Text bold numberOfLines={1}>{name}</Text>{place !== '' && <Small numberOfLines={1}>{place}</Small>}</View>{e.favorite && <Heart size={14} color={c.fav} fill={c.fav} />}<Small>{formatDay(e.day, { day: 'numeric', month: 'short' })}</Small></Pressable>); })}</View>;
}

/** Las entradas en el mapa y, debajo, las de la zona que se está viendo. */
export function Places() {
  const { state, c } = useUi(), { height } = useWindowDimensions();
  const [kind, setKind] = useState<Kind>('all'), [area, setArea] = useState<string[] | null>(null), [some, setSome] = useState<string[]>([]);
  const { pins, loose } = placesOf(state), both = pins.some((p) => p.trip) && pins.some((p) => !p.trip), mode = both ? kind : 'all';
  const shown = pins.filter((p) => mode === 'all' || p.trip === (mode === 'trips')), here = new Set(shown.map((p) => p.id)), ids = new Set(some.length ? some : area ?? here);
  const list = findEntries(shownEntries(state)).filter((e) => ids.has(e.id) && here.has(e.id));
  return (
    <>{both && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -20, marginVertical: -10 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 10 }}>{([['all', 'Todo'], ['notes', 'Anotaciones'], ['trips', 'Salidas']] as const).map(([k, l]) => <Chip key={k} label={l} on={mode === k} onPress={() => { setKind(k); setSome([]); }}>{k !== 'all' && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: k === 'trips' ? c.lime : mode === k ? c.onPill : c.glow }} />}<Text size={15} style={mode === k && { color: c.onPill }}>{l}</Text></Chip>)}</ScrollView>}
      <MapView pins={shown} height={Math.min(560, Math.max(300, height * 0.5))} onPins={setSome} onArea={setArea} />
      {pins.length ? <View style={{ gap: 6 }}><View style={[s.row, { minHeight: 44 }]}><Title size={17.5} style={{ flex: 1 }}>{some.length ? 'En este punto' : 'En esta zona'}</Title>{some.length ? <Pressable accessibilityRole="button" onPress={() => setSome([])} style={{ minHeight: 44, justifyContent: 'center' }}><Text size={15}>Ver toda la zona</Text></Pressable> : <Small>{list.length}</Small>}</View>
        {list.length ? <Pages items={list} label="lugares" filter={some.join() || mode}>{(l) => <Rows list={l} />}</Pages> : <Text dim>Aquí no hay entradas. Aleja el mapa para ver más.</Text>}</View>
        : <View style={{ gap: 6 }}><Title size={17.5}>Tus lugares aparecerán aquí</Title><Text dim>Agrega un lugar a cualquier entrada, o deja que se guarde solo al escribir.</Text></View>}
      <PlaceSwitch />
      {loose.length > 0 && <View style={{ paddingHorizontal: 4 }}><Fold label="Falta ubicarlas en el mapa" count={loose.length}><Pages items={findEntries(loose)} label="entradas sin ubicar">{(l) => <Rows list={l} />}</Pages></Fold></View>}
    </>
  );
}

/** Encenderlo pide el permiso en ese momento, no antes. */
export function PlaceSwitch({ note }: { note?: boolean }) {
  const { state, c, toast } = useUi(), [busy, setBusy] = useState(false), on = Boolean(state.settings.placeNew);
  async function flip(next: boolean) {
    if (!next) { store.setSettings({ placeNew: undefined }); return; }
    setBusy(true); try { await locate(); store.setSettings({ placeNew: true }); } catch (e) { toast((e as Error).message); } setBusy(false);
  }
  return <Inset title={note ? 'Mapa' : undefined} note={`Solo al crear una entrada. No sigue tu recorrido.${note ? ' Las calles se descargan de OpenFreeMap, que recibe la zona que miras, no tus entradas.' : ''}`}><View style={[s.row, { minHeight: 56, paddingHorizontal: 16 }]}><Text style={{ flex: 1 }}>{busy ? 'Buscando tu ubicación…' : 'Guardar dónde escribo'}</Text><Switch accessibilityLabel="Guardar dónde escribo" value={on || busy} disabled={busy} onValueChange={(v) => void flip(v)} trackColor={{ true: c.glow, false: c.track }} thumbColor="#fff" ios_backgroundColor={c.track} /></View></Inset>;
}

/** Elegir el lugar de una entrada: con la ubicación del dispositivo o tocando el mapa. */
export function PlaceSheet({ e, set, onClose }: { e: Entry; set: (p: Partial<Entry>) => void; onClose: () => void }) {
  const { toast } = useUi(), map = useRef<MapHandle>(null), [busy, setBusy] = useState(false), latest = useRef(e), given = useRef<string>(undefined);
  useEffect(() => { latest.current = e; });
  /** El nombre que dio el teléfono cambia con el punto; el que escribió la persona no se toca. */
  const put = (geo: Geo, name?: string) => { const old = latest.current.place, own = old && old !== given.current; if (name && !own) given.current = name; set({ geo, ...(name && !own ? { place: name } : {}) }); };
  async function here() { setBusy(true); try { const at = await locate(); put(at.geo, at.name); map.current?.goTo(at.geo); } catch (x) { toast((x as Error).message); } setBusy(false); }
  async function pick(geo: Geo) { put(geo); const name = await nameOf(geo); const g = latest.current.geo; if (name && g?.lat === geo.lat && g.lng === geo.lng) put(geo, name); }
  return (
    <Sheet title="Lugar" onClose={onClose}>
      <View style={{ flexDirection: 'row' }}><Field label="Nombre" value={e.place ?? ''} maxLength={120} placeholder="Casa de la abuela" onChangeText={(t) => set({ place: t || undefined })} /></View>
      <MapView ref={map} pick={e.geo ?? null} height={300} onPick={(at) => void pick(at)} />
      <Inset note={e.geo ? undefined : 'Toca el mapa para marcar el punto.'}><InsetRow icon={LocateFixed} label={busy ? 'Buscando tu ubicación…' : 'Usar mi ubicación'} onPress={() => { if (!busy) void here(); }} />{e.geo && <InsetRow icon={X} label="Quitar del mapa" onPress={() => set({ geo: undefined })} />}</Inset>
    </Sheet>
  );
}

/** Elegir la zona del mapa que se pega en una hoja. */
export function MapPicker({ at, onDone }: { at?: Geo; onDone: (v: { id: string; w: number; h: number } | null) => void }) {
  const map = useRef<MapHandle>(null), got = useRef<{ id: string; w: number; h: number } | null>(null), [error, setError] = useState('');
  return <Sheet title="Pegar un mapa" onClose={() => onDone(got.current)}><Text dim>Acércalo hasta ver lo que quieres pegar. Después podrás dibujar encima.</Text><MapView ref={map} height={320} start={at && { ...at, zoom: 12 }} />{error !== '' && <Text accessibilityRole="alert">{error}</Text>}<TakeMap run={async () => { const v = await map.current?.snap(); if (!v) { setError('El mapa todavía no está listo.'); return false; } got.current = { id: await saveImage(v.url), w: v.w, h: v.h }; return true; }} /></Sheet>;
}
function TakeMap({ run }: { run: () => Promise<boolean> }) { const close = useCloseSheet(); return <Pad lit label="Pegar en la hoja" onPress={() => void run().then((ok) => { if (ok) close(); })} />; }
