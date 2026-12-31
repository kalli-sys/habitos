import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import { addDays, ANY, diffDays, formatDay, goalPick, GOAL_SPANS, openGoals, pickedGoal, RACE_SPANS, raceInvites, raceOfGoal, raceOver, racesOf, raceText, raceTime, standings, type Goal, type Race, type RaceKind } from '@habitos/core';
import { friendLink } from './cloud';
import { Bad, Quiet, useFriends, useTask } from './Friends';
import { Pages } from './Pages';
import { useCloseSheet } from './Sheet';
import { randomUUID } from './storage';
import { Big, Button, Card, Chip, Field, Inset, InsetRow, Pad, s, Segment, Small, success, tap, Text, Title, useUi } from './ui';

const short = (d: string) => formatDay(d, { day: 'numeric', month: 'long' });

/** Con qué compito: un hábito o una meta. Los demás ven el resultado, no cuál elegí. */
function Pick({ kind, value, onChange }: { kind: RaceKind; value: string; onChange: (v: string) => void }) {
  const { state, today } = useUi(), router = useRouter(), meta = kind === 'meta', list: { id: string; name: string }[] = meta ? openGoals(state, today) : [{ id: ANY, name: 'Cualquier hábito del día' }, ...state.habits.filter((h) => !h.archived)];
  if (!list.length) return <View style={{ gap: 12 }}><Text dim>No tienes metas por cumplir. Crea una para competir con ella.</Text><Pad label="Crear una meta" onPress={() => router.push('/meta')} style={{ alignSelf: 'flex-start', paddingHorizontal: 18 }} /></View>;
  return <View style={{ gap: 10 }}><Text dim size={14}>{meta ? 'Tu meta' : 'Qué cuenta para tu racha'}</Text><Pages items={list} label={meta ? 'metas' : 'hábitos'}>{(shown) => <View style={s.wrap}>{shown.map((h) => <Chip key={h.id} label={h.name} on={value === h.id} onPress={() => { tap(); onChange(h.id); }} />)}</View>}</Pages></View>;
}
/** Los lugares, con la mejor racha de cada quien dentro del reto. */
function Places({ r, few }: { r: Race; few?: boolean }) {
  const { today, c } = useUi(), all = standings(r), max = Math.max(1, ...all.map((p) => p.score?.best ?? 0)), over = raceOver(r, today), mine = all.findIndex((p) => p.me);
  const row = (p: (typeof all)[number]) => {
    const n = p.score?.best ?? 0, meta = r.kind === 'meta', first = p.place === 1 && n > 0, old = p.score && !p.me && !over && p.score.day < addDays(today, -1);
    return <View key={p.id} accessible accessibilityLabel={`Lugar ${p.place}: ${p.me ? 'tú' : p.name}, ${n} ${meta ? 'por ciento' : n === 1 ? 'día' : 'días'}`} style={{ flexDirection: 'row', gap: 14 }}><View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: first ? c.lime : c.key }}><Small maxFontSizeMultiplier={1.1} style={{ color: first ? '#17140C' : c.ink2 }}>{p.place}</Small></View>
      <View style={{ flex: 1, gap: 6 }}><View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}><Text style={{ flex: 1 }}>{p.me ? 'Tú' : p.name}</Text><Big size={25} style={{ fontWeight: '300' }}>{n}<Small size={12.5}>{meta ? '%' : n === 1 ? ' día' : ' días'}</Small></Big></View><View style={{ height: 4, borderRadius: 2, backgroundColor: c.track }}><View style={{ height: 4, borderRadius: 2, width: `${meta ? n : (n / max) * 100}%`, backgroundColor: p.me ? c.glow : c.ink3 }} /></View>
        {!few && !over && p.score && n > 0 && (old || !meta) && <Text size={14} style={{ color: c.ink3 }}>{old ? `Hasta el ${short(p.score.day)}` : p.score.run === n && n > 0 ? `Es ${p.me ? 'tu' : 'su'} racha de ahora` : `Ahora ${p.score.run === 1 ? '1 día' : `${p.score.run} días`}`}</Text>}</View></View>;
  };
  return few ? <View style={{ gap: 14 }}>{all.filter((_, i) => i < 3 || i === mine).map(row)}</View> : <Pages items={all} label="participantes" gap={18}>{(part) => part.map(row)}</Pages>;
}

export function Races({ onPick, onNew }: { onPick: (id: string) => void; onNew: () => void }) {
  const { today, c } = useUi(), { status, friends } = useFriends(), list = racesOf(status.circle?.races ?? [], today);
  if (!list.length && !friends.length) return null;
  return <Pages items={list} label="competencias">{(shown) => <Inset title="Competencias">{shown.map((r) => <Pressable key={r.id} accessibilityRole="button" onPress={() => onPick(r.id)} style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 3 }}><View style={s.row}><Text style={{ flex: 1 }}>{r.name}</Text>{!r.joined && <Small style={{ color: c.label }}>Nuevo</Small>}</View><Text size={14} style={{ color: c.ink3 }}>{r.joined ? `${raceText(r, today)}. ${raceTime(r, today)}.` : `${r.by} te invita`}</Text></Pressable>)}{friends.length > 0 && <InsetRow label="Crear una competencia" onPress={onNew} />}</Inset>}</Pages>;
}

/** `goal` abre la competencia de metas con esa ya elegida; vacío, para elegirla aquí. */
export function RaceForm({ to, goal, back, onDone }: { to?: string; goal?: string; back: () => void; onDone: (id: string) => void }) {
  const { state, today, c } = useUi(), router = useRouter(), { friends } = useFriends(), t = useTask(), [id] = useState(randomUUID), [name, setName] = useState(''), [kind, setKind] = useState<RaceKind>(goal === undefined ? 'racha' : 'meta'), [span, setSpan] = useState(30), [habit, setHabit] = useState(ANY), [mine, setMine] = useState(goal ?? ''), [who, setWho] = useState<string[]>(to ? [to] : friends.length === 1 ? [friends[0]!.id] : []);
  const meta = kind === 'meta', g = meta ? openGoals(state, today).find((x) => x.id === mine) : undefined, left = g?.due ? diffDays(g.due, today) + 1 : 0, spans = [...(meta ? GOAL_SPANS : RACE_SPANS), ...(g?.due && left > 1 && left <= 366 ? [{ label: `Hasta el ${short(g.due)}`, days: left }] : [])], long = spans.some((x) => x.days === span) ? span : 30, ends = addDays(today, long - 1), full = who.length >= 20, title = name.trim() || (g ? g.name.slice(0, 60).trim() : meta ? 'Competencia de metas' : 'Reto de racha');
  const top = <><Pad label="‹ Volver" name="Volver" onPress={back} style={{ alignSelf: 'flex-start', paddingHorizontal: 18 }} /><Title size={30}>Nueva competencia</Title></>;
  if (!friends.length) return <View style={{ gap: 22 }}>{top}<Text>Para competir necesitas al menos un amigo. Se agregan en Ajustes, con su ID.</Text><Button label="Ir a Ajustes" color={c.glow} onPress={() => router.replace('/ajustes')} /></View>;
  return <View style={{ gap: 22 }}>{top}
    <Segment label="En qué compiten" value={kind} options={[['meta', 'Con una meta'], ['racha', 'Con una racha']]} onPick={setKind} />
    {meta ? <Pick kind="meta" value={mine} onChange={setMine} /> : <Pick kind="racha" value={habit} onChange={setHabit} />}
    <View style={{ gap: 10 }}><Text dim size={14}>Con quién</Text><Pages items={friends} label="amigos">{(shown) => <View style={s.wrap}>{shown.map((f) => { const on = who.includes(f.id); return <Chip key={f.id} label={f.name} on={on} disabled={full && !on} onPress={() => { tap(); setWho(on ? who.filter((x) => x !== f.id) : [...who, f.id]); }} />; })}</View>}</Pages></View>
    <View style={{ gap: 10 }}><Text dim size={14}>Cuánto dura</Text><View style={s.wrap}>{spans.map((x) => <Chip key={x.label} label={x.label} on={long === x.days} onPress={() => { tap(); setSpan(x.days); }} />)}</View></View>
    <View style={{ flexDirection: 'row' }}><Field label="Nombre que verán tus amigos" value={name} maxLength={60} placeholder={title} onChangeText={setName} /></View><Bad>{t.error}</Bad>
    <Button label={t.busy ? 'Creando…' : 'Competir'} color={c.glow} disabled={t.busy || !who.length || (meta && !g)} onPress={() => void t.run(() => friendLink.race({ id, kind, name: title, starts: today, ends, pick: g ? goalPick(state, g.id, today) : habit, people: who })).then((ok) => { if (ok) { success(); onDone(id); } })} />
    <Text dim size={14.5}>Empieza hoy y termina el {short(ends)}. {meta ? 'Cada quien compite con una meta suya. Gana quien avance más de lo que le falta: 100% es cumplirla.' : 'Gana quien junte más días seguidos. Los descansos programados y las pausas no rompen la racha.'} Quienes acepten verán tu nombre y tu {meta ? 'porcentaje' : 'racha'}.</Text></View>;
}

export function RaceView({ r, back }: { r: Race; back: () => void }) {
  const { state, today, c } = useUi(), t = useTask(), meta = r.kind === 'meta', [pick, setPick] = useState(meta ? '' : ANY), [sure, setSure] = useState(false), over = raceOver(r, today), wait = r.people.filter((p) => !p.joined), mine = r.pick === ANY ? 'cualquier hábito del día' : (meta ? state.goals : state.habits).find((h) => h.id === (pickedGoal(r.pick) ?? r.pick))?.name, ready = !meta || openGoals(state, today).some((g) => g.id === pick);
  const leave = () => void t.run(() => friendLink.leaveRace(r.id)).then((ok) => { if (ok) back(); });
  return <View style={{ gap: 22 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Pad label="‹ Volver" name="Volver" onPress={back} style={{ paddingHorizontal: 18 }} /><Text dim>{raceTime(r, today)}</Text></View>
    <View style={{ gap: 6 }}><Text dim>{r.name}</Text><Title size={28}>{r.joined ? raceText(r, today) : `${r.by} te invita`}</Title></View>
    {r.joined ? <><Places r={r} /><Text dim size={14.5}>Del {short(r.starts)} al {short(r.ends)}. {mine ? `${meta ? 'Compites con' : 'Para ti cuenta'}: ${mine}.` : meta ? 'La meta que elegiste ya no existe, así que tu avance se queda como estaba.' : 'El hábito que elegiste ya no existe, así que tu racha se queda como estaba.'} {meta ? 'Se cuenta lo avanzado de lo que le faltaba a cada quien al entrar: 100% es meta cumplida.' : 'Los descansos y las pausas no rompen la racha.'}{!over && wait.length > 0 && ` Sin responder: ${wait.map((p) => p.name).join(', ')}.`}</Text>
      {sure ? <View style={{ gap: 12 }}><Text>{meta ? 'Tu avance' : 'Tu racha'} dejará de verse en esta competencia. ¿Salir?</Text><View style={s.wrap}><Button danger label="Sí, salir" disabled={t.busy} onPress={leave} /><Button label="Cancelar" onPress={() => setSure(false)} /></View></View> : <Quiet bad label={over ? 'Quitar de mi lista' : 'Salir de la competencia'} onPress={() => (over ? leave() : setSure(true))} />}</>
      : <><Text>A ver quién {meta ? 'avanza más en su meta' : 'junta más días seguidos'}, del {short(r.starts)} al {short(r.ends)}. Participan: {r.people.filter((p) => !p.me).map((p) => p.name).join(', ')}.</Text><Pick kind={r.kind} value={pick} onChange={setPick} /><View style={s.wrap}><Button label="Aceptar" color={c.glow} disabled={t.busy || !ready} onPress={() => void t.run(() => friendLink.joinRace(r.id, meta ? goalPick(state, pick, today) : pick)).then((ok) => { if (ok) success(); })} style={{ paddingHorizontal: 24 }} /><Button label="Rechazar" disabled={t.busy} onPress={leave} style={{ paddingHorizontal: 24 }} /></View><Text dim size={14.5}>Si aceptas, quienes participan verán tu nombre y tu {meta ? 'porcentaje, no qué meta elegiste. Cuenta lo que avances desde hoy.' : 'racha, no qué hábito elegiste.'}</Text></>}
    <Bad>{t.error}</Bad></View>;
}

/** En Estadísticas: las competencias de racha en marcha. No aparece si no hay ninguna. */
export function RaceCards() {
  const { today } = useUi(), router = useRouter(), { status } = useFriends(), list = racesOf(status.circle?.races ?? [], today).filter((r) => r.kind === 'racha' && !raceOver(r, today));
  if (!list.length) return null;
  return <Card style={{ gap: 18 }}><Title size={19}>Competencias de racha</Title><Pages items={list} label="competencias" gap={26}>{(shown) => shown.map((r) => <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/amigos', params: { race: r.id } })} style={({ pressed }) => ({ gap: 14, opacity: pressed ? 0.7 : 1 })}><View style={s.row}><Text bold style={{ flex: 1 }}>{r.name}</Text><Text dim size={14.5}>{r.joined ? raceTime(r, today) : 'Invitación'}</Text></View>{r.joined ? <Places r={r} few /> : <Text dim size={15}>{r.by} te invita. Toca para responder.</Text>}</Pressable>)}</Pages></Card>;
}

/** Arriba de Metas: solo las invitaciones sin responder. */
export function GoalInvites() {
  const { today, c } = useUi(), router = useRouter(), { status } = useFriends(), list = raceInvites(status.circle?.races ?? [], today).filter((r) => r.kind === 'meta');
  if (!list.length) return null;
  return <Pages items={list} label="invitaciones">{(shown) => <Inset>{shown.map((r) => <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/amigos', params: { race: r.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 }}><Trophy size={19} strokeWidth={1.6} color={c.label} /><View style={{ flex: 1, gap: 2 }}><Text>{r.name}</Text><Text size={14} style={{ color: c.ink3 }}>{r.by} te invita a competir con una meta</Text></View></Pressable>)}</Inset>}</Pages>;
}
/** En la tarjeta de una meta: con quién compite y cómo va. */
export function GoalRaceLine({ goal }: { goal: string }) {
  const { today, c } = useUi(), { status } = useFriends(), r = raceOfGoal(status.circle?.races ?? [], goal, today);
  return r ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Trophy size={15} strokeWidth={1.7} color={c.label} /><Text size={15} style={{ color: c.label, flex: 1 }}>En competencia. {raceText(r, today)}</Text></View> : null;
}
/** Dentro de una meta: cómo va la competencia, o el botón para empezar una. */
export function GoalRace({ goal, done }: { goal: Goal; done: boolean }) {
  const { today, c } = useUi(), router = useRouter(), close = useCloseSheet(), { link, status } = useFriends(), r = raceOfGoal(status.circle?.races ?? [], goal.id, today);
  const go = () => close(() => router.push({ pathname: '/amigos', params: r ? { race: r.id } : { goal: goal.id } }));
  if (!link || (!r && done)) return null;
  return r ? <View style={{ gap: 16, padding: 18, borderRadius: 20, backgroundColor: c.sunk, boxShadow: c.well }}><View style={s.row}><Text bold style={{ flex: 1 }}>{r.name === goal.name ? 'Competencia' : r.name}</Text><Text dim size={14.5}>{raceTime(r, today)}</Text></View><Places r={r} few /><Quiet label="Ver competencia" onPress={go} /></View> : <Pad label="Competir con esta meta" onPress={go} style={{ minHeight: 50, borderRadius: 25 }} />;
}
