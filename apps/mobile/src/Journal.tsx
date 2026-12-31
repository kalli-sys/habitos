import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, Text as RNText, TextInput, useWindowDimensions, View, type TextProps, type TextStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { ChevronLeft, ChevronRight, FileText, Heart, LayoutGrid, List, Lock, Mic, Paperclip, Pause, PenLine, Play, Plus, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react-native';
import { addDays, byMonth, clock, entryName, findEntries, formatDay, MAX_AUDIO_SECONDS, monthEnd, monthStart, newEntry, plainText, promptFor, shownEntries, tagsOf, weekday, type Entry, type Notebook } from '@habitos/core';
import { Leaf } from './Ink';
import { BookCover, NotebookSheet } from './Notebooks';
import { PinLock, usePrivate } from './Pin';
import { Pages } from './Pages';
import { capital, MOODS } from './panels';
import { audioUri, importPhotos, photoUri, saveAudio, useArrivals } from './photos';
import { IconButton } from './Routines';
import { prefs, randomUUID, store } from './storage';
import { Card, Chip, Group, Small, Pad, Panel, s, Text, useUi, Title, typeface } from './ui';

/** El cuaderno que se estaba viendo, para volver a él después de abrir una entrada. */
let lastBook = '';
// Listas ------------------------------------------------------------------------
export function Entries() {
  const { state, today, c } = useUi();
  const router = useRouter();
  const [q, setQ] = useState(''), [tag, setTag] = useState(''), [mood, setMood] = useState(0), [day, setDay] = useState(''), [skip, setSkip] = useState(0), [find, setFind] = useState(false), [compact, setCompact] = useState(() => prefs.get('diario') === 'lista');
  const [book, setBook] = useState(lastBook), [form, setForm] = useState<{ n: Notebook | null } | null>(null), own = state.notebooks.find((n) => n.id === book), look = (id: string) => { lastBook = id; setBook(id); };
  const shut = !usePrivate() && Boolean(own?.hidden), base = own ? state.entries.filter((e) => e.notebook === own.id) : shownEntries(state);
  const all = findEntries(base, { q, tag, mood, notebook: own?.id }), list = day ? all.filter((e) => e.day === day) : all, tags = tagsOf(base), ask = promptFor(today, skip);
  const clear = () => { setQ(''); setTag(''); setMood(0); setDay(''); };
  return (
    <View style={{ gap: 14, width: '100%', maxWidth: 680, alignSelf: 'center' }}>
      {!shut && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6, paddingRight: 14, borderRadius: 22, boxShadow: c.panel, backgroundColor: c.card }}><Pressable accessibilityRole="button" accessibilityLabel={`Responder: ${ask}`} onPress={() => router.push({ pathname: '/escribir', params: { ask, book: own?.id } })} style={({ pressed }) => ({ flex: 1, gap: 4, paddingVertical: 12, paddingLeft: 19, paddingRight: 4, opacity: pressed ? 0.6 : 1 })}><Serif size={21}>{ask}</Serif><Small>Toca para responder</Small></Pressable><IconButton icon={RefreshCw} label="Otra pregunta" onPress={() => setSkip(skip + 1)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Entrada nueva" onPress={() => router.push({ pathname: '/escribir', params: { book: own?.id } })} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? `${c.ink}2A` : `${c.ink}1A` })}><PenLine size={18} strokeWidth={1.7} color={c.ink} /></Pressable></View>}
      {state.notebooks.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -20, marginVertical: -10 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 10 }}><Chip label="Todo" on={!own} onPress={() => look('')} />{state.notebooks.map((n) => <Chip key={n.id} label={n.name} on={n.id === own?.id} onPress={() => look(n.id === own?.id ? '' : n.id)}><RNText style={{ fontSize: 16 }}>{n.icon}</RNText><Text size={15} style={n.id === own?.id && { color: c.onPill }}>{n.name}</Text>{n.hidden && <Lock size={13} strokeWidth={2} color={c.ink3} />}</Chip>)}<Chip label="Nuevo cuaderno" on={false} onPress={() => setForm({ n: null })}><Plus size={17} strokeWidth={1.7} color={c.ink2} /></Chip></ScrollView>}
      {own && !shut && <BookCover n={own}><Text style={{ color: '#FBF8F0', opacity: 0.86, paddingBottom: 11 }} size={14}>{base.length} {base.length === 1 ? 'entrada' : 'entradas'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Cambiar" onPress={() => setForm({ n: own })} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 15, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.17)' }}><Text size={15} style={{ color: '#FBF8F0' }}>Cambiar</Text></Pressable></BookCover>}
      {shut && own && <PinLock key={own.id} name={own.name} />}
      {state.entries.length > 0 && !shut && <View style={[s.row, { gap: 4, marginRight: -10 }]}><View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44, borderRadius: 22, paddingLeft: 14, backgroundColor: c.sunk, boxShadow: c.well }}><Search size={17} strokeWidth={1.7} color={c.ink3} /><TextInput accessibilityLabel="Buscar en tu diario" placeholder="Buscar" placeholderTextColor={c.ink3} value={q} onChangeText={setQ} returnKeyType="search" autoCorrect={false} clearButtonMode="while-editing" style={{ flex: 1, minHeight: 44, minWidth: 0, paddingVertical: 8, paddingRight: 14, color: c.ink, ...typeface({ fontSize: 16 }) }} /></View><IconButton icon={SlidersHorizontal} label={find ? 'Cerrar filtros' : 'Filtrar'} onPress={() => setFind(!find)} /><IconButton icon={compact ? LayoutGrid : List} label={compact ? 'Ver como tarjetas' : 'Ver como lista'} onPress={() => { prefs.set('diario', compact ? '' : 'lista'); setCompact(!compact); }} /></View>}
      {find && !shut && <View style={{ gap: 18, paddingBottom: 6 }}>
        {!state.notebooks.length && <Group label="Cuadernos"><Chip label="Nuevo cuaderno" on={false} onPress={() => setForm({ n: null })} /></Group>}
        <Calendar has={new Set(base.map((e) => e.day))} day={day} onPick={(d) => setDay(d === day ? '' : d)} />
        {tags.length > 0 && <Group label="Etiqueta">{tags.slice(0, 20).map((t) => <Chip key={t} label={t} on={t === tag} onPress={() => setTag(t === tag ? '' : t)} />)}</Group>}
        <Group label="Ánimo">{MOODS.map((m, i) => <Chip key={m} label={m} on={mood === i + 1} onPress={() => setMood(mood === i + 1 ? 0 : i + 1)} />)}</Group></View>}
      {!shut && Boolean(q || tag || mood || day) && <View style={s.wrap} accessibilityLiveRegion="polite"><Text dim style={{ alignSelf: 'center' }}>{list.length} {list.length === 1 ? 'entrada' : 'entradas'}{day ? ` del ${formatDay(day, { day: 'numeric', month: 'long' })}` : ''}</Text><Pad label="Quitar filtros" onPress={clear} style={{ paddingHorizontal: 16 }} />{day !== '' && !list.length && <Pad label="Escribir ese día" onPress={() => router.push({ pathname: '/escribir', params: { day } })} style={{ paddingHorizontal: 16 }} />}</View>}
      {shut ? null : state.entries.length ? <Listing compact={compact} entries={list} filter={`${own?.id ?? ''}|${q}|${tag}|${mood}|${day}`} /> : <Text dim>Lo que escribas aparecerá aquí, con sus fotos.</Text>}
      {form && <NotebookSheet notebook={form.n} onSaved={look} onClose={() => setForm(null)} />}
    </View>
  );
}
/** Letra de los textos del diario. */
export const book = (o: { bold?: boolean; italic?: boolean } = {}): TextStyle => ({ ...typeface({ fontWeight: o.bold ? '600' : '400' }), fontStyle: o.italic ? 'italic' : 'normal' });
export function Serif({ size = 24, style, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText {...p} style={[{ color: c.ink, ...book(), fontSize: size, lineHeight: size * 1.18, letterSpacing: -size * 0.014 }, style]} />;
}
/** Hasta tres fotos a la vista: la primera, grande. */
export function Mosaic({ photos, ratio, render }: { photos: string[]; ratio: number; render: (id: string, i: number, more: number) => ReactNode }) {
  const [a, b, d] = photos;
  if (!a) return null;
  return <View style={{ flexDirection: 'row', gap: 2, aspectRatio: ratio }}><View style={{ flex: d ? 1.7 : 1.6 }}>{render(a, 0, 0)}</View>{b && <View style={{ flex: 1, gap: 2 }}><View style={{ flex: 1 }}>{render(b, 1, 0)}</View>{d && <View style={{ flex: 1 }}>{render(d, 2, photos.length - 3)}</View>}</View>}</View>;
}
export const More = ({ n }: { n: number }) => (n > 0 ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#00000073' }}><Text bold size={20} style={{ color: '#fff' }}>+{n}</Text></View> : null);
export const cover = { width: '100%', height: '100%' } as const;
const Month = ({ day }: { day: string }) => <Small accessibilityRole="header">{capital(formatDay(day, { month: 'long', year: 'numeric' }))}</Small>;
export const Photo = ({ id, style, label }: { id: string; style: object; label?: string }) => { const { c } = useUi(); useArrivals(); const uri = photoUri(id); return uri ? <Image source={{ uri }} style={style} resizeMode="cover" accessibilityLabel={label} /> : <View style={[style, { backgroundColor: c.raised, justifyContent: 'center', padding: 6 }]}><Text dim size={12}>No está en este dispositivo</Text></View>; };

function Listing({ entries, filter, compact }: { entries: Entry[]; filter?: string; compact?: boolean }) {
  const { c } = useUi();
  const router = useRouter();
  return <Pages items={entries} label="entradas" filter={filter} gap={18}>{(shown) => byMonth(shown).map((m) => <View key={m.month} style={{ gap: 14, width: '100%', maxWidth: 680, alignSelf: 'center' }}><Month day={m.month} />{m.entries.map((e) => {
    const text = plainText(e.text), title = e.title.trim();
    if (compact) return <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${formatDay(e.day)}: ${entryName(e)}${e.favorite ? ', favorita' : ''}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, marginVertical: -7, marginHorizontal: -10, paddingHorizontal: 10, borderRadius: 12, backgroundColor: pressed ? `${c.ink}10` : 'transparent' })}><View style={{ width: 26, alignItems: 'center' }}>{e.icon ? <RNText style={{ fontSize: 20 }}>{e.icon}</RNText> : <FileText size={18} strokeWidth={1.5} color={c.ink3} />}</View><Text bold numberOfLines={1} style={{ flex: 1 }}>{entryName(e)}</Text>{e.favorite && <Heart size={14} color={c.fav} fill={c.fav} />}<Small>{formatDay(e.day, { weekday: 'short', day: 'numeric' })}</Small></Pressable>;
    return (
      <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${formatDay(e.day)}: ${entryName(e)}${e.favorite ? ', favorita' : ''}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={({ pressed }) => ({ borderRadius: 24, overflow: 'hidden', boxShadow: c.panel, backgroundColor: pressed ? c.raised : c.card })}>
        <Mosaic photos={e.photos} ratio={1.6} render={(id, _, more) => <><Photo id={id} style={cover} /><More n={more} /></>} />
        {!e.photos.length && e.pages[0] && <Leaf page={e.pages[0]} top />}
        <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16, gap: 7 }}>{Boolean(e.icon || title || !text) && <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>{e.icon && <RNText style={{ fontSize: 20 }}>{e.icon}</RNText>}{Boolean(title || !text) && <Serif size={23} style={{ flex: 1 }}>{title || entryName(e)}</Serif>}</View>}{text !== '' && (title ? <Text dim numberOfLines={2} style={{ lineHeight: 24 }}>{text}</Text> : <Serif size={21} numberOfLines={4} style={{ lineHeight: 29 }}>{text}</Serif>)}
          <View style={[s.row, { gap: 10, marginTop: 5 }]}><Small style={{ flex: 1 }}>{capital(formatDay(e.day, { weekday: 'long', day: 'numeric' }))}{e.place ? `, ${e.place}` : ''}</Small>{e.files.length > 0 && <Paperclip size={15} strokeWidth={1.6} color={c.ink3} />}{e.audios.length > 0 && <Mic size={15} strokeWidth={1.6} color={c.ink3} />}{e.favorite && <Heart size={15} color={c.fav} fill={c.fav} />}</View></View></Pressable>
    );
  })}</View>)}</Pages>;
}
export function Calendar({ has, day, onPick }: { has?: Set<string>; day: string; onPick: (d: string) => void }) {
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
  const list = findEntries(shownEntries(useUi().state), { favorite: true });
  return list.length ? <Listing entries={list} /> : <Hint title="Tus momentos favoritos" text="Abre una entrada y toca el corazón para guardarla aquí." />;
}
export function Photos() {
  const router = useRouter(), wide = useWindowDimensions().width >= 720;
  const { state, today, toast } = useUi(), [busy, setBusy] = useState(false);
  /** Las fotos elegidas quedan juntas en una entrada de hoy, sin tener que escribir. */
  async function add() {
    setBusy(true);
    try { const photos = (await importPhotos(40)).map((x) => x.id); if (photos.length) { const e = newEntry(randomUUID(), today, { photos }); store.saveEntry(e); toast(photos.length === 1 ? 'Foto agregada' : `${photos.length} fotos agregadas`, () => store.removeEntry(e.id)); } } catch { toast('No se pudieron agregar las fotos'); }
    setBusy(false);
  }
  const button = <Pad lit label={busy ? 'Agregando…' : 'Agregar de mi galería'} disabled={busy} onPress={() => void add()} style={{ paddingHorizontal: 20, alignSelf: 'flex-start' }} />;
  const list = findEntries(shownEntries(state)).filter((e) => e.photos.length);
  if (!list.length) return <Hint title="Tu álbum empieza aquí" text="Elige fotos de tu galería, o agrégalas al escribir una entrada. Aparecerán juntas, por mes.">{button}<Pad label="Crear una entrada" onPress={() => router.push('/escribir')} style={{ paddingHorizontal: 20 }} /></Hint>;
  const all = list.flatMap((e) => e.photos.map((p) => ({ ...e, photos: [p] })));
  return <>{button}<Pages items={all} label="fotografías" gap={18}>{(shown) => byMonth(shown).map((m) => <View key={m.month} style={{ gap: 8 }}><Month day={m.month} /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, borderRadius: 20, overflow: 'hidden' }}>{m.entries.flatMap((e) => e.photos.map((p) => <Pressable key={e.id + p} accessibilityRole="button" accessibilityLabel={`${entryName(e)}, ${formatDay(e.day)}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={{ width: wide ? '19.6%' : '32.8%', aspectRatio: 1 }}><Photo id={p} style={cover} /></Pressable>))}</View></View>)}</Pages></>;
}
export function JournalCard() {
  const e = findEntries(shownEntries(useUi().state))[0], router = useRouter();
  return <Panel title="Diario">{e ? <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${entryName(e)}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={{ flexDirection: 'row', gap: 12 }}>{e.photos[0] && <Photo id={e.photos[0]} style={{ width: 60, height: 60, borderRadius: 12 }} />}<View style={{ flex: 1, gap: 3 }}><Small>{formatDay(e.day, { day: 'numeric', month: 'long' })}</Small><Text bold numberOfLines={2}>{entryName(e)}</Text>{e.title.trim() !== '' && <Text dim size={15} numberOfLines={2}>{plainText(e.text)}</Text>}</View></Pressable> : <Text dim>Tu primera entrada aparecerá aquí.</Text>}</Panel>;
}

// Audio ---------------------------------------------------------------------------
export function Clip({ id, seconds, onRemove }: { id: string; seconds: number; onRemove?: () => void }) {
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
    <View style={[s.row, { gap: 8 }]}><View style={[s.row, { flex: 1, minHeight: 60, borderRadius: 30, boxShadow: c.panel, backgroundColor: c.card, paddingLeft: 8, paddingRight: 18, gap: 14 }]}><Pressable accessibilityRole="button" accessibilityLabel={st.playing ? 'Pausar nota de voz' : 'Reproducir nota de voz'} onPress={() => void toggle()} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.pill }}><I size={18} strokeWidth={1} color={c.onPill} fill={c.onPill} /></Pressable>
      <View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: c.track }}><View style={{ height: 2, borderRadius: 1, backgroundColor: c.ink, width: `${Math.min(100, (st.currentTime / Math.max(0.1, total)) * 100)}%` }} /></View><Small>{clock(st.playing ? st.currentTime : total)}</Small></View>{onRemove && <IconButton icon={X} label="Quitar audio" onPress={onRemove} />}</View>
  );
}
/** Se monta al empezar a grabar: el micrófono solo está activo mientras esto es visible. */
export function Recorder({ onClip, onClose }: { onClip: (c: { id: string; seconds: number }) => void; onClose: () => void }) {
  const { toast, c } = useUi();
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
  return <Card style={s.row}><Mic size={18} color={c.bad} /><Small size={16} accessibilityLabel={`Grabando, ${clock(seconds)}`} style={{ flex: 1 }}>{clock(seconds)}</Small><Pad label="Descartar" onPress={() => void end(false)} style={{ paddingHorizontal: 14 }} /><Pad lit label="Terminar" onPress={() => void end(true)} style={{ paddingHorizontal: 14 }} /></Card>;
}
export function Viewer({ photos, at, onClose }: { photos: string[]; at: number; onClose: () => void }) {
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
