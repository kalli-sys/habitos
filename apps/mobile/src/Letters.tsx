import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Mail, MailOpen, X } from 'lucide-react-native';
import { addDays, formatDay, friendNoteEntry, letterDates, letterEntry, letterEntryId, letterState, lettersOf, noteDay, notesIn, opensAt, readyLetters, waitText, type Entry, type FriendNote, type Letter } from '@habitos/core';
import { friendLink } from './cloud';
import { DateField } from './DateField';
import { useFriends } from './Friends';
import { Pages } from './Pages';
import { Sheet } from './Sheet';
import { prefs, randomUUID, store } from './storage';
import { Button, Card, Chip, fade, Label, Pad, s, success, tap, Text, Title, typeface, useUi } from './ui';

const long = (d: string) => formatDay(d, { day: 'numeric', month: 'long', year: 'numeric' });
interface Draft { title: string; text: string; opens: string }
/** El borrador se queda en este dispositivo hasta sellar la carta. */
const draft = {
  get(): Draft | null { try { return JSON.parse(prefs.get('carta') || 'null') as Draft | null; } catch { return null; } },
  set(d: Draft | null) { prefs.set('carta', d ? JSON.stringify(d) : ''); },
};
function Envelope({ width = 72 }: { width?: number }) {
  const { c } = useUi();
  return <Svg width={width} height={width * 0.7} viewBox="0 0 120 84" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Rect x="1" y="1" width="118" height="82" rx="10" fill={c.sunk} stroke={c.ink3} strokeWidth="2" /><Path d="M3 6l57 42L117 6" fill="none" stroke={c.ink3} strokeWidth="2" /><Circle cx="60" cy="47" r="9" fill={c.lime} /></Svg>;
}

/** `to` vacío es para uno mismo; si no, el identificador de un amigo. */
export function LetterForm({ opens, to: first = '' }: { opens?: string; to?: string }) {
  const { today, c, toast } = useUi(), router = useRouter(), dates = letterDates(today), { friends, link } = useFriends();
  const [d, setD] = useState<Draft>(() => { const old = draft.get(); return { title: old?.title ?? '', text: old?.text ?? '', opens: opens ?? (old && old.opens > today ? old.opens : dates[2]!.day) }; }), [error, setError] = useState('');
  const [to, setTo] = useState(first), [now, setNow] = useState(first !== ''), [busy, setBusy] = useState(false), [id] = useState(randomUUID), friend = friends.find((f) => f.id === to), soon = Boolean(friend) && now;
  const set = (p: Partial<Draft>) => { const next = { ...d, ...p }; setD(next); setError(''); draft.set(next.title.trim() || next.text.trim() ? next : null); };
  const aim = (x: string) => { tap(); setTo(x); setError(''); if (x && !to) setNow(true); };
  async function seal() {
    try {
      if (friend) { setBusy(true); await friendLink.send({ id, to: friend.id, title: d.title, text: d.text, opens: soon ? undefined : opensAt(d.opens) }); draft.set(null); success(); toast(soon ? `Nota enviada a ${friend.name}` : `Nota enviada. ${friend.name} la podrá abrir el ${long(d.opens)}`); router.back(); return; }
      const old = store.getState(); store.sealLetter({ id: randomUUID(), ...d }); draft.set(null); success(); toast(`Carta sellada. Se abre el ${long(d.opens)}`, () => { draft.set(d); store.replace(old); }); router.back();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  const box = { borderRadius: 14, backgroundColor: c.sunk, boxShadow: c.well, color: c.ink, paddingHorizontal: 16, paddingVertical: 13 };
  return (
    <View style={{ gap: 18 }}>
      {friends.length > 0 && <View style={{ gap: 10 }}><Text dim size={14}>Para</Text><View style={s.wrap}><Chip label="Mi yo del futuro" on={!friend} onPress={() => aim('')} /></View><Pages items={friends} label="amigos">{(shown) => <View style={s.wrap}>{shown.map((f) => <Chip key={f.id} label={f.name} on={to === f.id} onPress={() => aim(f.id)} />)}</View>}</Pages></View>}
      {!friends.length && link && <Text dim size={15}>También puedes escribirle a un amigo. Se agregan en Ajustes.</Text>}
      <TextInput accessibilityLabel="Título (opcional)" placeholder="Título (opcional)" placeholderTextColor={c.ink3} value={d.title} maxLength={120} onChangeText={(title) => set({ title })} style={{ ...box, minHeight: 50, ...typeface({ fontSize: 18 }) }} />
      <TextInput multiline accessibilityLabel={friend ? 'Tu nota' : 'Tu carta'} placeholder={friend ? `¿Qué le quieres decir a ${friend.name}?` : '¿Cómo estás hoy?\n¿Qué esperas que haya pasado cuando leas esto?'} placeholderTextColor={c.ink3} value={d.text} maxLength={50_000} onChangeText={(text) => set({ text })} style={{ ...box, minHeight: 220, textAlignVertical: 'top', ...typeface({ fontSize: 18, lineHeight: 27 }) }} />
      <View style={{ gap: 10 }}><Text dim size={14}>{friend ? 'La puede abrir' : 'Se abre'}</Text><View style={s.wrap}>{friend && <Chip label="Al recibirla" on={now} onPress={() => { tap(); setNow(true); }} />}{dates.map((x) => <Chip key={x.day} label={x.label} on={!soon && d.opens === x.day} onPress={() => { tap(); setNow(false); set({ opens: x.day }); }} />)}</View></View>
      <DateField label="Otra fecha" value={d.opens} min={addDays(today, 1)} onChange={(day) => { setNow(false); set({ opens: day }); }} />
      {error !== '' && <Text accessibilityRole="alert" style={{ color: c.bad }}>{error}</Text>}
      <Button label={friend ? (busy ? 'Enviando…' : 'Enviar nota') : 'Sellar carta'} color={c.glow} disabled={busy || !d.text.trim() || (!soon && d.opens <= today)} onPress={() => void seal()} />
      <Text dim size={14.5}>{friend ? (soon ? 'Solo esa persona la podrá leer.' : 'Solo esa persona la podrá leer. Hasta ese día sabrá que tiene una nota tuya, pero no qué dice. Puedes retirarla antes de que la abra.') : 'Una vez sellada no podrás leerla ni cambiarla hasta ese día. Tampoco pasa a Obsidian.'}</Text>
    </View>
  );
}

/** Una carta o nota a pantalla completa: primero el sobre y luego el papel. */
function Paper({ head, lead, meta, title, text, onOpen, error, entry, done, extra, onClose }: { head: string; lead: string; meta: string; title: string; text: string | null; onOpen: () => void; error?: string; entry: Entry; done: string; extra?: ReactNode; onClose: () => void }) {
  const { state, c, still } = useUi(), router = useRouter(), inset = useSafeAreaInsets(), open = text !== null, [y] = useState(() => new Animated.Value(open || still ? 1 : 0)), kept = state.entries.some((e) => e.id === entry.id);
  useEffect(() => { if (open && !still) Animated.spring(y, { toValue: 1, bounciness: 3, speed: 5, useNativeDriver: false }).start(); }, [open, still, y]);
  return (
    <Modal visible animationType={still ? 'none' : 'fade'} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent>
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, paddingTop: inset.top + 74, paddingBottom: inset.bottom + 40 }, fade(c.top, c.bg, 70)]}>
        {open ? <Animated.View style={{ width: '100%', maxWidth: 620, opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }}><Card style={{ gap: 18, padding: 26 }}><Text dim size={14.5}>{meta}</Text>{title !== '' && <Title size={32}>{title}</Title>}<Text selectable size={18.5} style={{ lineHeight: 30 }}>{text}</Text>
          <View style={s.wrap}><Pad lit={!kept} label={kept ? 'Ver en el diario' : 'Guardar en el diario'} onPress={() => { if (kept) { onClose(); router.push({ pathname: '/entrada', params: { id: entry.id } }); } else { store.saveEntry(entry); success(); } }} style={{ paddingHorizontal: 20 }} />{extra}</View>{kept && <Text accessibilityLiveRegion="polite" dim size={14.5}>{done}</Text>}{error !== undefined && error !== '' && <Text accessibilityRole="alert" style={{ color: c.bad }}>{error}</Text>}</Card></Animated.View>
          : <Pressable accessibilityRole="button" accessibilityLabel={`${head}. Abrir`} onPress={onOpen} style={{ alignItems: 'center', gap: 12 }}><Envelope width={240} /><Title size={32} style={{ marginTop: 18, textAlign: 'center' }}>{head}</Title><Text dim style={{ textAlign: 'center', maxWidth: 300 }}>{lead}</Text>{error !== undefined && error !== '' && <Text accessibilityRole="alert" style={{ color: c.bad, textAlign: 'center' }}>{error}</Text>}<View style={[{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 26, borderRadius: 24, marginTop: 10, backgroundColor: c.pill }, fade(c.key1, c.key2)]}><Text bold style={{ color: c.onPill }}>Abrir</Text></View></Pressable>}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', top: inset.top + 14, right: 14, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><X size={22} strokeWidth={1.7} color={c.ink} /></Pressable>
    </Modal>
  );
}
function Reading({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, today, toast } = useUi(), l = state.letters.find((x) => x.id === id), [open, setOpen] = useState(() => Boolean(l?.opened));
  if (!l) return null;
  return <Paper head="Tienes una carta" lead={`La escribiste el ${long(l.written)}${l.opens < today ? ` para el ${long(l.opens)}` : ' para hoy'}.`} meta={`Escrita el ${long(l.written)}`} title={l.title} text={open ? l.text : null} onOpen={() => { try { store.openLetter(l.id); success(); setOpen(true); } catch (e) { toast((e as Error).message); } }} entry={letterEntry(l)} done="Está en tu diario, en el día en que la escribiste." onClose={onClose} />;
}
/** La nota de un amigo. El texto se pide al abrirla. */
function FriendReading({ n, onClose }: { n: FriendNote; onClose: () => void }) {
  const { today } = useUi(), [text, setText] = useState<string | null>(null), [error, setError] = useState(''), sent = long(noteDay({ opens: n.sent })), first = useRef(Boolean(n.opened));
  const read = useCallback(async () => { setError(''); try { setText(await friendLink.read(n.id)); } catch (e) { setError((e as Error).message); } }, [n.id]);
  useEffect(() => { if (first.current) { first.current = false; void read(); } }, [read]);
  return <Paper head={`Nota de ${n.name}`} lead={`La escribió el ${sent}.`} meta={`De ${n.name}, ${sent}`} title={n.title} text={text} error={error} onOpen={() => void read()} entry={friendNoteEntry(n, text ?? '', today)} done="Está en tu diario, en el día en que la guardaste." extra={<Pad label="Eliminar" onPress={() => { friendLink.drop(n.id).then(onClose, (e: Error) => setError(e.message)); }} style={{ paddingHorizontal: 20 }} />} onClose={onClose} />;
}

function Sealed({ l, onClose }: { l: Letter; onClose: () => void }) {
  const { today, c, toast } = useUi(), [sure, setSure] = useState(false);
  return <Sheet title={l.title || 'Carta sellada'} onClose={onClose}><Envelope width={92} /><View style={{ gap: 4 }}><Text bold>{waitText(l.opens, today)}</Text><Text dim>Se abre el {long(l.opens)}. La escribiste el {long(l.written)}.</Text></View>
    {sure && <Text>¿Eliminar esta carta sin leerla?</Text>}<View style={s.wrap}><Button danger label={sure ? 'Sí, eliminar' : 'Eliminar'} onPress={() => { if (!sure) { setSure(true); return; } const old = store.getState(); store.removeLetter(l.id); toast('Carta eliminada', () => store.replace(old)); onClose(); }} style={{ backgroundColor: c.key }} />{sure && <Button label="Cancelar" onPress={() => setSure(false)} />}</View></Sheet>;
}

function Row({ title, note, state: st, onPress }: { title: string; note: string; state: 'sealed' | 'ready' | 'opened'; onPress?: () => void }) {
  const { c } = useUi(), I = st === 'opened' ? MailOpen : Mail;
  return <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 76, paddingHorizontal: 18, paddingVertical: 14, borderRadius: 20, backgroundColor: onPress ? c.card : c.sunk, boxShadow: onPress ? c.panel : undefined, borderWidth: 1.5, borderColor: st === 'ready' ? c.lime : 'transparent', opacity: pressed ? 0.75 : 1 })}><I size={24} strokeWidth={1.4} color={st === 'ready' ? c.label : c.ink3} /><View style={{ flex: 1, gap: 3 }}><Text bold>{title}</Text><Text dim size={14.5}>{note}</Text></View></Pressable>;
}
export function Letters() {
  const { state, today } = useUi(), router = useRouter(), { status } = useFriends(), list = lettersOf(state.letters, today), notes = notesIn(status.circle?.notes ?? []), [pick, setPick] = useState<Letter | null>(null), [note, setNote] = useState<FriendNote | null>(null), write = () => router.push('/carta');
  return (
    <View style={{ gap: 14 }}><Pad lit label="Escribir" name="Escribir una carta" onPress={write} style={{ alignSelf: 'flex-start', paddingHorizontal: 22 }} />
      {list.length ? <Pages items={list} label="cartas" gap={12}>{(shown) => shown.map((l) => { const st = letterState(l, today); return <Row key={l.id} state={st} title={l.title || (st === 'opened' ? 'Carta leída' : 'Carta sellada')} note={st === 'opened' ? `Escrita el ${long(l.written)}` : st === 'ready' ? 'Ya puedes abrirla' : `${waitText(l.opens, today)}, se abre el ${long(l.opens)}`} onPress={() => setPick(l)} />; })}</Pages>
        : <Pressable accessibilityRole="button" onPress={write}><Card style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}><Envelope /><View style={{ flex: 1, gap: 4 }}><Text bold>Escribe hoy, léela después</Text><Text dim size={15}>Elige el día en que se abrirá. Mientras tanto queda sellada.</Text></View></Card></Pressable>}
      {notes.length > 0 && <><Label style={{ paddingLeft: 16, marginTop: 8 }}>De tus amigos</Label><Pages items={notes} label="notas de amigos" gap={12}>{(shown) => shown.map((n) => { const st = n.opened ? 'opened' : n.ready ? 'ready' : 'sealed'; return <Row key={n.id} state={st} title={n.title || `Nota de ${n.name}`} note={st === 'sealed' ? `${waitText(noteDay(n), today)}, se abre el ${long(noteDay(n))}` : `${n.title ? `De ${n.name}. ` : ''}${st === 'ready' ? 'Ya puedes abrirla' : `Escrita el ${long(noteDay({ opens: n.sent }))}`}`} onPress={st === 'sealed' ? undefined : () => setNote(n)} />; })}</Pages></>}
      {pick && (letterState(pick, today) === 'sealed' ? <Sealed l={pick} onClose={() => setPick(null)} /> : <Reading id={pick.id} onClose={() => setPick(null)} />)}{note && <FriendReading n={note} onClose={() => setNote(null)} />}
    </View>
  );
}
/** Arriba del diario, junto a Ajustes: no ocupa un renglón. */
export function LettersButton() {
  const { state, today, c } = useUi(), router = useRouter(), { status } = useFriends(), n = readyLetters(state.letters, today).length + (status.circle?.notes ?? []).filter((x) => !x.mine && x.ready && !x.opened).length;
  return <Pressable accessibilityRole="button" accessibilityLabel={n ? `Cartas, ${n} sin abrir` : 'Cartas'} onPress={() => router.push('/cartas')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingLeft: 13, paddingRight: n ? 11 : 16, borderRadius: 22, backgroundColor: c.key, boxShadow: c.lift, opacity: pressed ? 0.7 : 1 })}><Mail size={18} strokeWidth={1.6} color={c.ink2} /><Text size={15.5} maxFontSizeMultiplier={1.2}>Cartas</Text>{n > 0 && <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: c.glow }}><Text size={12} maxFontSizeMultiplier={1.1} style={{ color: c.onOk, lineHeight: 16 }}>{n}</Text></View>}</Pressable>;
}
/** En Inicio aparece solo el día en que una carta se puede abrir, o cuando llega la nota de un amigo. */
export function LetterNotice() {
  const { state, today } = useUi(), { status } = useFriends(), l = readyLetters(state.letters, today)[0], n = notesIn(status.circle?.notes ?? []).find((x) => x.ready && !x.opened), [id, setId] = useState(''), [note, setNote] = useState<FriendNote | null>(null);
  const card = (title: string, sub: string, run: () => void) => <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${sub}. Abrir`} onPress={run}><Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><Envelope width={56} /><View style={{ flex: 1, gap: 3 }}><Text bold>{title}</Text><Text dim size={14.5}>{sub}</Text></View></Card></Pressable>;
  return <>{l && !id && card('Tienes una carta tuya', `La escribiste el ${long(l.written)}`, () => setId(l.id))}{!l && n && !note && !id && card(`Tienes una nota de ${n.name}`, `La escribió el ${long(noteDay({ opens: n.sent }))}`, () => setNote(n))}{id !== '' && <Reading id={id} onClose={() => setId('')} />}{note && <FriendReading n={note} onClose={() => setNote(null)} />}</>;
}
