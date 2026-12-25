import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AppState as Lifecycle, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text as RNText, TextInput, useWindowDimensions, View, type TextProps } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { ArrowLeft, Bold, Camera, ChevronLeft, ChevronRight, Heading, Heart, ImagePlus, Italic, List, Mic, Pause, PenLine, Play, Quote, RefreshCw, Search, SlidersHorizontal, Type, X, FileText, Paperclip, type LucideIcon } from 'lucide-react-native';
import { addDays, applyFormat, blocksOf, byMonth, clock, dayLabel, entryName, fileInfo, findEntries, formatDay, formatNames, isBlank, MAX_AUDIO_SECONDS, monthEnd, monthStart, parseTags, plainText, promptFor, sourceAt, tagsOf, weekday, withVersion, type Entry, type Format } from '@habitos/core';
import { capital, Fold, MOODS } from './panels';
import { audioUri, importDocs, importPhotos, openDoc, photoUri, saveAudio, takePhoto } from './photos';
import { IconButton } from './Routines';
import { store } from './storage';
import { Button, Card, Chip, Field, Group, Small, Pad, Panel, s, success, Text, useUi, Title } from './ui';

// Listas ------------------------------------------------------------------------
export function Entries() {
  const { state, today, c } = useUi();
  const router = useRouter();
  const [q, setQ] = useState(''), [tag, setTag] = useState(''), [mood, setMood] = useState(0), [day, setDay] = useState(''), [skip, setSkip] = useState(0), [find, setFind] = useState(false), [n, setN] = useState(30);
  const all = findEntries(state.entries, { q, tag, mood }), list = day ? all.filter((e) => e.day === day) : all, tags = tagsOf(state.entries), ask = promptFor(today, skip);
  const clear = () => { setQ(''); setTag(''); setMood(0); setDay(''); };
  return (
    <View style={{ gap: 18, width: '100%', maxWidth: 680, alignSelf: 'center' }}>
      <View style={{ gap: 16, paddingTop: 8, paddingBottom: 24, borderBottomWidth: 1, borderColor: `${c.ink}12` }}><Serif size={31} style={{ maxWidth: 420 }}>{ask}</Serif><View style={[s.row, { gap: 6 }]}><Pad lit label="Responder" onPress={() => router.push({ pathname: '/escribir', params: { ask } })} style={{ paddingHorizontal: 20 }} /><IconButton icon={RefreshCw} label="Otra pregunta" onPress={() => setSkip(skip + 1)} /></View></View>
      <View style={[s.row, { gap: 4, marginRight: -10 }]}><Title size={18} style={{ flex: 1 }}>Tus entradas</Title>{state.entries.length > 0 && <IconButton icon={find ? X : Search} label={find ? 'Cerrar búsqueda' : 'Buscar y filtrar'} onPress={() => { if (find) clear(); setFind(!find); }} />}<IconButton icon={PenLine} label="Entrada nueva" onPress={() => router.push('/escribir')} /></View>
      {find && <View style={{ gap: 18, paddingBottom: 6 }}><View style={{ flexDirection: 'row' }}><Field label="Buscar en tu diario" value={q} onChangeText={setQ} returnKeyType="search" autoCorrect={false} /></View>
        <Calendar has={new Set(state.entries.map((e) => e.day))} day={day} onPick={(d) => setDay(d === day ? '' : d)} />
        {tags.length > 0 && <Group label="Etiqueta">{tags.slice(0, 20).map((t) => <Chip key={t} label={t} on={t === tag} onPress={() => setTag(t === tag ? '' : t)} />)}</Group>}
        <Group label="Ánimo">{MOODS.map((m, i) => <Chip key={m} label={m} on={mood === i + 1} onPress={() => setMood(mood === i + 1 ? 0 : i + 1)} />)}</Group></View>}
      {Boolean(q || tag || mood || day) && <View style={s.wrap} accessibilityLiveRegion="polite"><Text dim style={{ alignSelf: 'center' }}>{list.length} {list.length === 1 ? 'entrada' : 'entradas'}{day ? ` del ${formatDay(day, { day: 'numeric', month: 'long' })}` : ''}</Text><Pad label="Quitar filtros" onPress={clear} style={{ paddingHorizontal: 16 }} />{day !== '' && !list.length && <Pad label="Escribir ese día" onPress={() => router.push({ pathname: '/escribir', params: { day } })} style={{ paddingHorizontal: 16 }} />}</View>}
      {state.entries.length ? <Listing entries={list.slice(0, n)} /> : <Text dim>Lo que escribas aparecerá aquí, con sus fotos.</Text>}
      {list.length > n && <Pad label="Ver anteriores" onPress={() => setN(n + 30)} />}
    </View>
  );
}
/** Letra de libro: solo en el diario. */
const book = (o: { bold?: boolean; italic?: boolean } = {}) => (o.bold ? (o.italic ? 'Newsreader_600SemiBold_Italic' : 'Newsreader_600SemiBold') : o.italic ? 'Newsreader_400Regular_Italic' : 'Newsreader_400Regular');
function Serif({ size = 24, style, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText {...p} style={[{ color: c.ink, fontFamily: book(), fontSize: size, lineHeight: size * 1.18, letterSpacing: -size * 0.014 }, style]} />;
}
/** Hasta tres fotos a la vista: la primera, grande. */
function Mosaic({ photos, ratio, render }: { photos: string[]; ratio: number; render: (id: string, i: number, more: number) => ReactNode }) {
  const [a, b, d] = photos;
  if (!a) return null;
  return <View style={{ flexDirection: 'row', gap: 2, aspectRatio: ratio }}><View style={{ flex: d ? 1.7 : 1.6 }}>{render(a, 0, 0)}</View>{b && <View style={{ flex: 1, gap: 2 }}><View style={{ flex: 1 }}>{render(b, 1, 0)}</View>{d && <View style={{ flex: 1 }}>{render(d, 2, photos.length - 3)}</View>}</View>}</View>;
}
const More = ({ n }: { n: number }) => (n > 0 ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#00000073' }}><Text bold size={20} style={{ color: '#fff' }}>+{n}</Text></View> : null);
const cover = { width: '100%', height: '100%' } as const;
const Month = ({ day }: { day: string }) => <Small accessibilityRole="header">{capital(formatDay(day, { month: 'long', year: 'numeric' }))}</Small>;
const Photo = ({ id, style, label }: { id: string; style: object; label?: string }) => { const { c } = useUi(), uri = photoUri(id); return uri ? <Image source={{ uri }} style={style} resizeMode="cover" accessibilityLabel={label} /> : <View style={[style, { backgroundColor: c.raised, justifyContent: 'center', padding: 6 }]}><Text dim size={12}>No está en este dispositivo</Text></View>; };

function Listing({ entries }: { entries: Entry[] }) {
  const { c } = useUi();
  const router = useRouter();
  return <>{byMonth(entries).map((m) => <View key={m.month} style={{ gap: 14, width: '100%', maxWidth: 680, alignSelf: 'center' }}><Month day={m.month} />{m.entries.map((e) => {
    const text = plainText(e.text), title = e.title.trim();
    return (
      <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${formatDay(e.day)}: ${entryName(e)}${e.favorite ? ', favorita' : ''}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={({ pressed }) => ({ borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: `${c.ink}10`, backgroundColor: pressed ? c.raised : c.card })}>
        <Mosaic photos={e.photos} ratio={1.6} render={(id, _, more) => <><Photo id={id} style={cover} /><More n={more} /></>} />
        <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16, gap: 7 }}>{Boolean(title || !text) && <Serif size={24}>{title || entryName(e)}</Serif>}{text !== '' && (title ? <Text dim numberOfLines={2} style={{ lineHeight: 24 }}>{text}</Text> : <Serif size={21} numberOfLines={4} style={{ lineHeight: 29 }}>{text}</Serif>)}
          <View style={[s.row, { gap: 10, marginTop: 5 }]}><Small style={{ flex: 1 }}>{capital(formatDay(e.day, { weekday: 'long', day: 'numeric' }))}{e.place ? `, ${e.place}` : ''}</Small>{e.files.length > 0 && <Paperclip size={15} strokeWidth={1.6} color={c.ink3} />}{e.audios.length > 0 && <Mic size={15} strokeWidth={1.6} color={c.ink3} />}{e.favorite && <Heart size={15} color={c.label} fill={c.label} />}</View></View></Pressable>
    );
  })}</View>)}</>;
}
function Calendar({ has, day, onPick }: { has?: Set<string>; day: string; onPick: (d: string) => void }) {
  const { today, c } = useUi();
  const [month, setMonth] = useState(monthStart(day || today)), end = monthEnd(month), cell = { width: `${100 / 7}%` as const, alignItems: 'center' as const };
  return (
    <View style={{ gap: 8, maxWidth: 440, width: '100%' }}><View style={s.row}><IconButton icon={ChevronLeft} label="Mes anterior" onPress={() => setMonth(monthStart(addDays(month, -1)))} /><Text bold style={{ flex: 1, textAlign: 'center' }}>{formatDay(month, { month: 'long', year: 'numeric' })}</Text><IconButton icon={ChevronRight} label="Mes siguiente" disabled={end >= today} onPress={() => setMonth(addDays(end, 1))} /></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <View key={i} style={cell}><Small>{d}</Small></View>)}{Array.from({ length: weekday(month) }, (_, i) => <View key={`v${i}`} style={cell} />)}
        {Array.from({ length: Number(end.slice(8)) }, (_, i) => { const d = addDays(month, i), on = has?.has(d); return <View key={d} style={cell}><Pressable accessibilityRole="button" accessibilityLabel={`${formatDay(d)}${on ? ', con entradas' : ''}`} accessibilityState={{ selected: d === day, disabled: d > today }} disabled={d > today} onPress={() => onPick(d)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', opacity: d > today ? 0.35 : 1, backgroundColor: d === day ? c.pill : 'transparent' }}><Text size={15} bold={on} dim={!on} style={d === day && { color: c.onPill }}>{i + 1}</Text>{on && <View style={{ position: 'absolute', bottom: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: c.glow }} />}</Pressable></View>; })}</View></View>
  );
}
const Hint = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => <Card style={{ alignItems: 'center', paddingVertical: 44 }}><Title style={{ textAlign: 'center' }}>{title}</Title><Text dim style={{ textAlign: 'center' }}>{text}</Text>{children}</Card>;

export function Favorites() {
  const list = findEntries(useUi().state.entries, { favorite: true });
  return list.length ? <Listing entries={list} /> : <Hint title="Tus momentos favoritos" text="Abre una entrada y toca el corazón para guardarla aquí." />;
}
export function Photos() {
  const router = useRouter(), wide = useWindowDimensions().width >= 720;
  const list = findEntries(useUi().state.entries).filter((e) => e.photos.length);
  if (!list.length) return <Hint title="Tu álbum empieza aquí" text="Las fotos que agregues a tus entradas aparecerán juntas, por mes."><Pad lit label="Crear una entrada" onPress={() => router.push('/escribir')} style={{ paddingHorizontal: 20 }} /></Hint>;
  return <>{byMonth(list).map((m) => <View key={m.month} style={{ gap: 8 }}><Month day={m.month} /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, borderRadius: 20, overflow: 'hidden' }}>{m.entries.flatMap((e) => e.photos.map((p) => <Pressable key={e.id + p} accessibilityRole="button" accessibilityLabel={`${entryName(e)}, ${formatDay(e.day)}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={{ width: wide ? '19.6%' : '32.8%', aspectRatio: 1 }}><Photo id={p} style={cover} /></Pressable>))}</View></View>)}</>;
}
export function JournalCard() {
  const e = findEntries(useUi().state.entries)[0], router = useRouter();
  return <Panel title="Diario">{e ? <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${entryName(e)}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={{ flexDirection: 'row', gap: 12 }}>{e.photos[0] && <Photo id={e.photos[0]} style={{ width: 60, height: 60, borderRadius: 12 }} />}<View style={{ flex: 1, gap: 3 }}><Small>{formatDay(e.day, { day: 'numeric', month: 'long' })}</Small><Text bold numberOfLines={2}>{entryName(e)}</Text>{e.title.trim() !== '' && <Text dim size={15} numberOfLines={2}>{plainText(e.text)}</Text>}</View></Pressable> : <Text dim>Tu primera entrada aparecerá aquí.</Text>}</Panel>;
}

// Audio ---------------------------------------------------------------------------
function Clip({ id, seconds, onRemove }: { id: string; seconds: number; onRemove?: () => void }) {
  const { c } = useUi(), uri = audioUri(id), player = useAudioPlayer(uri), st = useAudioPlayerStatus(player);
  if (!uri) return <View style={s.row}><Text dim style={{ flex: 1 }}>Este audio no está en este dispositivo.</Text>{onRemove && <IconButton icon={X} label="Quitar audio" onPress={onRemove} />}</View>;
  const total = st.duration || seconds, I = st.playing ? Pause : Play;
  async function toggle() {
    if (st.playing) { player.pause(); return; }
    // Al terminar de grabar, el sonido debe volver a salir por la bocina.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    if (st.didJustFinish || st.currentTime >= total - 0.1) await player.seekTo(0);
    player.play();
  }
  return (
    <View style={[s.row, { gap: 8 }]}><View style={[s.row, { flex: 1, minHeight: 60, borderRadius: 30, borderWidth: 1, borderColor: `${c.ink}10`, backgroundColor: c.card, paddingLeft: 8, paddingRight: 18, gap: 14 }]}><Pressable accessibilityRole="button" accessibilityLabel={st.playing ? 'Pausar nota de voz' : 'Reproducir nota de voz'} onPress={() => void toggle()} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.pill }}><I size={18} strokeWidth={1} color={c.onPill} fill={c.onPill} /></Pressable>
      <View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: c.track }}><View style={{ height: 2, borderRadius: 1, backgroundColor: c.ink, width: `${Math.min(100, (st.currentTime / Math.max(0.1, total)) * 100)}%` }} /></View><Small>{clock(st.playing ? st.currentTime : total)}</Small></View>{onRemove && <IconButton icon={X} label="Quitar audio" onPress={onRemove} />}</View>
  );
}
/** Se monta al empezar a grabar: el micrófono solo está activo mientras esto es visible. */
function Recorder({ onClip, onClose }: { onClip: (c: { id: string; seconds: number }) => void; onClose: () => void }) {
  const { toast, area } = useUi();
  const rec = useAudioRecorder(RecordingPresets.HIGH_QUALITY), st = useAudioRecorderState(rec, 250), seconds = st.durationMillis / 1000, ended = useRef(false);
  async function begin() {
    try {
      if (!(await requestRecordingPermissionsAsync()).granted) { toast('Sin permiso para usar el micrófono. Puedes darlo en los ajustes de tu dispositivo.'); onClose(); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await rec.prepareToRecordAsync(); rec.record();
    } catch { toast('No se pudo empezar a grabar'); onClose(); }
  }
  async function end(keep: boolean) {
    if (ended.current) return;
    ended.current = true;
    try { await rec.stop(); if (keep && rec.uri) onClip({ id: await saveAudio(rec.uri), seconds }); } catch { toast('No se pudo guardar el audio'); }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}); onClose();
  }
  const latest = useRef({ begin, end });
  useEffect(() => { latest.current = { begin, end }; });
  useEffect(() => { void latest.current.begin(); }, []);
  useEffect(() => { if (seconds >= MAX_AUDIO_SECONDS) void latest.current.end(true); }, [seconds]);
  return <Card style={s.row}><Mic size={18} color={area('health')} /><Small size={16} accessibilityLabel={`Grabando, ${clock(seconds)}`} style={{ flex: 1 }}>{clock(seconds)}</Small><Pad label="Descartar" onPress={() => void end(false)} style={{ paddingHorizontal: 14 }} /><Pad lit label="Terminar" onPress={() => void end(true)} style={{ paddingHorizontal: 14 }} /></Card>;
}

/** Elige de dónde agregar: fototeca, cámara o archivos. */
function useAdd(now: () => Entry, set: (p: Partial<Entry>) => void) {
  const { c, toast, still } = useUi();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const photos = (ids: string[]) => { if (ids.length) set({ photos: [...now().photos, ...ids].slice(0, 40) }); };
  async function run(what: 'photos' | 'camera' | 'files') {
    setOpen(false); setBusy(true);
    // iOS no abre un selector mientras otra ventana se está cerrando.
    await new Promise((ok) => setTimeout(ok, Platform.OS === 'ios' ? 450 : 0));
    try {
      if (what === 'files') {
        const got = await importDocs(), room = 20 - now().files.length;
        photos(got.photos); if (got.files.length) set({ files: [...now().files, ...got.files.slice(0, room)] });
        if (got.big.length) toast(`«${got.big[0]}» pesa más de 25 MB.`); else if (got.files.length > room) toast('Cada entrada admite 20 archivos'); else if (got.files.length || got.photos.length) success();
      } else if (now().photos.length >= 40) toast('Cada entrada admite 40 fotos');
      else {
        const got = await (what === 'camera' ? takePhoto() : importPhotos(Math.min(12, 40 - now().photos.length)));
        if (!got) toast('Sin permiso para usar la cámara. Puedes darlo en los ajustes de tu dispositivo.');
        else if (got.length) { photos(got.map((x) => x.id)); success(); }
      }
    } catch { toast('No se pudo agregar. Revisa el espacio de tu dispositivo.'); }
    setBusy(false);
  }
  const rows: [LucideIcon, string, () => void][] = [[ImagePlus, 'Elegir fotos', () => void run('photos')], [Camera, 'Tomar foto', () => void run('camera')], [FileText, 'Elegir archivos', () => void run('files')]];
  return { button: <IconButton icon={Paperclip} label="Agregar imágenes o archivos" disabled={busy} onPress={() => setOpen(true)} />,
    sheet: <Modal visible={open} transparent animationType={still ? 'none' : 'fade'} onRequestClose={() => setOpen(false)}><Pressable accessibilityLabel="Cerrar" onPress={() => setOpen(false)} style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: '#0507068C', padding: 14, paddingBottom: 34 }}><View style={{ width: '100%', maxWidth: 420, borderRadius: 26, backgroundColor: c.raised, padding: 8 }}>{rows.map(([I, label, go]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={go} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 58, paddingHorizontal: 18, borderRadius: 20, backgroundColor: pressed ? c.card : 'transparent' })}><I size={22} strokeWidth={1.5} color={c.ink2} /><Text>{label}</Text></Pressable>)}</View></Pressable></Modal> };
}
function Docs({ files, onRemove }: { files: Entry['files']; onRemove?: (id: string) => void }) {
  const { c, toast } = useUi();
  if (!files.length) return null;
  const show = (f: Entry['files'][number]) => void openDoc(f).then((ok) => { if (!ok) toast('Este archivo no está en este dispositivo.'); }).catch(() => toast('No se pudo abrir el archivo.'));
  return <View style={{ gap: 8 }}>{files.map((f) => <View key={f.id} style={[s.row, { gap: 4 }]}><Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${f.name}`} onPress={() => show(f)} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 62, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: `${c.ink}10`, backgroundColor: pressed ? c.raised : c.card })}><FileText size={21} strokeWidth={1.5} color={c.ink2} /><View style={{ flex: 1 }}><Text bold numberOfLines={1}>{f.name}</Text><Small>{fileInfo(f)}</Small></View></Pressable>{onRemove && <IconButton icon={X} label={`Quitar ${f.name}`} onPress={() => onRemove(f.id)} />}</View>)}</View>;
}

// Lectura --------------------------------------------------------------------------
function Page({ head, bar, children }: { head: ReactNode; bar?: ReactNode; children: ReactNode }) {
  const { c } = useUi(), inset = useSafeAreaInsets();
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top + 8 }}><View style={[s.row, { paddingHorizontal: 12, paddingBottom: 8, width: '100%', maxWidth: 680, alignSelf: 'center', gap: 2 }]}>{head}</View>{bar}<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingTop: 6, paddingBottom: inset.bottom + 60, gap: 20, width: '100%', maxWidth: 680, alignSelf: 'center' }}>{children}</ScrollView></KeyboardAvoidingView>;
}
const useBack = () => { const router = useRouter(); return () => (router.canGoBack() ? router.back() : router.replace('/diario')); };

export function Reader({ entry: e }: { entry: Entry }) {
  const { today, toast, c } = useUi();
  const router = useRouter(), back = useBack();
  const [shot, setShot] = useState<number | null>(null), [sure, setSure] = useState(false), near = dayLabel(e.day, today);
  const fresh = () => store.getState().entries.find((x) => x.id === e.id) ?? e, plus = useAdd(fresh, (p) => store.saveEntry({ ...fresh(), ...p }));
  const edit = (field: 'title' | 'text' | 'details', at = 0) => router.push({ pathname: '/escribir', params: { id: e.id, field, at: String(at) } });
  const facts = ([['Ánimo', e.mood && MOODS[e.mood - 1]], ['Lugar', e.place], ['Canción', e.song && [e.song.title, e.song.artist].filter(Boolean).join(', ')], ['Etiquetas', e.tags.map((t) => `#${t}`).join(' ')]] as const).filter(([, v]) => v);
  return (
    <Page head={<><IconButton icon={ArrowLeft} label="Volver al diario" onPress={back} /><View style={{ flex: 1 }} />{plus.button}<Pressable accessibilityRole="button" accessibilityLabel="Favorita" accessibilityState={{ selected: e.favorite }} onPress={() => store.saveEntry({ ...e, favorite: !e.favorite })} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Heart size={21} color={e.favorite ? c.label : c.ink2} fill={e.favorite ? c.label : 'none'} /></Pressable></>}>
      {e.photos.length > 0 && <View style={{ borderRadius: 24, overflow: 'hidden' }}><Mosaic photos={e.photos} ratio={4 / 3} render={(id, i, more) => <Pressable accessibilityRole="button" accessibilityLabel={`Ver foto ${i + 1} de ${e.photos.length}`} onPress={() => setShot(i)} style={cover}><Photo id={id} style={cover} /><More n={more} /></Pressable>} /></View>}
      <View style={{ gap: 8 }}><Small size={15}>{capital(`${near ? `${near}, ` : ''}${formatDay(e.day, { weekday: near ? undefined : 'long', day: 'numeric', month: 'long', year: 'numeric' })}`)}</Small>{e.title.trim() !== '' && <Serif accessibilityRole="header" accessibilityHint="Toca dos veces para editar" size={37} style={{ lineHeight: 41 }} onPress={() => edit('title', e.title.length)}><Words text={e.title} onPick={(n) => edit('title', n)} /></Serif>}</View>
      <Pressable accessible={false} onPress={() => edit('text', e.text.length)} style={{ minHeight: 130 }}>{e.text.trim() ? <Written text={e.text} onPick={(n) => edit('text', n)} /> : <Serif size={20.5} style={{ color: c.ink3 }} onPress={() => edit('text')}>Escribe algo…</Serif>}</Pressable>
      <Docs files={e.files} />
      {e.audios.map((a) => <Clip key={a.id} {...a} />)}
      {facts.length > 0 && <Pressable accessibilityRole="button" accessibilityHint="Cambiar los detalles" onPress={() => edit('details')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, columnGap: 18, paddingTop: 16, borderTopWidth: 1, borderColor: `${c.ink}12` }}>{facts.map(([k, v]) => <Small key={k} size={15} accessibilityLabel={`${k}: ${v}`}>{v}</Small>)}</Pressable>}
      {e.versions.length > 0 && <Fold label="Versiones anteriores" count={e.versions.length}>{e.versions.map((v, i) => <View key={v.at + i} style={[s.row, { paddingVertical: 8 }]}><View style={{ flex: 1 }}><Small>{new Date(v.at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}</Small><Text dim numberOfLines={2}>{[v.title, plainText(v.text)].filter(Boolean).join('. ')}</Text></View><Pad label="Recuperar" onPress={() => { store.saveEntry(withVersion({ ...e, title: v.title, text: v.text }, e)); toast('Versión recuperada', () => store.saveEntry(e)); }} style={{ paddingHorizontal: 14 }} /></View>)}</Fold>}
      {sure ? <View style={{ gap: 10 }}><Text>¿Eliminar esta entrada?</Text><View style={s.wrap}><Button danger label="Sí, eliminar" onPress={() => { back(); store.removeEntry(e.id); toast('Entrada eliminada', () => store.saveEntry(e)); }} /><Button label="Cancelar" onPress={() => setSure(false)} /></View></View> : <Pressable accessibilityRole="button" accessibilityLabel="Eliminar entrada" onPress={() => setSure(true)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text dim size={15} style={{ textDecorationLine: 'underline' }}>Eliminar entrada</Text></Pressable>}
      {plus.sheet}{shot !== null && <Viewer photos={e.photos} at={shot} onClose={() => setShot(null)} />}
    </Page>
  );
}
/** Cada palabra responde al toque: el cursor queda justo después de ella. */
function Words({ text, from = 0, onPick }: { text: string; from?: number; onPick: (n: number) => void }) {
  let at = from;
  return <>{text.split(/(?<=\s)(?=\S)/).map((w, i) => { const end = (at += w.length) - (w.length - w.trimEnd().length); return <RNText key={i} suppressHighlighting onPress={() => onPick(end)}>{w}</RNText>; })}</>;
}
function Written({ text, onPick }: { text: string; onPick: (at: number) => void }) {
  const { c } = useUi();
  const lines = text.split('\n'), skip = text.slice(0, text.length - text.trimStart().length).split('\n').length - 1;
  return <View style={{ gap: 4 }}>{blocksOf(text.trim()).map((b, i) => {
    const pick = (n: number) => onPick(lines.slice(0, i + skip).reduce((k, l) => k + l.length + 1, 0) + sourceAt(lines[i + skip]!, n)), starts = b.spans.map((_, n) => b.spans.slice(0, n).reduce((k, x) => k + x.text.length, 0));
    const title = b.type === 'title', quote = b.type === 'quote', size = title ? 24 : 20.5;
    const body = <RNText accessibilityRole={title ? 'header' : undefined} style={{ flex: 1, color: quote ? c.ink2 : c.ink, fontSize: size, lineHeight: title ? 31 : 33, fontFamily: book({ bold: title, italic: quote }) }}>{b.spans.map((x, n) => <RNText key={n} style={{ fontFamily: book({ bold: title || x.bold, italic: quote || x.italic }) }}><Words text={x.text} from={starts[n]} onPick={pick} /></RNText>)}</RNText>;
    return b.type === 'item' ? <View key={i} style={{ flexDirection: 'row' }}><View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.ink3, marginTop: 14, marginHorizontal: 8 }} />{body}</View> : quote ? <View key={i} style={{ flexDirection: 'row', borderLeftWidth: 1.5, borderColor: c.label, paddingLeft: 18, marginVertical: 4 }}>{body}</View> : <View key={i} style={{ flexDirection: 'row' }}>{body}</View>;
  })}</View>;
}
function Viewer({ photos, at, onClose }: { photos: string[]; at: number; onClose: () => void }) {
  const { width, height } = useWindowDimensions(), inset = useSafeAreaInsets(), { still } = useUi();
  const [n, setN] = useState(at);
  return (
    <Modal visible animationType={still ? 'none' : 'fade'} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}><View style={{ flex: 1, backgroundColor: '#050706' }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: at * width, y: 0 }} scrollEventThrottle={64} onScroll={(e) => setN(Math.round(e.nativeEvent.contentOffset.x / width))}>{photos.map((p, i) => { const uri = photoUri(p); return <ScrollView key={p} style={{ width, height }} contentContainerStyle={{ width, height }} maximumZoomScale={4} minimumZoomScale={1}>{uri && <Image source={{ uri }} accessibilityLabel={`Foto ${i + 1} de ${photos.length}`} resizeMode="contain" style={{ width, height }} />}</ScrollView>; })}</ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', right: 16, top: inset.top + 12, width: 44, height: 44, borderRadius: 22, backgroundColor: '#1B201D', alignItems: 'center', justifyContent: 'center' }}><X size={20} color="#fff" /></Pressable>
      {photos.length > 1 && <Small style={{ position: 'absolute', bottom: inset.bottom + 20, alignSelf: 'center', color: '#fff' }}>{n + 1}/{photos.length}</Small>}
    </View></Modal>
  );
}

// Escritura ---------------------------------------------------------------------------
const tools: [Format, LucideIcon][] = [['title', Heading], ['bold', Bold], ['italic', Italic], ['item', List], ['quote', Quote]];

export function EntryEditor({ start, isNew, touch }: { start: Entry; isNew: boolean; /** Dónde se tocó la entrada para empezar a editarla. */ touch?: { field: string; at: number } }) {
  const { state, today, c, toast, area, still } = useUi();
  const router = useRouter(), back = useBack();
  const [e, setE] = useState(start), [tags, setTags] = useState(start.tags.join(', ')), [status, setStatus] = useState(''), [error, setError] = useState(''), [recording, setRecording] = useState(false), [format, setFormat] = useState(false), [more, setMore] = useState(touch?.field === 'details');
  const spot = touch ? { start: touch.at, end: touch.at } : undefined, [aim, setAim] = useState(touch?.field === 'title' ? spot : undefined);
  const [force, setForce] = useState(touch?.field === 'text' ? spot : undefined), sel = useRef(touch?.field === 'text' && spot ? spot : { start: start.text.length, end: start.text.length }), body = useRef<ComponentRef<typeof TextInput>>(null);
  const now = useRef(start), timer = useRef<ReturnType<typeof setTimeout>>(undefined), kept = useRef(isNew);

  function flush(): boolean {
    if (timer.current === undefined) return !error;
    clearTimeout(timer.current); timer.current = undefined;
    try { store.saveEntry(now.current); setError(''); setStatus(isBlank(now.current) ? '' : 'Guardado'); return true; } catch (x) { setError((x as Error).message); setStatus(''); return false; }
  }
  /** Cada cambio se guarda solo un momento después. */
  function set(p: Partial<Entry>) {
    let next = { ...now.current, ...p };
    // La primera vez que cambia el texto de una entrada existente se conserva cómo estaba.
    if (!kept.current && ('text' in p || 'title' in p)) { kept.current = true; next = withVersion(next, start); }
    now.current = next; setE(next); setStatus('Guardando');
    clearTimeout(timer.current); timer.current = setTimeout(flush, 500);
  }
  const last = useRef(flush);
  useEffect(() => { last.current = flush; });
  // También guarda al salir de la pantalla o dejar la app.
  useEffect(() => { const l = Lifecycle.addEventListener('change', (x) => { if (x !== 'active') last.current(); }); return () => { l.remove(); last.current(); }; }, []);

  function mark(f: Format) { const r = applyFormat(now.current.text, sel.current.start, sel.current.end, f); sel.current = { start: r.start, end: r.end }; set({ text: r.text }); setForce(sel.current); body.current?.focus(); }
  const plus = useAdd(() => now.current, set);
  function done() { if (!flush()) return; if (isNew && store.getState().entries.some((x) => x.id === e.id)) router.replace({ pathname: '/entrada', params: { id: e.id } }); else back(); }
  const known = tagsOf(state.entries).filter((t) => !e.tags.includes(t)).slice(0, 6);
  return (
    <Page head={<><Pad lit label={isNew && isBlank(e) ? 'Volver' : 'Listo'} onPress={done} style={{ paddingHorizontal: 18 }} /><Small accessibilityLiveRegion="polite" style={{ flex: 1, paddingHorizontal: 10 }}>{status}</Small>
      <IconButton icon={Type} label="Formato" onPress={() => setFormat(!format)} />{plus.button}<IconButton icon={Mic} label="Grabar nota de voz" disabled={recording || e.audios.length >= 20} onPress={() => setRecording(true)} /></>}
      bar={format && <View style={[s.row, { justifyContent: 'space-between', width: '100%', maxWidth: 340, alignSelf: 'center', paddingBottom: 6 }]}>{tools.map(([f, I]) => <IconButton key={f} icon={I} label={formatNames[f]} onPress={() => mark(f)} />)}</View>}>
      {error !== '' && <Text accessibilityRole="alert" style={{ color: area('health') }}>{error}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel="Fecha, ánimo, lugar y etiquetas" onPress={() => setMore(true)} style={[s.row, { minHeight: 44, gap: 10, alignSelf: 'flex-start' }]}><Small size={15} style={{ flexShrink: 1 }}>{[dayLabel(e.day, today) ?? formatDay(e.day, { day: 'numeric', month: 'long' }), e.mood && MOODS[e.mood - 1], e.place, e.song?.title, ...e.tags.map((t) => `#${t}`)].filter(Boolean).join(' · ')}</Small><SlidersHorizontal size={16} strokeWidth={1.6} color={c.ink3} /></Pressable>
      {e.photos.length > 0 && <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -18 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>{e.photos.map((p, i) => <View key={p} style={{ width: 148, height: 148 }}><Photo id={p} label={`Foto ${i + 1}`} style={{ width: '100%', height: '100%', borderRadius: 18 }} /><View style={{ position: 'absolute', right: 2, bottom: 2, flexDirection: 'row', backgroundColor: '#0A0D0CB8', borderRadius: 22 }}>{i > 0 && <Action icon={ChevronLeft} label={`Mover foto ${i + 1} antes`} onPress={() => { const l = [...now.current.photos]; [l[i - 1], l[i]] = [l[i]!, l[i - 1]!]; set({ photos: l }); }} />}<Action icon={X} label={`Quitar foto ${i + 1}`} onPress={() => { const old = now.current.photos; set({ photos: old.filter((x) => x !== p) }); toast('Foto quitada', () => set({ photos: old })); }} /></View></View>)}</ScrollView>}
      <TextInput autoFocus={touch?.field === 'title'} selection={aim} onSelectionChange={() => { if (aim) setAim(undefined); }} accessibilityLabel="Título" placeholder="Título" placeholderTextColor={c.ink3} value={e.title} maxLength={120} onChangeText={(title) => set({ title })} style={{ color: c.ink, fontFamily: book(), fontSize: 34, letterSpacing: -0.6, minHeight: 50, padding: 0 }} />
      {recording && <Recorder onClose={() => setRecording(false)} onClip={(x) => set({ audios: [...now.current.audios, x] })} />}
      <TextInput ref={body} multiline scrollEnabled={false} autoFocus={isNew || touch?.field === 'text'} accessibilityLabel="Texto" placeholder="Empieza a escribir…" placeholderTextColor={c.ink3} value={e.text} maxLength={50000} selection={force} onSelectionChange={(x) => { sel.current = x.nativeEvent.selection; if (force) setForce(undefined); }} onChangeText={(text) => set({ text })} style={{ color: c.ink, fontFamily: book(), fontSize: 20.5, lineHeight: 33, minHeight: e.files.length || e.audios.length ? 150 : 320, padding: 0, textAlignVertical: 'top' }} />
      <Docs files={e.files} onRemove={(id) => { const old = now.current.files; set({ files: old.filter((x) => x.id !== id) }); toast('Archivo quitado', () => set({ files: old })); }} />
      {e.audios.map((a) => <Clip key={a.id} {...a} onRemove={() => { const old = now.current.audios; set({ audios: old.filter((x) => x.id !== a.id) }); toast('Audio quitado', () => set({ audios: old })); }} />)}
      {plus.sheet}<Modal visible={more} animationType={still ? 'none' : 'slide'} presentationStyle="pageSheet" onRequestClose={() => setMore(false)}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.card }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 22, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
        <View style={s.row}><Title style={{ flex: 1 }}>Detalles</Title><Pad lit label="Hecho" onPress={() => setMore(false)} style={{ paddingHorizontal: 18 }} /></View>
        <Group label="¿Cómo te sentías?">{MOODS.map((m, i) => <Chip key={m} label={m} on={e.mood === i + 1} onPress={() => set({ mood: e.mood === i + 1 ? undefined : i + 1 })} />)}</Group>
        <Fold label={`Fecha: ${dayLabel(e.day, today) ?? formatDay(e.day, { day: 'numeric', month: 'long', year: 'numeric' })}`}><Calendar day={e.day} onPick={(day) => set({ day })} /></Fold>
        <View style={{ flexDirection: 'row' }}><Field label="Lugar" value={e.place ?? ''} maxLength={120} placeholder="Escríbelo tú" onChangeText={(t) => set({ place: t || undefined })} /></View>
        <View style={{ flexDirection: 'row' }}><Field label="Etiquetas, separadas por comas" value={tags} placeholder="Viajes, Familia" onChangeText={(t) => { setTags(t); set({ tags: parseTags(t) }); }} /></View>
        {known.length > 0 && <View style={s.wrap}>{known.map((t) => <Chip key={t} label={`+ ${t}`} on={false} onPress={() => { const l = [...now.current.tags, t].slice(0, 12); setTags(l.join(', ')); set({ tags: l }); }} />)}</View>}
        <View style={s.wrap}><Field label="Canción" value={e.song?.title ?? ''} maxLength={120} onChangeText={(t) => set({ song: t || e.song?.artist ? { ...e.song, title: t } : undefined })} /><Field label="Artista" value={e.song?.artist ?? ''} maxLength={120} onChangeText={(t) => set({ song: t || e.song?.title ? { title: e.song?.title ?? '', artist: t || undefined } : undefined })} /></View></ScrollView></KeyboardAvoidingView></Modal>
    </Page>
  );
}
const Action = ({ icon: I, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><I size={17} color="#fff" /></Pressable>;
