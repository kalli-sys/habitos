import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AppState as Lifecycle, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text as RNText, TextInput, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { ArrowLeft, Bold, Camera, ChevronLeft, ChevronRight, Heading, Heart, ImagePlus, Italic, List, Mic, Pause, Play, Quote, X, type LucideIcon } from 'lucide-react-native';
import { addDays, applyFormat, blocksOf, byMonth, clock, dayLabel, entryName, findEntries, formatDay, formatNames, isBlank, MAX_AUDIO_SECONDS, monthEnd, monthStart, parseTags, plainText, promptFor, tagsOf, weekday, withVersion, type Entry, type Format } from '@habitos/core';
import { Fold, MOODS } from './panels';
import { audioUri, importPhotos, photoUri, saveAudio, takePhoto, type Imported } from './photos';
import { IconButton } from './Routines';
import { store } from './storage';
import { Big, Button, Card, Chip, Field, Group, Mono, Pad, Panel, s, success, Text, useUi } from './ui';

// Listas ------------------------------------------------------------------------
export function Entries() {
  const { state, today } = useUi();
  const router = useRouter();
  const [q, setQ] = useState(''), [tag, setTag] = useState(''), [mood, setMood] = useState(0), [day, setDay] = useState(''), [skip, setSkip] = useState(0), [n, setN] = useState(30);
  const all = findEntries(state.entries, { q, tag, mood }), list = day ? all.filter((e) => e.day === day) : all, tags = tagsOf(state.entries), ask = promptFor(today, skip);
  const habits = state.habits.filter((h) => !h.archived && h.kind !== 'limit' && h.kind !== 'reduction' && h.kind !== 'abstain'), linked = habits.find((h) => h.id === state.settings.writingHabit);
  return (
    <>
      <Card><Text size={20} bold>{ask}</Text><View style={s.wrap}><Pad lit label="Responder" onPress={() => router.push({ pathname: '/escribir', params: { ask } })} style={{ paddingHorizontal: 18 }} /><Pad label="Entrada nueva" onPress={() => router.push('/escribir')} style={{ paddingHorizontal: 18 }} /><Pad label="Otra pregunta" onPress={() => setSkip(skip + 1)} style={{ paddingHorizontal: 18, borderColor: 'transparent', backgroundColor: 'transparent' }} /></View></Card>
      {state.entries.length > 0 && <View style={{ gap: 6 }}><View style={{ flexDirection: 'row' }}><Field label="Buscar en tu diario" value={q} onChangeText={setQ} returnKeyType="search" autoCorrect={false} /></View>
        <Fold label="Calendario y filtros"><View style={{ gap: 18, paddingVertical: 8 }}><Calendar has={new Set(state.entries.map((e) => e.day))} day={day} onPick={(d) => setDay(d === day ? '' : d)} />
          {tags.length > 0 && <Group label="Etiqueta">{tags.slice(0, 20).map((t) => <Chip key={t} label={t} on={t === tag} onPress={() => setTag(t === tag ? '' : t)} />)}</Group>}
          <Group label="Ánimo">{MOODS.map((m, i) => <Chip key={m} label={m} on={mood === i + 1} onPress={() => setMood(mood === i + 1 ? 0 : i + 1)} />)}</Group></View></Fold>
        {Boolean(q || tag || mood || day) && <View style={s.wrap} accessibilityLiveRegion="polite"><Text dim style={{ alignSelf: 'center' }}>{list.length} {list.length === 1 ? 'entrada' : 'entradas'}{day ? ` del ${formatDay(day, { day: 'numeric', month: 'long' })}` : ''}</Text><Pad label="Quitar filtros" onPress={() => { setQ(''); setTag(''); setMood(0); setDay(''); }} style={{ paddingHorizontal: 16 }} />{day !== '' && !list.length && <Pad label="Escribir ese día" onPress={() => router.push({ pathname: '/escribir', params: { day } })} style={{ paddingHorizontal: 16 }} />}</View>}</View>}
      <Listing entries={list.slice(0, n)} />
      {list.length > n && <Pad label="Ver anteriores" onPress={() => setN(n + 30)} />}
      {habits.length > 0 && <Fold label={linked ? `Al escribir se marca «${linked.name}»` : 'Vincular con un hábito'}><Group label="Hábito que se marca al escribir"><Chip label="Ninguno" on={!linked} onPress={() => store.setSettings({ writingHabit: undefined })} />{habits.map((h) => <Chip key={h.id} label={h.name} on={h.id === linked?.id} onPress={() => store.setSettings({ writingHabit: h.id })} />)}</Group></Fold>}
    </>
  );
}
const Month = ({ day }: { day: string }) => { const { c } = useUi(); return <Mono accessibilityRole="header" style={{ color: c.label }}>{formatDay(day, { month: 'long', year: 'numeric' }).toLocaleUpperCase('es')}</Mono>; };
const Photo = ({ id, style, label }: { id: string; style: object; label?: string }) => { const { c } = useUi(), uri = photoUri(id); return uri ? <Image source={{ uri }} style={style} resizeMode="cover" accessibilityLabel={label} /> : <View style={[style, { backgroundColor: c.raised, justifyContent: 'center', padding: 6 }]}><Text dim size={12}>No está en este dispositivo</Text></View>; };

function Listing({ entries }: { entries: Entry[] }) {
  const { c } = useUi();
  const router = useRouter();
  return <>{byMonth(entries).map((m) => <View key={m.month}><Month day={m.month} />{m.entries.map((e, i) => {
    const text = plainText(e.text), title = e.title.trim(), facts = [e.mood && MOODS[e.mood - 1], e.place, e.photos.length > 1 && `${e.photos.length} fotos`, e.audios.length > 0 && 'Audio', ...e.tags.slice(0, 2)].filter(Boolean).join(' · ');
    return (
      <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${formatDay(e.day)}: ${entryName(e)}${e.favorite ? ', favorita' : ''}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={{ flexDirection: 'row', gap: 14, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
        <View style={{ width: 44, alignItems: 'center' }}><Big size={30}>{Number(e.day.slice(8))}</Big><Mono size={11}>{formatDay(e.day, { weekday: 'short' }).replace('.', '')}</Mono>{e.favorite && <Heart size={14} color={c.glow} fill={c.glow} style={{ marginTop: 5 }} />}</View>
        <View style={{ flex: 1, gap: 3 }}>{Boolean(title || !text) && <Text bold>{entryName(e)}</Text>}{text !== '' && <Text dim={Boolean(title)} size={title ? 15 : 16} numberOfLines={2}>{text}</Text>}{facts !== '' && <Mono size={11.5}>{facts}</Mono>}</View>
        {e.photos[0] && <Photo id={e.photos[0]} style={{ width: 68, height: 68, borderRadius: 12 }} />}</Pressable>
    );
  })}</View>)}</>;
}
function Calendar({ has, day, onPick }: { has?: Set<string>; day: string; onPick: (d: string) => void }) {
  const { today, c } = useUi();
  const [month, setMonth] = useState(monthStart(day || today)), end = monthEnd(month), cell = { width: `${100 / 7}%` as const, alignItems: 'center' as const };
  return (
    <View style={{ gap: 8, maxWidth: 440, width: '100%' }}><View style={s.row}><IconButton icon={ChevronLeft} label="Mes anterior" onPress={() => setMonth(monthStart(addDays(month, -1)))} /><Text bold style={{ flex: 1, textAlign: 'center' }}>{formatDay(month, { month: 'long', year: 'numeric' })}</Text><IconButton icon={ChevronRight} label="Mes siguiente" disabled={end >= today} onPress={() => setMonth(addDays(end, 1))} /></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <View key={i} style={cell}><Mono>{d}</Mono></View>)}{Array.from({ length: weekday(month) }, (_, i) => <View key={`v${i}`} style={cell} />)}
        {Array.from({ length: Number(end.slice(8)) }, (_, i) => { const d = addDays(month, i), on = has?.has(d); return <View key={d} style={cell}><Pressable accessibilityRole="button" accessibilityLabel={`${formatDay(d)}${on ? ', con entradas' : ''}`} accessibilityState={{ selected: d === day, disabled: d > today }} disabled={d > today} onPress={() => onPick(d)} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', opacity: d > today ? 0.35 : 1, borderWidth: 2, borderColor: d === day ? c.glow : 'transparent' }}><Text size={15} bold={on} dim={!on}>{i + 1}</Text>{on && <View style={{ position: 'absolute', bottom: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: c.glow }} />}</Pressable></View>; })}</View></View>
  );
}
const Hint = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => <Card style={{ alignItems: 'center', paddingVertical: 44 }}><Big size={30} style={{ textAlign: 'center' }}>{title}</Big><Text dim style={{ textAlign: 'center' }}>{text}</Text>{children}</Card>;

export function Favorites() {
  const list = findEntries(useUi().state.entries, { favorite: true });
  return list.length ? <Listing entries={list} /> : <Hint title="TUS MOMENTOS FAVORITOS" text="Abre una entrada y toca el corazón para guardarla aquí." />;
}
export function Photos() {
  const router = useRouter(), wide = useWindowDimensions().width >= 720;
  const list = findEntries(useUi().state.entries).filter((e) => e.photos.length);
  if (!list.length) return <Hint title="TU ÁLBUM EMPIEZA AQUÍ" text="Las fotos que agregues a tus entradas aparecerán juntas, por mes."><Pad lit label="Crear una entrada" onPress={() => router.push('/escribir')} style={{ paddingHorizontal: 20 }} /></Hint>;
  return <>{byMonth(list).map((m) => <View key={m.month} style={{ gap: 8 }}><Month day={m.month} /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{m.entries.flatMap((e) => e.photos.map((p) => <Pressable key={e.id + p} accessibilityRole="button" accessibilityLabel={`${entryName(e)}, ${formatDay(e.day)}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={{ width: wide ? '19%' : '32%', aspectRatio: 1 }}><Photo id={p} style={{ width: '100%', height: '100%', borderRadius: 12 }} /></Pressable>))}</View></View>)}</>;
}
export function JournalCard() {
  const e = findEntries(useUi().state.entries)[0], router = useRouter();
  return <Panel title="Diario">{e ? <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${entryName(e)}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={{ flexDirection: 'row', gap: 12 }}>{e.photos[0] && <Photo id={e.photos[0]} style={{ width: 60, height: 60, borderRadius: 12 }} />}<View style={{ flex: 1, gap: 3 }}><Mono>{formatDay(e.day, { day: 'numeric', month: 'long' })}</Mono><Text bold numberOfLines={2}>{entryName(e)}</Text>{e.title.trim() !== '' && <Text dim size={15} numberOfLines={2}>{plainText(e.text)}</Text>}</View></Pressable> : <Text dim>Tu primera entrada aparecerá aquí.</Text>}</Panel>;
}

// Audio ---------------------------------------------------------------------------
function Clip({ id, seconds, onRemove }: { id: string; seconds: number; onRemove?: () => void }) {
  const { c } = useUi(), uri = audioUri(id), player = useAudioPlayer(uri), st = useAudioPlayerStatus(player);
  if (!uri) return <View style={s.row}><Text dim style={{ flex: 1 }}>Este audio no está en este dispositivo.</Text>{onRemove && <IconButton icon={X} label="Quitar audio" onPress={onRemove} />}</View>;
  const total = st.duration || seconds;
  async function toggle() {
    if (st.playing) { player.pause(); return; }
    // Al terminar de grabar, el sonido debe volver a salir por la bocina.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    if (st.didJustFinish || st.currentTime >= total - 0.1) await player.seekTo(0);
    player.play();
  }
  return <View style={s.row}><IconButton icon={st.playing ? Pause : Play} label={st.playing ? 'Pausar nota de voz' : 'Reproducir nota de voz'} onPress={() => void toggle()} /><View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}><View style={{ height: 6, backgroundColor: c.glow, width: `${Math.min(100, (st.currentTime / Math.max(0.1, total)) * 100)}%` }} /></View><Mono>{clock(st.playing ? st.currentTime : total)}</Mono>{onRemove && <IconButton icon={X} label="Quitar audio" onPress={onRemove} />}</View>;
}
/** Se monta al empezar a grabar: el micrófono solo está activo mientras esto es visible. */
function Recorder({ onClip, onClose }: { onClip: (c: { id: string; seconds: number }) => void; onClose: () => void }) {
  const { toast } = useUi();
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
  return <Card style={s.row}><Mic size={18} color="#FF526D" /><Mono size={16} accessibilityLabel={`Grabando, ${clock(seconds)}`} style={{ flex: 1 }}>{clock(seconds)}</Mono><Pad label="Descartar" onPress={() => void end(false)} style={{ paddingHorizontal: 14 }} /><Pad lit label="Terminar" onPress={() => void end(true)} style={{ paddingHorizontal: 14 }} /></Card>;
}

// Lectura --------------------------------------------------------------------------
function Page({ head, children }: { head: ReactNode; children: ReactNode }) {
  const { c } = useUi(), inset = useSafeAreaInsets();
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top + 8 }}><View style={[s.row, { paddingHorizontal: 12, paddingBottom: 8, width: '100%', maxWidth: 760, alignSelf: 'center' }]}>{head}</View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: 6, paddingBottom: inset.bottom + 60, gap: 18, width: '100%', maxWidth: 760, alignSelf: 'center' }}>{children}</ScrollView></KeyboardAvoidingView>;
}
const useBack = () => { const router = useRouter(); return () => (router.canGoBack() ? router.back() : router.replace('/diario')); };

export function Reader({ entry: e }: { entry: Entry }) {
  const { today, toast, c } = useUi();
  const router = useRouter(), back = useBack();
  const [shot, setShot] = useState<number | null>(null), [sure, setSure] = useState(false), near = dayLabel(e.day, today);
  const facts = ([['Ánimo', e.mood && MOODS[e.mood - 1]], ['Lugar', e.place], ['Canción', e.song && [e.song.title, e.song.artist].filter(Boolean).join(', ')], ['Etiquetas', e.tags.join(', ')]] as const).filter(([, v]) => v);
  return (
    <Page head={<><IconButton icon={ArrowLeft} label="Volver al diario" onPress={back} /><View style={{ flex: 1 }} /><Pressable accessibilityRole="button" accessibilityLabel="Favorita" accessibilityState={{ selected: e.favorite }} onPress={() => store.saveEntry({ ...e, favorite: !e.favorite })} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Heart size={21} color={e.favorite ? c.glow : c.ink2} fill={e.favorite ? c.glow : 'none'} /></Pressable><Pad lit label="Editar" onPress={() => router.push({ pathname: '/escribir', params: { id: e.id } })} style={{ paddingHorizontal: 20 }} /></>}>
      <View style={{ gap: 6 }}><Mono>{near ? `${near}, ` : ''}{formatDay(e.day, { weekday: near ? undefined : 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Mono>{e.title.trim() !== '' && <Big accessibilityRole="header" size={42}>{e.title.toLocaleUpperCase('es')}</Big>}</View>
      {e.photos.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{e.photos.map((p, i) => <Pressable key={p} accessibilityRole="button" accessibilityLabel={`Ver foto ${i + 1} de ${e.photos.length}`} onPress={() => setShot(i)} style={e.photos.length === 1 ? { width: '100%', aspectRatio: 4 / 3 } : { width: e.photos.length === 2 ? '49%' : '32%', aspectRatio: 1 }}><Photo id={p} style={{ width: '100%', height: '100%', borderRadius: 14 }} /></Pressable>)}</View>}
      {e.text.trim() !== '' && <Written text={e.text} />}
      {e.audios.map((a) => <Clip key={a.id} {...a} />)}
      {facts.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, columnGap: 28 }}>{facts.map(([k, v]) => <View key={k}><Text dim size={13.5}>{k}</Text><Text bold>{v}</Text></View>)}</View>}
      {e.versions.length > 0 && <Fold label="Versiones anteriores" count={e.versions.length}>{e.versions.map((v, i) => <View key={v.at + i} style={[s.row, { paddingVertical: 8 }]}><View style={{ flex: 1 }}><Mono>{new Date(v.at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}</Mono><Text dim numberOfLines={2}>{[v.title, plainText(v.text)].filter(Boolean).join('. ')}</Text></View><Pad label="Recuperar" onPress={() => { store.saveEntry(withVersion({ ...e, title: v.title, text: v.text }, e)); toast('Versión recuperada', () => store.saveEntry(e)); }} style={{ paddingHorizontal: 14 }} /></View>)}</Fold>}
      {sure ? <View style={{ gap: 10 }}><Text>¿Eliminar esta entrada?</Text><View style={s.wrap}><Button danger label="Sí, eliminar" onPress={() => { back(); store.removeEntry(e.id); toast('Entrada eliminada', () => store.saveEntry(e)); }} /><Button label="Cancelar" onPress={() => setSure(false)} /></View></View> : <Button danger label="Eliminar" onPress={() => setSure(true)} style={{ alignSelf: 'flex-start' }} />}
      {shot !== null && <Viewer photos={e.photos} at={shot} onClose={() => setShot(null)} />}
    </Page>
  );
}
function Written({ text }: { text: string }) {
  const { c } = useUi();
  return <View style={{ gap: 4 }}>{blocksOf(text.trim()).map((b, i) => {
    const title = b.type === 'title', body = <RNText accessibilityRole={title ? 'header' : undefined} style={{ flex: 1, color: b.type === 'quote' ? c.ink2 : c.ink, fontSize: title ? 20 : 17, lineHeight: title ? 28 : 27, fontWeight: title ? '700' : '400' }}>{b.spans.map((x, n) => <RNText key={n} style={{ fontWeight: x.bold ? '700' : undefined, fontStyle: x.italic ? 'italic' : undefined }}>{x.text}</RNText>)}</RNText>;
    return b.type === 'item' ? <View key={i} style={{ flexDirection: 'row' }}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.glow, marginTop: 11, marginHorizontal: 7 }} />{body}</View> : b.type === 'quote' ? <View key={i} style={{ flexDirection: 'row', borderLeftWidth: 3, borderColor: c.glow, paddingLeft: 13, marginVertical: 4 }}>{body}</View> : <View key={i} style={{ flexDirection: 'row' }}>{body}</View>;
  })}</View>;
}
function Viewer({ photos, at, onClose }: { photos: string[]; at: number; onClose: () => void }) {
  const { width, height } = useWindowDimensions(), inset = useSafeAreaInsets(), { still } = useUi();
  const [n, setN] = useState(at);
  return (
    <Modal visible animationType={still ? 'none' : 'fade'} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}><View style={{ flex: 1, backgroundColor: '#05070D' }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: at * width, y: 0 }} scrollEventThrottle={64} onScroll={(e) => setN(Math.round(e.nativeEvent.contentOffset.x / width))}>{photos.map((p, i) => { const uri = photoUri(p); return <ScrollView key={p} style={{ width, height }} contentContainerStyle={{ width, height }} maximumZoomScale={4} minimumZoomScale={1}>{uri && <Image source={{ uri }} accessibilityLabel={`Foto ${i + 1} de ${photos.length}`} resizeMode="contain" style={{ width, height }} />}</ScrollView>; })}</ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', right: 16, top: inset.top + 12, width: 44, height: 44, borderRadius: 22, backgroundColor: '#1C2233', alignItems: 'center', justifyContent: 'center' }}><X size={20} color="#fff" /></Pressable>
      {photos.length > 1 && <Mono style={{ position: 'absolute', bottom: inset.bottom + 20, alignSelf: 'center', color: '#fff' }}>{n + 1}/{photos.length}</Mono>}
    </View></Modal>
  );
}

// Escritura ---------------------------------------------------------------------------
const tools: [Format, LucideIcon][] = [['title', Heading], ['bold', Bold], ['italic', Italic], ['item', List], ['quote', Quote]];

export function EntryEditor({ start, isNew }: { start: Entry; isNew: boolean }) {
  const { state, today, c, toast } = useUi();
  const router = useRouter(), back = useBack();
  const [e, setE] = useState(start), [tags, setTags] = useState(start.tags.join(', ')), [status, setStatus] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [recording, setRecording] = useState(false);
  const [force, setForce] = useState<{ start: number; end: number } | undefined>(undefined), sel = useRef({ start: start.text.length, end: start.text.length }), body = useRef<ComponentRef<typeof TextInput>>(null);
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
  async function add(get: () => Promise<Imported[] | null>) {
    setBusy(true);
    try {
      const got = await get();
      if (!got) toast('Sin permiso para usar la cámara. Puedes darlo en los ajustes de tu dispositivo.');
      else if (got.length) { set({ photos: [...now.current.photos, ...got.map((x) => x.id)].slice(0, 40) }); success(); }
    } catch { toast('No se pudo agregar la foto. Revisa el espacio de tu dispositivo.'); }
    setBusy(false);
  }
  function done() { if (!flush()) return; if (isNew && store.getState().entries.some((x) => x.id === e.id)) router.replace({ pathname: '/entrada', params: { id: e.id } }); else back(); }
  const known = tagsOf(state.entries).filter((t) => !e.tags.includes(t)).slice(0, 6), full = e.photos.length >= 40;
  return (
    <Page head={<><Pad label={isNew && isBlank(e) ? 'Volver' : 'Listo'} onPress={done} style={{ paddingHorizontal: 18 }} /><View style={{ flex: 1 }} /><Mono accessibilityLiveRegion="polite">{status}</Mono></>}>
      {error !== '' && <Text accessibilityRole="alert" style={{ color: '#FF6F86' }}>{error}</Text>}
      <TextInput accessibilityLabel="Título" placeholder="Título" placeholderTextColor={c.ink3} value={e.title} maxLength={120} onChangeText={(title) => set({ title })} style={{ color: c.ink, fontFamily: 'BigShoulders_800ExtraBold', fontSize: 36, minHeight: 48, padding: 0 }} />
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>{tools.map(([f, I]) => <IconButton key={f} icon={I} label={formatNames[f]} onPress={() => mark(f)} />)}
        <IconButton icon={ImagePlus} label="Agregar fotos" disabled={busy || full} onPress={() => void add(() => importPhotos(Math.min(12, 40 - e.photos.length)))} /><IconButton icon={Camera} label="Tomar foto" disabled={busy || full} onPress={() => void add(takePhoto)} /><IconButton icon={Mic} label="Grabar nota de voz" disabled={recording || e.audios.length >= 20} onPress={() => setRecording(true)} /></ScrollView>
      {recording && <Recorder onClose={() => setRecording(false)} onClip={(x) => set({ audios: [...now.current.audios, x] })} />}
      <TextInput ref={body} multiline scrollEnabled={false} autoFocus={isNew} accessibilityLabel="Texto" placeholder="Escribe lo que quieras recordar" placeholderTextColor={c.ink3} value={e.text} maxLength={50000} selection={force} onSelectionChange={(x) => { sel.current = x.nativeEvent.selection; if (force) setForce(undefined); }} onChangeText={(text) => set({ text })} style={{ color: c.ink, fontSize: 17, lineHeight: 26, minHeight: 180, padding: 0, textAlignVertical: 'top' }} />
      {e.photos.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{e.photos.map((p, i) => <View key={p} style={{ width: '31.5%', aspectRatio: 1 }}><Photo id={p} label={`Foto ${i + 1}`} style={{ width: '100%', height: '100%', borderRadius: 14 }} /><View style={{ position: 'absolute', right: 2, bottom: 2, flexDirection: 'row', backgroundColor: '#090B12B8', borderRadius: 22 }}>{i > 0 && <Small icon={ChevronLeft} label={`Mover foto ${i + 1} antes`} onPress={() => { const l = [...now.current.photos]; [l[i - 1], l[i]] = [l[i]!, l[i - 1]!]; set({ photos: l }); }} />}<Small icon={X} label={`Quitar foto ${i + 1}`} onPress={() => { const old = now.current.photos; set({ photos: old.filter((x) => x !== p) }); toast('Foto quitada', () => set({ photos: old })); }} /></View></View>)}</View>}
      {e.audios.map((a) => <Clip key={a.id} {...a} onRemove={() => { const old = now.current.audios; set({ audios: old.filter((x) => x.id !== a.id) }); toast('Audio quitado', () => set({ audios: old })); }} />)}
      <Panel title="Detalles"><Group label="¿Cómo te sentías?">{MOODS.map((m, i) => <Chip key={m} label={m} on={e.mood === i + 1} onPress={() => set({ mood: e.mood === i + 1 ? undefined : i + 1 })} />)}</Group>
        <Fold label={`Fecha: ${dayLabel(e.day, today) ?? formatDay(e.day, { day: 'numeric', month: 'long', year: 'numeric' })}`}><Calendar day={e.day} onPick={(day) => set({ day })} /></Fold>
        <View style={{ flexDirection: 'row' }}><Field label="Lugar" value={e.place ?? ''} maxLength={120} placeholder="Escríbelo tú" onChangeText={(t) => set({ place: t || undefined })} /></View>
        <View style={{ flexDirection: 'row' }}><Field label="Etiquetas, separadas por comas" value={tags} placeholder="Viajes, Familia" onChangeText={(t) => { setTags(t); set({ tags: parseTags(t) }); }} /></View>
        {known.length > 0 && <View style={s.wrap}>{known.map((t) => <Chip key={t} label={`+ ${t}`} on={false} onPress={() => { const l = [...now.current.tags, t].slice(0, 12); setTags(l.join(', ')); set({ tags: l }); }} />)}</View>}
        <View style={s.wrap}><Field label="Canción" value={e.song?.title ?? ''} maxLength={120} onChangeText={(t) => set({ song: t || e.song?.artist ? { ...e.song, title: t } : undefined })} /><Field label="Artista" value={e.song?.artist ?? ''} maxLength={120} onChangeText={(t) => set({ song: t || e.song?.title ? { title: e.song?.title ?? '', artist: t || undefined } : undefined })} /></View></Panel>
    </Page>
  );
}
const Small = ({ icon: I, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><I size={17} color="#fff" /></Pressable>;
