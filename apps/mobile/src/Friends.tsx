import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Pressable, Share, Switch, View } from 'react-native';
import { askText, formatDay, formatNumber, inviteText, NOTHING, noteDay, ownShared, readCode, sharesNothing, showCode, twin, withMine, type Choice, type Friend, type FriendNote, type FriendStatus, type Shared } from '@habitos/core';
import { friendLink, sb } from './cloud';
import { WeekLine } from './marks';
import { Pages } from './Pages';
import { streakText } from './panels';
import { Races } from './Races';
import { Button, Field, Inset, InsetRow, Pad, s, Small, success, tap, Text, Title, useUi } from './ui';

export function useFriends() {
  const { state, today } = useUi(), raw = useSyncExternalStore(friendLink.subscribe, () => friendLink.status);
  const status = useMemo<FriendStatus>(() => (raw.circle ? { ...raw, circle: { ...raw.circle, races: withMine(raw.circle.races, state, today) } } : raw), [raw, state, today]);
  return { link: status.on ? friendLink : null, status, friends: status.circle?.friends.filter((f) => f.state === 'friend') ?? [], asks: status.circle?.friends.filter((f) => f.state === 'asks') ?? [] };
}
export const demo = process.env.EXPO_PUBLIC_DEMO_FRIENDS === '1';
const long = (d: string) => formatDay(d, { day: 'numeric', month: 'long', year: 'numeric' }), firstName = (n: string) => n.split(/\s+/)[0]!;
export function useTask() { const [busy, setBusy] = useState(false), [error, setError] = useState(''); return { busy, error, setError, run: async (f: () => Promise<unknown>): Promise<boolean> => { setBusy(true); setError(''); try { await f(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); } } }; }
export const Bad = ({ children }: { children: string }) => { const { c } = useUi(); return children ? <Text accessibilityRole="alert" size={15} style={{ color: c.bad }}>{children}</Text> : null; };
export const Quiet = ({ label, bad, onPress }: { label: string; bad?: boolean; onPress: () => void }) => { const { c } = useUi(); return <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text size={15.5} style={{ color: bad ? c.bad : c.ink2, textDecorationLine: 'underline' }}>{label}</Text></Pressable>; };
function Person({ name, note, children }: { name: string; note?: string; children?: ReactNode }) {
  const { c } = useUi();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 16, paddingVertical: 9 }}><View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.key }}><Text>{[...name][0]?.toLocaleUpperCase('es')}</Text></View><View style={{ flexGrow: 1, flexBasis: 130, flexShrink: 1 }}><Text>{name}</Text>{note && <Text size={14} style={{ color: c.ink3 }}>{note}</Text>}</View>{children && <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>}</View>;
}

export function Friends({ onPick, onRace, onNew }: { onPick: (id: string) => void; onRace: (id: string) => void; onNew: () => void }) {
  const { c } = useUi(), { link, status, friends, asks } = useFriends(), [text, setText] = useState(''), [note, setNote] = useState(''), [sure, setSure] = useState(false), t = useTask(), me = status.circle?.me, sent = status.circle?.friends.filter((f) => f.state === 'sent') ?? [];
  useEffect(() => { void link?.refresh(); }, [link]);
  if (!link) return <Text dim>{sb ? 'Para tener tu ID y agregar amigos, entra a tu cuenta desde Ajustes.' : 'Tu ID y tus amigos aparecerán aquí cuando esta app esté conectada a la nube. Mientras tanto, todo lo tuyo se queda en este dispositivo.'}</Text>;
  if (!me) return status.error ? <Bad>{status.error}</Bad> : <Text dim accessibilityLiveRegion="polite">Preparando tu ID…</Text>;
  async function add() { setNote(''); const code = readCode(text); if (!code) { t.setError('Escribe el ID completo: son ocho letras y números.'); return; } await t.run(async () => { const r = await link!.ask(code); if (r === 'sent' || r === 'friend' || r === 'already') { success(); setNote(askText[r]); setText(''); } else throw new Error(askText[r]); }); }
  return <View style={{ gap: 24 }}>
    {demo && <Text dim size={14.5}>Amigos de ejemplo: nada se envía.</Text>}
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 24, paddingHorizontal: 16, borderRadius: 24, backgroundColor: c.sunk, boxShadow: c.well }}><Text dim size={14.5}>Tu ID</Text><Text selectable maxFontSizeMultiplier={1.2} style={{ fontFamily: 'GeistMono_400Regular', fontSize: 34, lineHeight: 42 }}>{showCode(me.code)}</Text><Pad lit label="Compartir" name="Compartir mi ID" onPress={() => { void Share.share({ message: inviteText(me.code) }).catch(() => setNote('No se pudo abrir el menú. Mantén presionado el ID para copiarlo.')); }} style={{ paddingHorizontal: 22, marginTop: 6 }} /></View>
    <View style={{ gap: 12 }}><View style={{ flexDirection: 'row' }}><Field label="ID de tu amigo" value={text} maxLength={80} autoCapitalize="characters" autoCorrect={false} autoComplete="off" placeholder="XXXX-XXXX" onChangeText={(x) => { setText(x); t.setError(''); }} onSubmitEditing={() => void add()} /></View><Button label="Agregar" disabled={t.busy || !text.trim()} onPress={() => void add()} /><Bad>{t.error}</Bad>{note !== '' && <Text accessibilityLiveRegion="polite" size={15} style={{ color: c.label }}>{note}</Text>}</View>
    {asks.length > 0 && <Pages items={asks} label="solicitudes">{(shown) => <Inset title="Quieren ser tus amigos">{shown.map((f) => <Person key={f.id} name={f.name}><Pad lit label="Aceptar" name={`Aceptar a ${f.name}`} disabled={t.busy} onPress={() => void t.run(() => link.answer(f.id, true))} style={{ paddingHorizontal: 16 }} /><Pad label="Rechazar" name={`Rechazar a ${f.name}`} disabled={t.busy} onPress={() => void t.run(() => link.answer(f.id, false))} style={{ paddingHorizontal: 16 }} /></Person>)}</Inset>}</Pages>}
    {friends.length ? <Pages items={friends} label="amigos">{(shown) => <Inset title="Tus amigos">{shown.map((f) => <Pressable key={f.id} accessibilityRole="button" onPress={() => onPick(f.id)}><Person name={f.name} note={f.shares ? 'Comparte contigo' : 'Todavía no comparte nada'} /></Pressable>)}</Inset>}</Pages> : <Text dim>Comparte tu ID con alguien, o escribe el suyo arriba.</Text>}
    <Races onPick={onRace} onNew={onNew} />
    {sent.length > 0 && <Pages items={sent} label="solicitudes enviadas">{(shown) => <Inset title="Solicitudes que enviaste">{shown.map((f) => <Person key={f.id} name={f.name}><Pad label="Cancelar" name={`Cancelar la solicitud a ${f.name}`} disabled={t.busy} onPress={() => void t.run(() => link.leave(f.id))} style={{ paddingHorizontal: 16 }} /></Person>)}</Inset>}</Pages>}
    {sure ? <View style={{ gap: 12 }}><Text>Tu ID actual dejará de servir para agregarte. Tus amigos se quedan.</Text><View style={s.wrap}><Button label="Cambiar ID" disabled={t.busy} onPress={() => void t.run(() => link.newCode()).then((ok) => { if (ok) { setSure(false); setNote('Tienes un ID nuevo.'); } })} /><Button label="Cancelar" onPress={() => setSure(false)} /></View></View> : <Quiet label="Cambiar mi ID" onPress={() => setSure(true)} />}
    <Bad>{status.error ?? ''}</Bad>
  </View>;
}

function Line({ who, v, unit, max, mine }: { who: string; v: number | null; unit: string; max: number; mine?: boolean }) {
  const { c } = useUi();
  return <View accessible accessibilityLabel={`${who}: ${v === null ? 'sin datos' : `${formatNumber(v)}${unit}`}`} style={[s.row, { gap: 12 }]}><Text dim size={15} numberOfLines={1} style={{ width: 72 }}>{who}</Text><View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}><View style={{ width: `${v === null || !max ? 0 : Math.min(100, (v / max) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: mine ? c.ink2 : c.glow }} /></View><Small style={{ width: 58, textAlign: 'right', color: c.ink }}>{v === null ? '–' : `${formatNumber(v)}${unit}`}</Small></View>;
}
const Pair = ({ label, me, them, ...p }: { label: string; me?: number | null; them: number | null; who: string; unit: string; max: number }) => <View style={{ gap: 7 }}><Text bold>{label}</Text><Line {...p} v={them} />{me !== undefined && <Line {...p} who="Tú" v={me} mine />}</View>;

/** Lo suyo junto a lo propio. Sin ganadores ni regaños: solo los números. */
function Compare({ x, name }: { x: Shared; name: string }) {
  const { state, today, c } = useUi(), me = ownShared(state, today), who = firstName(name), words = (h: Shared['habits'][number]) => [h.pct !== null && `${h.pct}%`, h.streak > 1 && streakText(h.streak, h.unit)].filter(Boolean).join(' · ') || 'sin registros';
  return <View style={{ gap: 24 }}>
    {x.day !== today && <Text dim size={15}>Lo de {who} es del {long(x.day)}.</Text>}
    {x.summary && <><Pair label="Constancia, últimos 30 días" who={who} me={me.summary!.pct} them={x.summary.pct} unit="%" max={100} /><Pair label="Racha de días" who={who} me={me.summary!.streak} them={x.summary.streak} unit="" max={Math.max(me.summary!.streak, x.summary.streak)} /></>}
    {x.sleep !== undefined && <Pair label="Sueño, promedio de la semana" who={who} me={me.sleep ?? null} them={x.sleep} unit=" h" max={10} />}
    {x.habits.length > 0 && <View style={{ gap: 14 }}><Title size={19}>Hábitos</Title><Pages items={x.habits} label="hábitos" gap={18}>{(shown) => shown.map((h, i) => { const mine = twin(me.habits, h); return <View key={i} style={{ gap: 3 }}><Text bold>{h.name}</Text><Text size={14.5} style={{ color: c.ink3 }}>{words(h)}</Text><WeekLine week={h.week} />{mine && <><Text size={14.5} style={{ color: c.ink3, marginTop: 8 }}>Tú: {words(mine)}</Text><WeekLine week={mine.week} color={c.ink2} /></>}</View>; })}</Pages></View>}
    {x.goals.length > 0 && <View style={{ gap: 14 }}><Title size={19}>Metas</Title><Pages items={x.goals} label="metas" gap={18}>{(shown) => shown.map((g, i) => <Pair key={i} label={g.name} who={who} me={twin(me.goals, g)?.pct} them={g.pct} unit="%" max={100} />)}</Pages></View>}
  </View>;
}

function Sharing({ f }: { f: Friend }) {
  const { state, c: k } = useUi(), t = useTask(), [c, setC] = useState<Choice>(f.mine), habits = state.habits.filter((h) => !h.archived);
  const set = (next: Choice) => { tap(); setC(next); void t.run(() => friendLink.share(f.id, next)).then((ok) => { if (!ok) setC(friendLink.status.circle?.friends.find((x) => x.id === f.id)?.mine ?? NOTHING); }); };
  const flip = (x: string[], id: string) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]);
  const row = (key: string, label: string, on: boolean, run: () => void) => <View key={key} style={[s.row, { minHeight: 54, paddingHorizontal: 16, gap: 14 }]}><Text style={{ flex: 1 }}>{label}</Text><Switch accessibilityLabel={label} value={on} onValueChange={run} trackColor={{ true: k.ok, false: k.track }} /></View>;
  return <View style={{ gap: 14 }}>
    <Inset title={`Lo que ${firstName(f.name)} puede ver de ti`}>{row('s', 'Constancia y racha', c.summary, () => set({ ...c, summary: !c.summary }))}{row('z', 'Promedio de sueño', c.sleep, () => set({ ...c, sleep: !c.sleep }))}</Inset>
    {habits.length > 0 && <Pages items={habits} label="hábitos para compartir">{(shown) => <Inset>{shown.map((h) => row(h.id, h.name, c.habits.includes(h.id), () => set({ ...c, habits: flip(c.habits, h.id) })))}</Inset>}</Pages>}
    {state.goals.length > 0 && <Pages items={state.goals} label="metas para compartir">{(shown) => <Inset>{shown.map((g) => row(g.id, `Meta: ${g.name}`, c.goals.includes(g.id), () => set({ ...c, goals: flip(c.goals, g.id) })))}</Inset>}</Pages>}
    <Bad>{t.error}</Bad><Text size={14.5} style={{ color: k.ink3, paddingHorizontal: 16 }}>{sharesNothing(c) ? 'Ahora no ve nada.' : 'Ve solo lo encendido, con su avance.'} Tu diario, tu ánimo y tus cartas nunca se comparten.</Text></View>;
}

export function FriendView({ f, back, onDare, onWrite }: { f: Friend; back: () => void; onDare: () => void; onWrite: () => void }) {
  const { status } = useFriends(), [sure, setSure] = useState(false), t = useTask(), sent = status.circle?.notes.filter((n) => n.mine && n.with === f.id) ?? [], x = f.shares;
  return <View style={{ gap: 26 }}>
    <View style={[s.row, { justifyContent: 'space-between' }]}><Pad label="‹ Amigos" name="Volver a tus amigos" onPress={back} style={{ paddingHorizontal: 18 }} /><View style={[s.row, { gap: 8 }]}><Pad label="Competir" onPress={onDare} style={{ paddingHorizontal: 16 }} /><Pad lit label="Escribirle" onPress={onWrite} style={{ paddingHorizontal: 16 }} /></View></View>
    <Title size={30}>{f.name}</Title>
    {x && (x.summary || x.sleep !== undefined || x.habits.length > 0 || x.goals.length > 0) ? <Compare x={x} name={f.name} /> : <Text dim>{firstName(f.name)} todavía no comparte nada contigo.</Text>}
    <Sharing f={f} />
    {sent.length > 0 && <Pages items={sent} label="notas enviadas">{(shown) => <Inset title="Notas que le enviaste">{shown.map((n) => <SentNote key={n.id} n={n} />)}</Inset>}</Pages>}
    {sure ? <View style={{ gap: 12 }}><Text>Dejarán de verse lo que comparten, y se retiran las notas sin abrir de los dos y cada quien sale de las competencias que creó el otro. ¿Quitar a {f.name}?</Text><View style={s.wrap}><Button danger label="Sí, quitar" disabled={t.busy} onPress={() => void t.run(() => friendLink.leave(f.id)).then((ok) => { if (ok) back(); })} /><Button label="Cancelar" onPress={() => setSure(false)} /></View><Bad>{t.error}</Bad></View> : <Quiet bad label="Quitar de mis amigos" onPress={() => setSure(true)} />}
  </View>;
}
function SentNote({ n }: { n: FriendNote }) {
  const { c } = useUi(), [open, setOpen] = useState(false), [text, setText] = useState(''), t = useTask();
  return <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => { setOpen(!open); if (!open && !text) void t.run(async () => setText(await friendLink.read(n.id))); }} style={{ minHeight: 48, justifyContent: 'center' }}><Text>{n.title || 'Nota sin título'}</Text><Text size={14} style={{ color: c.ink3 }}>{n.ready ? `Enviada el ${long(noteDay({ opens: n.sent }))}` : `La podrá abrir el ${long(noteDay(n))}`}</Text></Pressable>
    {open && <View style={{ gap: 6, paddingTop: 6 }}>{text !== '' && <Text selectable>{text}</Text>}<Bad>{t.error}</Bad><Quiet bad label={n.ready ? 'Quitar de mi lista' : 'Retirar antes de que la abra'} onPress={() => { if (!t.busy) void t.run(() => friendLink.drop(n.id)); }} /></View>}</View>;
}
