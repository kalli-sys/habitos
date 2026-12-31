import { useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Mail, MailOpen, X } from 'lucide-react-native';
import { addDays, formatDay, letterDates, letterEntry, letterEntryId, letterState, lettersOf, readyLetters, waitText, type Letter } from '@habitos/core';
import { DateField } from './DateField';
import { Pages } from './Pages';
import { Sheet } from './Sheet';
import { prefs, randomUUID, store } from './storage';
import { Button, Card, Chip, fade, Pad, s, success, tap, Text, Title, typeface, useUi } from './ui';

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

export function LetterForm({ opens }: { opens?: string }) {
  const { today, c, toast } = useUi(), router = useRouter(), dates = letterDates(today);
  const [d, setD] = useState<Draft>(() => { const old = draft.get(); return { title: old?.title ?? '', text: old?.text ?? '', opens: opens ?? (old && old.opens > today ? old.opens : dates[2]!.day) }; }), [error, setError] = useState('');
  const set = (p: Partial<Draft>) => { const next = { ...d, ...p }; setD(next); setError(''); draft.set(next.title.trim() || next.text.trim() ? next : null); };
  function seal() {
    try { const old = store.getState(); store.sealLetter({ id: randomUUID(), ...d }); draft.set(null); success(); toast(`Carta sellada. Se abre el ${long(d.opens)}`, () => { draft.set(d); store.replace(old); }); router.back(); } catch (e) { setError((e as Error).message); }
  }
  const box = { borderRadius: 14, backgroundColor: c.sunk, boxShadow: c.well, color: c.ink, paddingHorizontal: 16, paddingVertical: 13 };
  return (
    <View style={{ gap: 18 }}>
      <TextInput accessibilityLabel="Título (opcional)" placeholder="Título (opcional)" placeholderTextColor={c.ink3} value={d.title} maxLength={120} onChangeText={(title) => set({ title })} style={{ ...box, minHeight: 50, ...typeface({ fontSize: 18 }) }} />
      <TextInput multiline accessibilityLabel="Tu carta" placeholder={'¿Cómo estás hoy?\n¿Qué esperas que haya pasado cuando leas esto?'} placeholderTextColor={c.ink3} value={d.text} maxLength={50_000} onChangeText={(text) => set({ text })} style={{ ...box, minHeight: 220, textAlignVertical: 'top', ...typeface({ fontSize: 18, lineHeight: 27 }) }} />
      <View style={{ gap: 10 }}><Text dim size={14}>Se abre</Text><View style={s.wrap}>{dates.map((x) => <Chip key={x.day} label={x.label} on={d.opens === x.day} onPress={() => { tap(); set({ opens: x.day }); }} />)}</View></View>
      <DateField label="Otra fecha" value={d.opens} min={addDays(today, 1)} onChange={(day) => set({ opens: day })} />
      {error !== '' && <Text accessibilityRole="alert" style={{ color: c.bad }}>{error}</Text>}
      <Button label="Sellar carta" color={c.glow} disabled={!d.text.trim() || d.opens <= today} onPress={seal} />
      <Text dim size={14.5}>Una vez sellada no podrás leerla ni cambiarla hasta ese día. Tampoco pasa a Obsidian.</Text>
    </View>
  );
}

/** La carta abierta, a pantalla completa. */
function Reading({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, today, c, toast, still } = useUi(), router = useRouter(), inset = useSafeAreaInsets(), l = state.letters.find((x) => x.id === id);
  const [open, setOpen] = useState(() => Boolean(l?.opened)), [y] = useState(() => new Animated.Value(l?.opened || still ? 1 : 0));
  if (!l) return null;
  const kept = state.entries.some((e) => e.id === letterEntryId(l.id));
  const unseal = () => { try { store.openLetter(l.id); success(); setOpen(true); if (!still) Animated.spring(y, { toValue: 1, bounciness: 3, speed: 5, useNativeDriver: false }).start(); } catch (e) { toast((e as Error).message); } };
  return (
    <Modal visible animationType={still ? 'none' : 'fade'} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent>
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, paddingTop: inset.top + 74, paddingBottom: inset.bottom + 40 }, fade(c.top, c.bg, 70)]}>
        {open ? <Animated.View style={{ width: '100%', maxWidth: 620, opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }}><Card style={{ gap: 18, padding: 26 }}><Text dim size={14.5}>Escrita el {long(l.written)}</Text>{l.title !== '' && <Title size={32}>{l.title}</Title>}<Text selectable size={18.5} style={{ lineHeight: 30 }}>{l.text}</Text>
          <Pad lit={!kept} label={kept ? 'Ver en el diario' : 'Guardar en el diario'} onPress={() => { if (kept) { onClose(); router.push({ pathname: '/entrada', params: { id: letterEntryId(l.id) } }); } else { store.saveEntry(letterEntry(l)); success(); } }} style={{ alignSelf: 'flex-start', paddingHorizontal: 20 }} />{kept && <Text accessibilityLiveRegion="polite" dim size={14.5}>Está en tu diario, en el día en que la escribiste.</Text>}</Card></Animated.View>
          : <Pressable accessibilityRole="button" accessibilityLabel="Abrir la carta" onPress={unseal} style={{ alignItems: 'center', gap: 12 }}><Envelope width={240} /><Title size={32} style={{ marginTop: 18 }}>Tienes una carta</Title><Text dim style={{ textAlign: 'center', maxWidth: 300 }}>La escribiste el {long(l.written)}{l.opens < today ? ` para el ${long(l.opens)}` : ' para hoy'}.</Text><View style={[{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 26, borderRadius: 24, marginTop: 10, backgroundColor: c.pill }, fade(c.key1, c.key2)]}><Text bold style={{ color: c.onPill }}>Abrir</Text></View></Pressable>}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', top: inset.top + 14, right: 14, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><X size={22} strokeWidth={1.7} color={c.ink} /></Pressable>
    </Modal>
  );
}

function Sealed({ l, onClose }: { l: Letter; onClose: () => void }) {
  const { today, c, toast } = useUi(), [sure, setSure] = useState(false);
  return <Sheet title={l.title || 'Carta sellada'} onClose={onClose}><Envelope width={92} /><View style={{ gap: 4 }}><Text bold>{waitText(l.opens, today)}</Text><Text dim>Se abre el {long(l.opens)}. La escribiste el {long(l.written)}.</Text></View>
    {sure && <Text>¿Eliminar esta carta sin leerla?</Text>}<View style={s.wrap}><Button danger label={sure ? 'Sí, eliminar' : 'Eliminar'} onPress={() => { if (!sure) { setSure(true); return; } const old = store.getState(); store.removeLetter(l.id); toast('Carta eliminada', () => store.replace(old)); onClose(); }} style={{ backgroundColor: c.key }} />{sure && <Button label="Cancelar" onPress={() => setSure(false)} />}</View></Sheet>;
}

export function Letters() {
  const { state, today, c } = useUi(), router = useRouter(), list = lettersOf(state.letters, today), [pick, setPick] = useState<Letter | null>(null), write = () => router.push('/carta');
  return (
    <View style={{ gap: 14 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Title size={20} style={{ flex: 1 }}>Cartas a tu yo del futuro</Title>{list.length > 0 && <Pad label="Escribir" name="Escribir una carta" onPress={write} style={{ paddingHorizontal: 18 }} />}</View>
      {list.length ? <Pages items={list} label="cartas" gap={12}>{(shown) => shown.map((l) => { const st = letterState(l, today), I = st === 'opened' ? MailOpen : Mail; return <Pressable key={l.id} accessibilityRole="button" onPress={() => setPick(l)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 76, paddingHorizontal: 18, paddingVertical: 14, borderRadius: 20, backgroundColor: c.card, boxShadow: c.panel, borderWidth: 1.5, borderColor: st === 'ready' ? c.lime : 'transparent', opacity: pressed ? 0.75 : 1 })}><I size={24} strokeWidth={1.4} color={st === 'ready' ? c.label : c.ink3} /><View style={{ flex: 1, gap: 3 }}><Text bold>{l.title || (st === 'opened' ? 'Carta leída' : 'Carta sellada')}</Text><Text dim size={14.5}>{st === 'opened' ? `Escrita el ${long(l.written)}` : st === 'ready' ? 'Ya puedes abrirla' : `${waitText(l.opens, today)}, se abre el ${long(l.opens)}`}</Text></View></Pressable>; })}</Pages>
        : <Pressable accessibilityRole="button" onPress={write}><Card style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}><Envelope /><View style={{ flex: 1, gap: 4 }}><Text bold>Escribe hoy, léela después</Text><Text dim size={15}>Elige el día en que se abrirá. Mientras tanto queda sellada.</Text></View></Card></Pressable>}
      {pick && (letterState(pick, today) === 'sealed' ? <Sealed l={pick} onClose={() => setPick(null)} /> : <Reading id={pick.id} onClose={() => setPick(null)} />)}
    </View>
  );
}
/** En Inicio aparece solo el día en que una carta se puede abrir. */
export function LetterNotice() {
  const { state, today } = useUi(), l = readyLetters(state.letters, today)[0], [id, setId] = useState('');
  return <>{l && !id && <Pressable accessibilityRole="button" accessibilityLabel={`Tienes una carta tuya, del ${long(l.written)}. Abrir`} onPress={() => setId(l.id)}><Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><Envelope width={56} /><View style={{ flex: 1, gap: 3 }}><Text bold>Tienes una carta tuya</Text><Text dim size={14.5}>La escribiste el {long(l.written)}</Text></View></Card></Pressable>}{id !== '' && <Reading id={id} onClose={() => setId('')} />}</>;
}
