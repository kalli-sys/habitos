import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState as Lifecycle, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text as RNText, TextInput, View, type TextStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDown, ArrowUp, Bold, CalendarDays, Camera, ChevronLeft, Copy, Ellipsis, ExternalLink, FileText, Heading1, Heading2, Heart, ImagePlus, Italic, List, ListOrdered, Map as MapIcon, MapPin, Mic, Minus, Music, NotebookText, Paperclip, Plus, Quote, Signature, Smile, SmilePlus, Sparkles, Tag, Trash2, Type, X, type LucideIcon } from 'lucide-react-native';
import { applyFormat, blockNames, blocksOf, dayLabel, fileInfo, firstPage, formatDay, isBlank, isHidden, lineAs, lineOf, openEntries, PAGE_ICONS, parseTags, placedIn, plainText, recount, sourceAt, tagsOf, TEMPLATES, withVersion, type BlockType, type Entry, type Notebook } from '@habitos/core';
import { book, Calendar, Clip, cover as fill, More, Mosaic, Photo, Recorder, Serif, Viewer } from './Journal';
import { capital, MOODS } from './panels';
import { link, openNote } from './obsidian';
import { importDocs, importPhotos, openDoc, takePhoto } from './photos';
import { IconButton } from './Routines';
import { Sheet, SheetRow, useCloseSheet } from './Sheet';
import { store } from './storage';
import { Chip, Inset, Small, s, success, Text, typeface, useUi } from './ui';
import { InkScreen, Leaf } from './Ink';
import { NotebookSheet } from './Notebooks';
import { Pages } from './Pages';
import { usePrivate } from './Pin';
import { locate, type Located } from './locate';
import { PlaceSheet } from './Places';

const kinds: [BlockType, LucideIcon, string][] = [['text', Type, 'Un párrafo'], ['title', Heading1, 'Para empezar una parte'], ['sub', Heading2, 'Más pequeño'], ['item', List, 'Con puntos'], ['num', ListOrdered, 'Se cuenta sola'], ['quote', Quote, 'Una frase para recordar'], ['note', Sparkles, 'Un recuadro que resalta'], ['rule', Minus, 'Una línea entre partes']];
const oneRow = Platform.OS === 'web' ? { rows: 1 } : {};
const media = (t: BlockType) => t === 'photo' || t === 'file' || t === 'rule';
const search = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Renglón que se está escribiendo; `at` es dónde queda el cursor y `key` cambia cuando debe volver a tomar el teclado. */
interface Spot { i: number; at: number; key: number }

/** Una entrada del diario: se lee y se escribe en el mismo lugar, por bloques. */
export function EntryPage({ start, isNew = false, ink: inkFirst = false }: { start: Entry; isNew?: boolean; /** Verdadero si empieza escribiendo a mano. */ ink?: boolean }) {
  const { state, today, c, toast, area } = useUi();
  const router = useRouter(), inset = useSafeAreaInsets(), back = () => (router.canGoBack() ? router.back() : router.replace('/diario'));
  const [e, setE] = useState(start), [spot, setSpot] = useState<Spot | null>(null), [titled, setTitled] = useState(false), [status, setStatus] = useState(''), [error, setError] = useState('');
  const [sheet, setSheet] = useState<'' | 'icon' | 'insert' | 'media' | 'cover' | 'more' | 'versions' | 'sure' | 'place' | 'book'>(''), [menu, setMenu] = useState<number | null>(null), [recording, setRecording] = useState(false), [busy, setBusy] = useState(false), [shot, setShot] = useState<number | null>(null), [ink, setInk] = useState<number | null>(inkFirst ? 0 : null);
  const now = useRef(start), base = useRef(start), timer = useRef<ReturnType<typeof setTimeout>>(undefined), kept = useRef(isNew), sel = useRef({ start: 0, end: 0 }), keys = useRef(0), gone = useRef(false);

  // Al cerrarse lo privado, la entrada se guarda y se cierra.
  const open = usePrivate(), was = useRef(open), shut = !open && isHidden(state, e.notebook), leave = useRef(() => {});
  useEffect(() => { leave.current = () => { flush(); back(); }; });
  useEffect(() => { const closed = was.current && !open; was.current = open; if (closed && shut) leave.current(); }, [open, shut]);

  function flush(): boolean {
    if (timer.current === undefined) return !error;
    clearTimeout(timer.current); timer.current = undefined;
    try { store.saveEntry(now.current); setError(''); setStatus(isBlank(now.current) ? '' : 'Guardado'); return true; } catch (x) { setError((x as Error).message); setStatus(''); return false; }
  }
  const sought = useRef(!isNew || !state.settings.placeNew || start.day !== today || Boolean(start.geo)), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  /** Una sola vez, al empezar a escribir. Si la página ya se cerró, el lugar se agrega a lo guardado. */
  async function addPlace() {
    sought.current = true;
    let at: Located; try { at = await locate(); } catch { return; }
    if (alive.current) { if (!now.current.geo) set({ geo: at.geo, place: now.current.place || at.name }); return; }
    const saved = store.getState().entries.find((x) => x.id === start.id); if (saved && !saved.geo) store.saveEntry({ ...saved, geo: at.geo, place: saved.place || at.name });
  }
  /** Cada cambio se guarda solo un momento después. */
  function set(p: Partial<Entry>) {
    let next = { ...now.current, ...p };
    // La primera vez que cambia el texto de una entrada existente se conserva cómo estaba.
    if (!kept.current && ('text' in p || 'title' in p)) { kept.current = true; next = withVersion(next, base.current); }
    if ('geo' in p) sought.current = true;
    now.current = next; setE(next); setStatus('Guardando');
    if (!sought.current && !isBlank(next)) void addPlace();
    clearTimeout(timer.current); timer.current = setTimeout(flush, 500);
  }
  const last = useRef(flush);
  useEffect(() => { last.current = flush; });
  // También guarda al salir de la pantalla o dejar la app.
  useEffect(() => { const l = Lifecycle.addEventListener('change', (x) => { if (x !== 'active') last.current(); }); return () => { l.remove(); if (!gone.current) last.current(); }; }, []);

  // Mientras la página está abierta, Obsidian no cambia lo que se está escribiendo.
  useEffect(() => { openEntries.add(start.id); return () => { openEntries.delete(start.id); link.later(500); }; }, [start.id]);

  const lines = () => now.current.text.split('\n');
  const focus = (i: number, at: number) => { sel.current = { start: at, end: at }; setSpot({ i, at, key: ++keys.current }); };
  /** Quitar del texto una foto o un archivo lo quita de la entrada. */
  function write(next: string[]) {
    const o = now.current, text = recount(next), was = placedIn(o.text), is = placedIn(text), lost = (id: string) => was.has(id) && !is.has(id);
    set({ text, photos: o.photos.filter((p) => !lost(p)), files: o.files.filter((f) => !lost(f.id)) });
  }
  function type(i: number, raw: string) {
    const all = lines(), { type: t, body } = lineOf(all[i]!);
    if (!raw.includes('\n')) {
      all[i] = lineAs(t, raw);
      // «- », «# », «> » y los demás atajos cambian el tipo del renglón mientras se escribe.
      const is = lineOf(all[i]!);
      if (is.type === 'rule') { all.splice(i + 1, 0, ''); write(all); focus(i + 1, 0); } else { write(all); if (is.type !== t) focus(i, is.body.length); }
      return;
    }
    if (raw === '\n' && t !== 'text' && !body) { all[i] = ''; write(all); focus(i, 0); return; }
    const tail = body.length - Math.max(sel.current.end, 0), parts = raw.split('\n'), end = parts.length - 1, keep = t === 'item' || t === 'num' ? t : 'text';
    all.splice(i, 1, ...parts.map((p, n) => (n ? (lineOf(p).type === 'text' ? lineAs(keep, p) : p) : lineAs(t, p))));
    write(all); focus(i + end, Math.max(0, parts[end]!.length - Math.max(0, tail)));
  }
  /** Borrar al inicio de un renglón quita su formato o lo une al anterior. Devuelve si hizo algo. */
  function erase(i: number): boolean {
    const all = lines(), { type: t, body } = lineOf(all[i]!);
    if (sel.current.start || sel.current.end) return false;
    if (t !== 'text') { all[i] = body; write(all); focus(i, 0); return true; }
    if (!i) return false;
    const up = lineOf(all[i - 1]!);
    if (up.type === 'rule') { all.splice(i - 1, 1); write(all); focus(i - 1, 0); return true; }
    if (media(up.type)) { if (!body && all.length > i + 1) { all.splice(i, 1); write(all); setSpot(null); } return true; }
    all.splice(i - 1, 2, lineAs(up.type, up.body + body)); write(all); focus(i - 1, up.body.length); return true;
  }
  function turn(t: BlockType) {
    const i = spot?.i ?? lines().length - 1, all = lines(), was = lineOf(all[i]!), body = was.body.replace(/^\/.*$/, '');
    if (t === 'rule') { if (body || media(was.type)) all.splice(i + 1, 0, '---', ''); else all.splice(i, 1, '---', ''); write(all); focus(all.lastIndexOf('---', i + 1) + 1, 0); return; }
    if (media(was.type)) { all.splice(i + 1, 0, lineAs(t, '')); write(all); focus(i + 1, 0); return; }
    all[i] = lineAs(was.type === t ? 'text' : t, body); write(all); focus(i, Math.min(sel.current.start, body.length));
  }
  function mark(f: 'bold' | 'italic') {
    if (!spot) return;
    const all = lines(), { type: t, body } = lineOf(all[spot.i]!), r = applyFormat(body, sel.current.start, sel.current.end, f);
    all[spot.i] = lineAs(t, r.text); write(all); setSpot({ i: spot.i, at: r.start, key: ++keys.current }); sel.current = r;
  }
  function move(i: number, by: number) {
    const all = lines(), to = i + by; if (to < 0 || to >= all.length) return;
    [all[i], all[to]] = [all[to]!, all[i]!]; write(all); if (spot?.i === i) focus(to, sel.current.start);
  }
  function remove(i: number) {
    const old = now.current, all = lines(); all.splice(i, 1); write(all.length ? all : ['']); setSpot(null);
    toast('Bloque eliminado', () => set({ text: old.text, photos: old.photos, files: old.files }));
  }
  function twin(i: number) { const all = lines(); all.splice(i + 1, 0, all[i]!); write(all); focus(i + 1, lineOf(all[i]!).body.length); }

  async function add(what: 'photos' | 'camera' | 'files', to: 'body' | 'cover') {
    setBusy(true);
    const place = (photos: string[], files: Entry['files']) => {
      const o = now.current, blocks = [...photos.map((p) => `![](${p})`), ...files.map((f) => `[](${f.id})`)]; if (!blocks.length) return;
      if (to === 'cover') { set({ photos: [...photos, ...o.photos] }); success(); return; }
      const all = lines(), i = Math.min(spot?.i ?? all.length - 1, all.length - 1), at = lineOf(all[i]!), empty = at.type === 'text' && !at.body.replace(/^\/.*$/, '');
      all.splice(empty ? i : i + 1, empty ? 1 : 0, ...blocks); set({ text: recount(all), photos: [...o.photos, ...photos], files: [...o.files, ...files] }); setSpot(null); success();
    };
    try {
      const room = 40 - now.current.photos.length, space = 20 - now.current.files.length;
      if (what === 'files') { const got = await importDocs(); place(got.photos.slice(0, room), got.files.slice(0, space)); if (got.big.length) toast(`«${got.big[0]}» pesa más de 25 MB.`); else if (got.files.length > space) toast('Cada entrada admite 20 archivos'); else if (got.photos.length > room) toast('Cada entrada admite 40 fotos'); }
      else if (room <= 0) toast('Cada entrada admite 40 fotos');
      else { const got = await (what === 'camera' ? takePhoto() : importPhotos(Math.min(12, room))); if (!got) toast('Sin permiso para usar la cámara. Puedes darlo en los ajustes de tu dispositivo.'); else place(got.map((x) => x.id), []); }
    } catch { toast('No se pudo agregar. Revisa el espacio de tu dispositivo.'); }
    setBusy(false);
  }
  const handwrite = (at = now.current.pages.length) => { setSpot(null); setTitled(false); setInk(at); };
  function inkDone() { setInk(null); if (inkFirst && isBlank(now.current)) back(); }
  /** Deja de escribir. La próxima edición vuelve a guardar una versión. */
  function done() { if (!flush()) return; setSpot(null); setTitled(false); base.current = now.current; kept.current = isBlank(now.current); }
  function drop() { clearTimeout(timer.current); timer.current = undefined; const old = now.current; gone.current = true; back(); store.removeEntry(old.id); toast('Entrada eliminada', () => store.saveEntry(old)); }
  function toEnd() { const all = lines(), i = all.length - 1, x = lineOf(all[i]!); if (media(x.type)) { write([...all, '']); focus(i + 1, 0); } else focus(i, x.body.length); }

  const placed = placedIn(e.text), front = e.photos.filter((p) => !placed.has(p)), loose = e.files.filter((f) => !placed.has(f.id)), rows = e.text.split('\n'), typing = Boolean(spot) || titled;
  const here = spot ? lineOf(rows[spot.i] ?? '') : null, slash = here?.type === 'text' ? /^\/([\p{L} ]*)$/u.exec(here.body)?.[1] : undefined, found = slash === undefined ? [] : kinds.filter(([t, , about]) => search(`${blockNames[t]} ${about}`).includes(search(slash.trim())));
  const fresh = isNew && !typing && !e.title && !plainText(e.text) && !e.photos.length && !e.audios.length && !e.files.length && !e.pages.length;
  const options = (to: 'body' | 'cover') => <Inset><SheetRow label="Elegir fotos" icon={ImagePlus} run={() => void add('photos', to)} /><SheetRow label="Tomar foto" icon={Camera} run={() => void add('camera', to)} />{to === 'body' && <SheetRow label="Elegir archivos" icon={FileText} run={() => void add('files', to)} />}{to === 'body' && <SheetRow label="Escribir a mano" icon={Signature} run={() => handwrite()} />}</Inset>;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top }}>
      <View style={[s.row, { paddingLeft: 6, paddingRight: 10, minHeight: 50, width: '100%', maxWidth: 740, alignSelf: 'center', gap: 0 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver al diario" onPress={() => { if (flush()) back(); }} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingRight: 10 }}><ChevronLeft size={25} strokeWidth={1.9} color={c.ink} /><Text size={17}>Diario</Text></Pressable>
        <Small accessibilityLiveRegion="polite" style={{ flex: 1, textAlign: 'right', paddingHorizontal: 8 }}>{status}</Small>
        {typing ? <Pressable accessibilityRole="button" accessibilityLabel="Listo" onPress={done} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}><Text size={17} style={{ fontWeight: '600' }}>Listo</Text></Pressable>
          : <><IconButton icon={Paperclip} label="Agregar imágenes o archivos" disabled={busy} onPress={() => setSheet('media')} /><Pressable accessibilityRole="button" accessibilityLabel="Favorita" accessibilityState={{ selected: e.favorite }} onPress={() => set({ favorite: !now.current.favorite })} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Heart size={21} strokeWidth={1.7} color={e.favorite ? c.label : c.ink2} fill={e.favorite ? c.label : 'none'} /></Pressable><IconButton icon={Ellipsis} label="Más opciones" onPress={() => setSheet('more')} /></>}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ flexGrow: 1, width: '100%', maxWidth: 740, alignSelf: 'center', paddingBottom: inset.bottom + 40 }}>
        {front.length > 0 && <View style={{ maxHeight: 340, overflow: 'hidden' }}><Mosaic photos={front} ratio={16 / 9} render={(id, i, more) => <Pressable accessibilityRole="button" accessibilityLabel={`Ver portada ${i + 1} de ${front.length}`} onPress={() => setShot(e.photos.indexOf(id))} style={fill}><Photo id={id} style={fill} /><More n={more} /></Pressable>} /></View>}
        <View style={{ flexGrow: 1, paddingHorizontal: 18 }}>
          {e.icon && <Pressable accessibilityRole="button" accessibilityLabel="Cambiar icono" onPress={() => setSheet('icon')} style={{ alignSelf: 'flex-start', marginTop: front.length ? -34 : 16 }}><RNText style={{ fontSize: 56, lineHeight: 70 }}>{e.icon}</RNText></Pressable>}
          {(!e.icon || !front.length) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginTop: e.icon ? 4 : 12 }}>{!e.icon && <Ghost icon={SmilePlus} label="Agregar icono" onPress={() => setSheet('icon')} />}{!front.length && <Ghost icon={ImagePlus} label="Agregar portada" onPress={() => setSheet('cover')} />}</View>}
          {error !== '' && <Text accessibilityRole="alert" style={{ color: area('health') }}>{error}</Text>}
          <TextInput accessibilityLabel="Título" placeholder="Título" placeholderTextColor={c.ink3} value={e.title} multiline scrollEnabled={false} submitBehavior="submit" {...oneRow} returnKeyType="next" maxLength={120} onFocus={() => { setSpot(null); setTitled(true); }} onSubmitEditing={() => { setTitled(false); focus(0, 0); }} onChangeText={(t) => { if (t.includes('\n')) { setTitled(false); focus(0, 0); } else set({ title: t }); }} style={{ color: c.ink, ...book(), fontSize: 35, lineHeight: 41, letterSpacing: -0.7, padding: 0, marginTop: 6, marginBottom: 8, minHeight: 44 }} />
          <Properties books={state.notebooks} onBook={() => { setSpot(null); setSheet('book'); }} e={e} set={set} today={today} known={tagsOf(state.entries)} onPlace={() => { setSpot(null); setSheet('place'); }} />
          <View style={{ paddingTop: 14 }}>{rows.map((line, i) => {
            const b = lineOf(line), at = spot?.i === i;
            if (b.type === 'photo') return <View key={i} style={{ paddingVertical: 8 }}><Pressable accessibilityRole="imagebutton" accessibilityLabel="Ver imagen" onPress={() => setShot(e.photos.indexOf(b.id!))}><Photo id={b.id!} style={{ width: '100%', aspectRatio: 1.4, borderRadius: 16 }} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Opciones de la imagen" onPress={() => setMenu(i)} style={{ position: 'absolute', top: 14, right: 6, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0A0D0C99' }}><Ellipsis size={20} color="#fff" /></Pressable></View>;
            if (b.type === 'file') return <FileBlock key={i} file={e.files.find((f) => f.id === b.id)} onMenu={() => setMenu(i)} />;
            if (b.type === 'rule') return <Pressable key={i} accessibilityRole="button" accessibilityLabel="Separador, opciones" onPress={() => setMenu(i)} style={{ height: 28, justifyContent: 'center' }}><View style={{ height: 1, backgroundColor: `${c.ink}22` }} /></Pressable>;
            const look = looks[b.type] ?? looks.text!, style: TextStyle = { color: b.type === 'quote' ? c.ink2 : c.ink, ...(b.type === 'quote' ? book({ italic: true }) : typeface({ fontWeight: look.weight })), fontSize: look.size, lineHeight: look.line };
            const hint = at ? (b.type === 'text' ? 'Escribe, o toca + para agregar algo' : blockNames[b.type]) : rows.length === 1 ? 'Escribe, o toca + para agregar algo' : b.type === 'text' ? '' : blockNames[b.type];
            const body = at ? <BlockInput key={spot!.key} value={b.body} at={spot!.at} style={style} hint={hint} label={blockNames[b.type]} onSelect={(x) => { sel.current = x; }} onText={(t) => type(i, t)} onErase={() => erase(i)} />
              : <Pressable accessible={false} onPress={() => focus(i, b.body.length)} style={{ flex: 1 }}><RNText accessibilityRole={b.type === 'title' || b.type === 'sub' ? 'header' : undefined} accessibilityHint="Toca dos veces para editar" onPress={b.body ? undefined : () => focus(i, 0)} style={[style, !b.body && { color: c.ink3 }]}>{b.body ? <Spans line={line} serif={b.type === 'quote'} weight={look.weight} onPick={(n) => focus(i, sourceAt(line, n) - (line.length - b.body.length))} /> : hint || ' '}</RNText></Pressable>;
            return <View key={i} style={[{ flexDirection: 'row', paddingVertical: 4, marginTop: i ? look.top : 0 }, b.type === 'quote' && { borderLeftWidth: 2, borderColor: c.label, paddingLeft: 16, marginVertical: 4 }, b.type === 'note' && { backgroundColor: `${c.glow}1F`, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 14, marginVertical: 6 }]}>
              {b.type === 'item' && <View style={{ width: 28 }}><View style={{ width: 6, height: 6, borderRadius: 3, marginLeft: 9, marginTop: 10, backgroundColor: c.ink2 }} /></View>}{b.type === 'num' && <Text dim style={{ width: 28, lineHeight: look.line }}>{/^\d+/.exec(line)?.[0]}.</Text>}{body}</View>;
          })}</View>
          {slash !== undefined && found.length > 0 && <View style={{ marginTop: 8 }}><Inset>{found.slice(0, 5).map(([t, I]) => <InsertRow key={t} icon={I} label={blockNames[t]} onPress={() => turn(t)} />)}</Inset></View>}
          {recording && <View style={{ marginTop: 16 }}><Recorder onClose={() => setRecording(false)} onClip={(x) => set({ audios: [...now.current.audios, x] })} /></View>}
          {ink === null && e.pages.length > 0 && <View style={{ marginTop: 18 }}><Pages items={e.pages} label="lo escrito a mano" follow>{(shown, from) => shown.map((p, k) => <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Abrir la hoja ${from + k + 1} de ${e.pages.length}`} onPress={() => handwrite(from + k)} style={{ borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: `${c.ink}14`, marginBottom: 14 }}><Leaf page={p} /></Pressable>)}</Pages></View>}
          {(loose.length > 0 || e.audios.length > 0) && <View style={{ gap: 8, marginTop: 18 }}>{loose.map((f) => <FileBlock key={f.id} file={f} onRemove={() => { const old = now.current.files; set({ files: old.filter((x) => x.id !== f.id) }); toast('Archivo quitado', () => set({ files: old })); }} />)}{e.audios.map((a) => <Clip key={a.id} {...a} onRemove={() => { const old = now.current.audios; set({ audios: old.filter((x) => x.id !== a.id) }); toast('Audio quitado', () => set({ audios: old })); }} />)}</View>}
          {fresh && <View style={{ marginTop: 34 }}><Inset title="Empieza con">{TEMPLATES.map((t) => <InsertRow key={t.name} emoji={t.icon} label={t.name} onPress={() => { set({ icon: t.icon, title: t.title, text: t.text }); }} />)}</Inset></View>}
          <Pressable accessible={false} onPress={toEnd} style={{ flexGrow: 1, minHeight: 120 }} />
        </View>
      </ScrollView>
      {spot && <View style={{ borderTopWidth: 1, borderColor: `${c.ink}14`, backgroundColor: c.card, paddingBottom: Platform.OS === 'ios' ? 0 : inset.bottom }}><ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 8, paddingVertical: 3 }}>
        <IconButton icon={Plus} label="Agregar un bloque" onPress={() => setSheet('insert')} /><IconButton icon={Bold} label="Negrita" onPress={() => mark('bold')} /><IconButton icon={Italic} label="Cursiva" onPress={() => mark('italic')} /><View style={{ width: 1, height: 22, marginHorizontal: 6, backgroundColor: `${c.ink}22` }} />
        {kinds.slice(1, 7).map(([t, I]) => <View key={t} style={{ borderRadius: 22, backgroundColor: here?.type === t ? `${c.ink}1C` : 'transparent' }}><IconButton icon={I} label={blockNames[t]} onPress={() => turn(t)} /></View>)}<View style={{ width: 1, height: 22, marginHorizontal: 6, backgroundColor: `${c.ink}22` }} />
        <IconButton icon={ArrowUp} label="Subir" disabled={spot.i === 0} onPress={() => move(spot.i, -1)} /><IconButton icon={ArrowDown} label="Bajar" disabled={spot.i >= rows.length - 1} onPress={() => move(spot.i, 1)} /><IconButton icon={Copy} label="Duplicar" onPress={() => twin(spot.i)} /><IconButton icon={Trash2} label="Eliminar bloque" onPress={() => remove(spot.i)} /></ScrollView></View>}

      {sheet === 'icon' && <Sheet title="Icono" onClose={() => setSheet('')}><Icons value={e.icon} onPick={(icon) => set({ icon })} /></Sheet>}
      {sheet === 'place' && <PlaceSheet e={e} set={set} onClose={() => setSheet('')} />}
      {sheet === 'book' && <NotebookSheet notebook={null} onSaved={(notebook) => set({ notebook })} onClose={() => setSheet('')} />}
      {sheet === 'media' && <Sheet title="Agregar" onClose={() => setSheet('')}>{options('body')}</Sheet>}
      {sheet === 'cover' && <Sheet title="Portada" onClose={() => setSheet('')}>{options('cover')}</Sheet>}
      {sheet === 'insert' && <Sheet title="Agregar un bloque" onClose={() => setSheet('')}><Inset>{kinds.map(([t, I, about]) => <SheetRow key={t} icon={I} label={blockNames[t]} value={about} run={() => insert(t)} />)}</Inset>{options('body')}<Inset><SheetRow icon={Mic} label="Grabar nota de voz" run={() => { setSpot(null); setRecording(true); }} /></Inset></Sheet>}
      {sheet === 'more' && <Sheet title={e.title.trim() || 'Entrada'} onClose={() => setSheet('')}>
        {e.audios.length < 20 && <Inset><SheetRow icon={Mic} label="Grabar nota de voz" run={() => setRecording(true)} /></Inset>}
        {front.length > 0 && <Inset><SheetRow icon={ImagePlus} label="Agregar fotos a la portada" run={() => setSheet('cover')} /><SheetRow icon={X} label="Quitar la portada" run={() => { const old = now.current.photos; set({ photos: old.filter((p) => placedIn(now.current.text).has(p)) }); toast('Portada quitada', () => set({ photos: old })); }} /></Inset>}
        {!link.status.paused && link.pathOf(e.id) && <Inset><SheetRow icon={ExternalLink} label="Abrir en Obsidian" run={() => { flush(); void openNote(e.id).then((ok) => { if (!ok) toast('No se pudo abrir Obsidian. ¿Está instalado?'); }); }} /></Inset>}
        {e.versions.length > 0 && <Inset><SheetRow icon={FileText} label="Versiones anteriores" value={String(e.versions.length)} run={() => setSheet('versions')} /></Inset>}
        <Inset><SheetRow bad icon={Trash2} label="Eliminar entrada" run={() => setSheet('sure')} /></Inset></Sheet>}
      {sheet === 'sure' && <Sheet title="¿Eliminar esta entrada?" onClose={() => setSheet('')}><Inset><SheetRow bad icon={Trash2} label="Sí, eliminar esta entrada" run={drop} /><SheetRow label="Cancelar" run={() => {}} /></Inset></Sheet>}
      {sheet === 'versions' && <Sheet title="Versiones anteriores" onClose={() => setSheet('')}>{e.versions.map((v, i) => <Inset key={v.at + i} title={new Date(v.at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}><View style={{ padding: 16 }}><Text dim numberOfLines={3}>{[v.title, plainText(v.text)].filter(Boolean).join('. ')}</Text></View><SheetRow label="Recuperar" run={() => { const o = now.current; kept.current = true; set(withVersion({ ...o, title: v.title, text: v.text.split('\n').filter((l) => { const id = lineOf(l).id; return !id || o.photos.includes(id) || o.files.some((f) => f.id === id); }).join('\n') }, o)); toast('Versión recuperada', () => set({ title: o.title, text: o.text, versions: o.versions })); }} /></Inset>)}</Sheet>}
      {ink !== null && <InkScreen first={firstPage(state, e.notebook)} place={e.geo} pages={e.pages} at={ink} onPages={(pages) => { set({ pages }); flush(); }} onDone={inkDone} />}
      {menu !== null && <Sheet title={blockNames[lineOf(rows[menu] ?? '').type]} onClose={() => setMenu(null)}><Inset><SheetRow icon={ArrowUp} label="Subir" run={() => move(menu, -1)} /><SheetRow icon={ArrowDown} label="Bajar" run={() => move(menu, 1)} /><SheetRow icon={Plus} label="Escribir debajo" run={() => { const all = lines(); all.splice(menu + 1, 0, ''); write(all); focus(menu + 1, 0); }} /></Inset><Inset><SheetRow bad icon={Trash2} label="Eliminar" run={() => remove(menu)} /></Inset></Sheet>}
      {shot !== null && shot >= 0 && <Viewer photos={e.photos} at={shot} onClose={() => setShot(null)} />}
    </KeyboardAvoidingView>
  );

  /** Desde «+»: si el renglón ya tiene texto, el bloque nuevo va debajo. */
  function insert(t: BlockType) {
    const all = lines(), i = spot?.i ?? all.length - 1;
    if (t === 'rule' || !lineOf(all[i]!).body) { turn(t); return; }
    all.splice(i + 1, 0, lineAs(t, '')); write(all); focus(i + 1, 0);
  }
}

type Look = { size: number; line: number; top: number; weight: '400' | '600' };
const looks: Partial<Record<BlockType, Look>> & { text: Look } = {
  text: { size: 17, line: 27, top: 0, weight: '400' }, title: { size: 25, line: 32, top: 14, weight: '600' }, sub: { size: 20, line: 27, top: 10, weight: '600' }, quote: { size: 19, line: 29, top: 0, weight: '400' },
};
/** El renglón que se está escribiendo. Toma el teclado al aparecer y pone el cursor donde se tocó. */
function BlockInput({ value, at, style, hint, label, onSelect, onText, onErase }: { value: string; at: number; style: TextStyle; hint: string; label: string; onSelect: (s: { start: number; end: number }) => void; onText: (t: string) => void; onErase: () => boolean }) {
  const { c } = useUi(), [aim, setAim] = useState<{ start: number; end: number } | undefined>({ start: at, end: at });
  return <TextInput autoFocus multiline scrollEnabled={false} accessibilityLabel={label} value={value} selection={aim} maxLength={50000} placeholder={hint} placeholderTextColor={c.ink3} selectionColor={c.glow}
    onSelectionChange={(x) => { onSelect(x.nativeEvent.selection); if (aim) setAim(undefined); }} onKeyPress={(x) => { if (x.nativeEvent.key === 'Backspace' && onErase()) x.preventDefault?.(); }} onChangeText={onText} {...oneRow} style={[style, { flex: 1, padding: 0, margin: 0, textAlignVertical: 'top' }]} />;
}
/** Cada palabra responde al toque: el cursor queda justo después de ella. */
function Spans({ line, serif, weight, onPick }: { line: string; serif: boolean; weight: '400' | '600'; onPick: (n: number) => void }) {
  let at = 0;
  return <>{blocksOf(line)[0]!.spans.map((x, i) => <RNText key={i} style={serif ? book({ bold: x.bold, italic: true }) : { ...typeface({ fontWeight: x.bold ? '600' : weight }), ...(x.italic && { fontStyle: 'italic' }) }}>{x.text.split(/(?<=\s)(?=\S)/).map((w, n) => { const end = (at += w.length) - (w.length - w.trimEnd().length); return <RNText key={n} suppressHighlighting onPress={() => onPick(end)}>{w}</RNText>; })}</RNText>)}</>;
}
function FileBlock({ file: f, onMenu, onRemove }: { file?: Entry['files'][number]; onMenu?: () => void; onRemove?: () => void }) {
  const { c, toast } = useUi();
  const show = () => { if (f) void openDoc(f).then((ok) => { if (!ok) toast('Este archivo no está en este dispositivo.'); }).catch(() => toast('No se pudo abrir el archivo.')); };
  return <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 62, marginVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: `${c.ink}10`, backgroundColor: c.card, paddingRight: 4 }}><Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${f?.name ?? 'archivo'}`} onPress={show} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 18, minHeight: 60 }}><FileText size={21} strokeWidth={1.5} color={c.ink2} /><View style={{ flex: 1 }}><Text bold numberOfLines={1}>{f?.name ?? 'Archivo'}</Text>{f && <Small>{fileInfo(f)}</Small>}</View></Pressable>{onMenu && <IconButton icon={Ellipsis} label="Opciones del archivo" onPress={onMenu} />}{onRemove && <IconButton icon={X} label={`Quitar ${f?.name}`} onPress={onRemove} />}</View>;
}
function Ghost({ icon: I, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const { c } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}><I size={17} strokeWidth={1.6} color={c.ink3} /><Small size={15}>{label}</Small></Pressable>;
}
function InsertRow({ icon: I, emoji, label, onPress }: { icon?: LucideIcon; emoji?: string; label: string; onPress: () => void }) {
  const { c } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 50, paddingHorizontal: 16, backgroundColor: pressed ? `${c.ink}12` : 'transparent' })}>{emoji ? <RNText style={{ fontSize: 20 }}>{emoji}</RNText> : I && <I size={20} strokeWidth={1.6} color={c.ink2} />}<Text>{label}</Text></Pressable>;
}
function Icons({ value, onPick }: { value?: string; onPick: (v?: string) => void }) {
  const { c } = useUi(), close = useCloseSheet();
  return <><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{PAGE_ICONS.map((x) => <Pressable key={x} accessibilityRole="button" accessibilityLabel={x} accessibilityState={{ selected: x === value }} onPress={() => close(() => onPick(x))} style={{ width: `${100 / 7}%`, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: x === value ? `${c.ink}1C` : 'transparent' }}><RNText style={{ fontSize: 27 }}>{x}</RNText></Pressable>)}</View>{value && <Inset><SheetRow label="Quitar icono" icon={X} run={() => onPick(undefined)} /></Inset>}</>;
}
/** Detalles de la entrada. Los vacíos se piden con «Agregar un detalle». */
function Properties({ e, set, today, known, books, onBook, onPlace }: { e: Entry; books: Notebook[]; onBook: () => void; set: (p: Partial<Entry>) => void; onPlace: () => void; today: string; known: string[] }) {
  const { c } = useUi(), [all, setAll] = useState(false), [open, setOpen] = useState<'' | 'day' | 'mood' | 'tags' | 'book'>(''), [tags, setTags] = useState(e.tags.join(', '));
  const flip = (x: typeof open) => { if (x === 'tags') setTags(e.tags.join(', ')); setOpen(open === x ? '' : x); }, more = known.filter((t) => !e.tags.includes(t)).slice(0, 6), empty = !e.notebook || !e.mood || !e.place || !e.tags.length || !e.song?.title;
  const input = (label: string, value: string, hint: string, onChangeText: (t: string) => void, extra: object = {}) => <TextInput accessibilityLabel={label} value={value} maxLength={120} placeholder={hint} placeholderTextColor={c.ink3} onChangeText={onChangeText} {...extra} style={{ flex: 1, minHeight: 44, minWidth: 0, padding: 0, color: c.ink, ...typeface({ fontSize: 16 }) }} />;
  const row = (I: LucideIcon, label: string, has: boolean, body: ReactNode, onPress?: () => void) => (has || all) && <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}><View style={{ width: 118, flexDirection: 'row', alignItems: 'center', gap: 9 }}><I size={17} strokeWidth={1.6} color={c.ink3} /><Small size={15.5}>{label}</Small></View>{onPress ? <Pressable accessibilityRole="button" accessibilityLabel={`Cambiar ${label.toLowerCase()}`} onPress={onPress} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>{body}</Pressable> : body}</View>;
  const own = books.find((n) => n.id === e.notebook), near = dayLabel(e.day, today), song = (p: { title?: string; artist?: string }) => { const x = { title: e.song?.title ?? '', artist: e.song?.artist, ...p }; set({ song: x.title || x.artist ? { ...e.song, title: x.title, artist: x.artist || undefined } : undefined }); };
  return (
    <View style={{ paddingBottom: 10, borderBottomWidth: 1, borderColor: `${c.ink}14` }}>
      {row(CalendarDays, 'Fecha', true, <Text size={16}>{near ?? capital(formatDay(e.day, { weekday: 'long', day: 'numeric', month: 'long' }))}</Text>, () => flip('day'))}
      {open === 'day' && <View style={{ paddingVertical: 8 }}><Calendar day={e.day} onPick={(day) => { set({ day }); setOpen(''); }} /></View>}
      {row(NotebookText, 'Cuaderno', Boolean(own), <Text size={16} style={!own && { color: c.ink3 }}>{own ? `${own.icon} ${own.name}` : 'Elige uno'}</Text>, () => flip('book'))}
      {open === 'book' && <View style={[s.wrap, { paddingVertical: 8 }]}>{books.map((n) => <Chip key={n.id} label={n.name} on={n.id === own?.id} onPress={() => { set({ notebook: n.id === own?.id ? undefined : n.id }); setOpen(''); }}><RNText style={{ fontSize: 16 }}>{n.icon}</RNText><Text size={15}>{n.name}</Text></Chip>)}<Chip label="Crear uno nuevo" on={false} onPress={() => { setOpen(''); onBook(); }} /></View>}
      {row(Smile, 'Ánimo', Boolean(e.mood), <Text size={16} style={!e.mood && { color: c.ink3 }}>{e.mood ? MOODS[e.mood - 1] : 'Elige uno'}</Text>, () => flip('mood'))}
      {open === 'mood' && <View style={[s.wrap, { paddingVertical: 8 }]}>{MOODS.map((m, i) => <Chip key={m} label={m} on={e.mood === i + 1} onPress={() => { set({ mood: e.mood === i + 1 ? undefined : i + 1 }); setOpen(''); }} />)}</View>}
      {row(MapPin, 'Lugar', Boolean(e.place || e.geo), <>{input('Lugar', e.place ?? '', e.geo ? 'Ponle nombre' : 'Escríbelo tú', (t) => set({ place: t || undefined }))}<Pressable accessibilityRole="button" accessibilityLabel={e.geo ? 'Cambiar el lugar en el mapa' : 'Elegir en el mapa'} onPress={onPlace} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}><MapIcon size={18} strokeWidth={1.6} color={e.geo ? c.glow : c.ink3} /></Pressable></>)}
      {open === 'tags' ? row(Tag, 'Etiquetas', true, input('Etiquetas, separadas por comas', tags, 'Viajes, Familia', (t) => { setTags(t); set({ tags: parseTags(t) }); }, { autoFocus: true, onSubmitEditing: () => setOpen(''), returnKeyType: 'done' }))
        : row(Tag, 'Etiquetas', e.tags.length > 0, e.tags.length ? <View style={[s.wrap, { paddingVertical: 6 }]}>{e.tags.map((t) => <View key={t} style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8, backgroundColor: `${c.glow}2B` }}><Text size={15}>{t}</Text></View>)}</View> : <Text size={16} style={{ color: c.ink3 }}>Agrega una</Text>, () => flip('tags'))}
      {open === 'tags' && more.length > 0 && <View style={[s.wrap, { paddingVertical: 8 }]}>{more.map((t) => <Chip key={t} label={`+ ${t}`} on={false} onPress={() => { const l = [...e.tags, t].slice(0, 12); setTags(l.join(', ')); set({ tags: l }); }} />)}</View>}
      {row(Music, 'Canción', Boolean(e.song?.title), <View style={{ flex: 1, flexDirection: 'row', gap: 12 }}>{input('Canción', e.song?.title ?? '', 'Título', (t) => song({ title: t }))}{input('Artista', e.song?.artist ?? '', 'Artista', (t) => song({ artist: t }))}</View>)}
      {(empty || all) && <Ghost icon={all ? Minus : Plus} label={all ? 'Ocultar los vacíos' : 'Agregar un detalle'} onPress={() => { setAll(!all); setOpen(''); }} />}
    </View>
  );
}
