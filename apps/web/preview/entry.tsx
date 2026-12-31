// Vista previa: la misma interfaz de la app, en un solo archivo y con datos ficticios.
import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createFriendLink, createStore, addDays, dayOf, emptyState, sampleState, type Entry, type KeyValue } from '@habitos/core';
import { demoFriends } from '../../../packages/core/src/friends-demo';
import { App } from '../src/ui/App';
import type { Host } from '../src/ui/context';
import type { Desktop } from '../src/ui/desktop';
import { putPhoto } from '../src/ui/photos';
import { sampleBoard, sampleEntry, sampleLetters, sampleMemories, samplePage, sampleRoutines, sampleSheet, scenes } from './sample-board';

const memory = new Map<string, string>();
const kv: KeyValue = {
  get(k) { try { return localStorage.getItem(k); } catch { return memory.get(k) ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { memory.set(k, v); } },
};
// La primera vista previa usó otra clave: se conserva lo que la persona haya creado, no el ejemplo antiguo.
const old = kv.get('habitos.vista');
if (old && !old.includes('00000000-0000-4000-8000-') && !kv.get('habitos.vista2')) kv.set('habitos.vista2', old);
// Se lee antes de abrir el almacén, que ya convierte las notas anteriores.
const raw = kv.get('habitos.vista2');
const store = createStore(kv, { uuid: () => crypto.randomUUID(), key: 'habitos.vista2', initial: () => ({ ...sampleState(dayOf(new Date())), boards: [sampleBoard], letters: sampleLetters(dayOf(new Date())), entries: [...sampleState(dayOf(new Date())).entries, sampleEntry(dayOf(new Date())), ...sampleMemories(dayOf(new Date()))] }) });
// Quien ya tenía el ejemplo recibe también las secciones nuevas, una sola vez y sin tocar lo demás.
if (raw && raw.includes('"00000000-0000-4000-8000-000000000001"') && !raw.includes('"boards":')) {
  const s = store.getState(), has = new Set(s.habits.map((h) => h.id));
  store.replace({ ...s, boards: [sampleBoard], routines: s.routines.length ? s.routines : sampleRoutines.filter((r) => r.items.every((i) => has.has(i.habitId))) });
}
if (raw && raw.includes('"00000000-0000-4000-8000-000000000001"') && !raw.includes('"entries":')) {
  const s = store.getState();
  store.replace({ ...s, entries: [...s.entries, sampleEntry(dayOf(new Date()))] });
}
// El tablero de ejemplo cambió de diseño: se renueva solo si la persona no lo ha tocado.
if (raw) {
  const s = store.getState();
  if (s.boards.some((b) => b.id === sampleBoard.id && b.updatedAt === sampleBoard.updatedAt && b.strokes.length)) store.replace({ ...s, boards: s.boards.map((b) => (b.id === sampleBoard.id ? sampleBoard : b)) });
}
// El mapa llegó después: los ejemplos que nadie cambió reciben su lugar.
if (raw) {
  const s = store.getState(), places = new Map([...sampleState(dayOf(new Date())).entries, sampleEntry(dayOf(new Date()))].map((e) => [e.id, e])), same = (e: Entry) => { const o = places.get(e.id); return o && !e.geo && e.title === o.title && e.text === o.text && e.updatedAt === o.updatedAt ? { ...e, place: o.place, geo: o.geo } : e; };
  if (s.entries.some((e) => same(e) !== e)) store.replace({ ...s, entries: s.entries.map(same) });
}
// Los cuadernos llegaron después: el ejemplo los recibe una sola vez.
if (raw && raw.includes('"00000000-0000-4000-8000-000000000001"') && !raw.includes('"notebooks":')) {
  const s = store.getState(), trip = sampleEntry(dayOf(new Date()));
  store.replace({ ...s, notebooks: sampleState(dayOf(new Date())).notebooks, entries: s.entries.map((e) => (e.id === trip.id && e.title === trip.title ? { ...e, notebook: trip.notebook } : e)) });
}
// La hoja libre llegó después: el ejemplo la recibe una sola vez.
if (raw && !kv.get('habitos.vista2.hoja')) {
  const s = store.getState(), trip = sampleEntry(dayOf(new Date()));
  if (s.entries.some((e) => e.id === trip.id && !e.pages.length)) store.replace({ ...s, entries: s.entries.map((e) => (e.id === trip.id && !e.pages.length ? { ...e, pages: [samplePage] } : e)) });
}
kv.set('habitos.vista2.hoja', '1');
// Los recuerdos llegaron después: el ejemplo recibe momentos de otras fechas, una sola vez y solo si sigue siendo el ejemplo.
if (!kv.get('habitos.vista2.recuerdos')) { const s = store.getState(); if (raw && s.habits.some((h) => h.id.startsWith('00000000-0000-4000')) && !s.entries.some((e) => e.id.endsWith('000000000311'))) store.replace({ ...s, entries: [...s.entries, ...sampleMemories(dayOf(new Date()))] }); kv.set('habitos.vista2.recuerdos', '1'); }
// La meta de ejemplo que se anota a mano estrena calendario con un día.
if (!kv.get('habitos.vista2.metas')) { const s = store.getState(), day = addDays(dayOf(new Date()), -40); store.replace({ ...s, goals: s.goals.map((g) => (g.id.startsWith('00000000-0000-4000') && !g.habitId && g.manual > 0 && !g.days && g.start <= day ? { ...g, days: { [day]: g.manual } } : g)) }); kv.set('habitos.vista2.metas', '1'); }
if (!kv.get('habitos.vista2.cartas')) { const s = store.getState(); if (raw && s.habits.some((h) => h.id.startsWith('00000000-0000-4000')) && !s.letters.length) store.replace({ ...s, letters: sampleLetters(dayOf(new Date())) }); kv.set('habitos.vista2.cartas', '1'); }
// Portada de ejemplo, solo si nadie le ha puesto otra.
if (!kv.get('habitos.vista2.portada')) { const n = store.getState().notebooks.find((x) => x.id === '00000000-0000-4000-8000-000000000351'); if (n && !n.cover && !n.color) store.saveNotebook({ ...n, color: '#34507A', cover: 'ejemplo-monte' }); kv.set('habitos.vista2.portada', '1'); }
// Los colores verdes se muestran como eran, en oscuro, la primera vez; después manda lo que la persona elija.
// Nombre de quien recibe la vista previa (PREVIEW_NAME al generarla): solo si no ha escrito uno, y una sola vez.
if (process.env.PREVIEW_NAME && !kv.get('habitos.vista2.nombre')) { if (!store.getState().settings.name.trim()) store.setSettings({ name: process.env.PREVIEW_NAME }); kv.set('habitos.vista2.nombre', '1'); }
if (!kv.get('habitos.vista2.verde')) { if (raw) store.setSettings({ theme: 'dark', palette: 'verde' }); kv.set('habitos.vista2.verde', '1'); }
void putPhoto(JSON.stringify(sampleSheet), 'ejemplo-hoja').catch(() => {});
for (const [id, svg] of Object.entries(scenes)) void putPhoto(`data:image/svg+xml,${encodeURIComponent(svg)}`, id).catch(() => {});
// Amigos de ejemplo, guardados solo aquí: la vista previa no manda nada a nadie.
const friends = createFriendLink(store, kv); void friends.start(demoFriends(kv), 'ejemplo');
const isSample = () => store.getState().habits.some((h) => h.id.startsWith('00000000-0000-4000'));
const href = (t: string, s?: string) => `#${s ? `${t}-${s}` : t}`;
const read = (): [string?, string?] => location.hash.slice(1).split('-') as [string?, string?];

// La página publicada solo puede entregar archivos por medio de quien la muestra.
// Instalada como app desde Claude en la computadora, puede además usar la carpeta de Obsidian.
interface Downloads { save(f: { filename: string; data: Blob }): Promise<unknown> }
const claude = (window as unknown as { claude?: { use(n: 'downloads'): Promise<Downloads | null>; use(n: 'desktop'): Promise<Desktop | null> } }).claude;
/** Icono de la app instalada, con los mismos puntos del logotipo. */
function appIcon(): string {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 256; g.scale(6.4, 6.4); g.fillStyle = '#121A16'; g.fillRect(0, 0, 40, 40);
  for (const [x, y] of [[12, 28], [20, 28], [20, 20], [28, 28], [28, 20], [28, 12]] as const) { g.fillStyle = y === 12 ? '#D9C08C' : '#F3F1EA'; g.beginPath(); g.arc(x, y, 2.7, 0, 7); g.fill(); }
  return c.toDataURL('image/png');
}
const blank = () => store.replace({ ...emptyState(), settings: store.getState().settings });

function Preview() {
  const [downloads, setDownloads] = useState<Downloads | null>(null);
  useEffect(() => { void claude?.use('downloads').then((d) => setDownloads(() => d)).catch(() => {}); }, []);
  const [desktop, setDesktop] = useState<Desktop | null>(null);
  useEffect(() => { void claude?.use('desktop').then((d) => { setDesktop(() => d); void d?.app?.dock.setIcon(appIcon()).catch(() => {}); }).catch(() => {}); }, []);
  const [route, setRoute] = useState(read);
  const [sample, setSample] = useState(isSample);
  useEffect(() => {
    const on = () => setRoute(read());
    const off = store.subscribe(() => setSample(isSample()));
    addEventListener('hashchange', on);
    return () => { off(); removeEventListener('hashchange', on); };
  }, []);
  const host = useMemo<Host>(() => ({
    getStore: () => store, href, go: (t, s) => { location.hash = href(t, s); }, files: false, desktop, blank: sample ? blank : undefined, account: null, friends, friendsNote: 'En esta vista previa los amigos son de ejemplo y nada se envía. Con personas reales funcionará al conectar las cuentas.', streets: false, locateNote: 'La vista previa no puede leer tu ubicación; la app sí podrá. Aquí toca el mapa para elegir el lugar.', save: downloads ? async (filename, data) => { try { await downloads.save({ filename, data }); } catch { throw new Error('No se guardó el archivo.'); } } : undefined,
    notice: sample && <p className="banner"><span>Datos de ejemplo</span>
      <button className="btn small" onClick={blank}>Empezar en blanco</button></p>,
  }), [sample, downloads, desktop]);
  return <App host={host} route={route} />;
}
createRoot(document.getElementById('root')!).render(<Preview />);
