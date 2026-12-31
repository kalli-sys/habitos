import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { addDays, ANY, formatDay, RACE_SPANS, raceOver, racesOf, raceText, raceTime, standings, type Race } from '@habitos/core';
import { friendLink } from './cloud';
import { Bad, Quiet, useFriends, useTask } from './Friends';
import { Pages } from './Pages';
import { randomUUID } from './storage';
import { Big, Button, Card, Chip, Field, Inset, InsetRow, Pad, s, Small, success, tap, Text, Title, useUi } from './ui';

const short = (d: string) => formatDay(d, { day: 'numeric', month: 'long' });

/** Qué hábito cuenta para mí. Los demás ven el resultado, no cuál elegí. */
function Pick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { state } = useUi(), list = [{ id: ANY, name: 'Cualquier hábito del día' }, ...state.habits.filter((h) => !h.archived)];
  return <View style={{ gap: 10 }}><Text dim size={14}>Qué cuenta para tu racha</Text><Pages items={list} label="hábitos">{(shown) => <View style={s.wrap}>{shown.map((h) => <Chip key={h.id} label={h.name} on={value === h.id} onPress={() => { tap(); onChange(h.id); }} />)}</View>}</Pages></View>;
}
/** Los lugares, con la mejor racha de cada quien dentro del reto. */
function Places({ r, few }: { r: Race; few?: boolean }) {
  const { today, c } = useUi(), all = standings(r), max = Math.max(1, ...all.map((p) => p.score?.best ?? 0)), over = raceOver(r, today), mine = all.findIndex((p) => p.me);
  const row = (p: (typeof all)[number]) => {
    const n = p.score?.best ?? 0, first = p.place === 1 && n > 0, old = p.score && !p.me && !over && p.score.day < addDays(today, -1);
    return <View key={p.id} accessible accessibilityLabel={`Lugar ${p.place}: ${p.me ? 'tú' : p.name}, ${n} ${n === 1 ? 'día' : 'días'}`} style={{ flexDirection: 'row', gap: 14 }}><View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: first ? c.lime : c.key }}><Small maxFontSizeMultiplier={1.1} style={{ color: first ? '#17140C' : c.ink2 }}>{p.place}</Small></View>
      <View style={{ flex: 1, gap: 6 }}><View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}><Text style={{ flex: 1 }}>{p.me ? 'Tú' : p.name}</Text><Big size={25} style={{ fontWeight: '300' }}>{n}<Small size={12.5}> {n === 1 ? 'día' : 'días'}</Small></Big></View><View style={{ height: 4, borderRadius: 2, backgroundColor: c.track }}><View style={{ height: 4, borderRadius: 2, width: `${(n / max) * 100}%`, backgroundColor: p.me ? c.glow : c.ink3 }} /></View>
        {!few && !over && p.score && n > 0 && <Text size={14} style={{ color: c.ink3 }}>{old ? `Hasta el ${short(p.score.day)}` : p.score.run === n && n > 0 ? `Es ${p.me ? 'tu' : 'su'} racha de ahora` : `Ahora ${p.score.run === 1 ? '1 día' : `${p.score.run} días`}`}</Text>}</View></View>;
  };
  return few ? <View style={{ gap: 14 }}>{all.filter((_, i) => i < 3 || i === mine).map(row)}</View> : <Pages items={all} label="participantes" gap={18}>{(part) => part.map(row)}</Pages>;
}

export function Races({ onPick, onNew }: { onPick: (id: string) => void; onNew: () => void }) {
  const { today, c } = useUi(), { status, friends } = useFriends(), list = racesOf(status.circle?.races ?? [], today);
  if (!list.length && !friends.length) return null;
  return <Pages items={list} label="retos">{(shown) => <Inset title="Retos de racha">{shown.map((r) => <Pressable key={r.id} accessibilityRole="button" onPress={() => onPick(r.id)} style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 3 }}><View style={s.row}><Text style={{ flex: 1 }}>{r.name}</Text>{!r.joined && <Small style={{ color: c.label }}>Nuevo</Small>}</View><Text size={14} style={{ color: c.ink3 }}>{r.joined ? `${raceText(r, today)}. ${raceTime(r, today)}.` : `${r.by} te invita`}</Text></Pressable>)}{friends.length > 0 && <InsetRow label="Crear un reto" onPress={onNew} />}</Inset>}</Pages>;
}

export function RaceForm({ to, back, onDone }: { to?: string; back: () => void; onDone: (id: string) => void }) {
  const { today, c } = useUi(), { friends } = useFriends(), t = useTask(), [id] = useState(randomUUID), [name, setName] = useState(''), [span, setSpan] = useState(30), [pick, setPick] = useState(ANY), [who, setWho] = useState<string[]>(to ? [to] : friends.length === 1 ? [friends[0]!.id] : []), ends = addDays(today, span - 1), full = who.length >= 20;
  return <View style={{ gap: 22 }}><Pad label="‹ Volver" name="Volver" onPress={back} style={{ alignSelf: 'flex-start', paddingHorizontal: 18 }} /><Title size={30}>Nuevo reto</Title>
    <View style={{ flexDirection: 'row' }}><Field label="Nombre (opcional)" value={name} maxLength={60} placeholder="Reto de racha" onChangeText={setName} /></View>
    <View style={{ gap: 10 }}><Text dim size={14}>Con quién</Text><Pages items={friends} label="amigos">{(shown) => <View style={s.wrap}>{shown.map((f) => { const on = who.includes(f.id); return <Chip key={f.id} label={f.name} on={on} disabled={full && !on} onPress={() => { tap(); setWho(on ? who.filter((x) => x !== f.id) : [...who, f.id]); }} />; })}</View>}</Pages></View>
    <View style={{ gap: 10 }}><Text dim size={14}>Cuánto dura</Text><View style={s.wrap}>{RACE_SPANS.map((x) => <Chip key={x.days} label={x.label} on={span === x.days} onPress={() => { tap(); setSpan(x.days); }} />)}</View></View>
    <Pick value={pick} onChange={setPick} /><Bad>{t.error}</Bad>
    <Button label={t.busy ? 'Creando…' : 'Retar'} color={c.glow} disabled={t.busy || !who.length} onPress={() => void t.run(() => friendLink.race({ id, name: name.trim() || 'Reto de racha', starts: today, ends, pick, people: who })).then((ok) => { if (ok) { success(); onDone(id); } })} />
    <Text dim size={14.5}>Empieza hoy y termina el {short(ends)}. Gana quien junte más días seguidos. Los descansos programados y las pausas no rompen la racha. Quienes acepten verán tu nombre y tu racha.</Text></View>;
}

export function RaceView({ r, back }: { r: Race; back: () => void }) {
  const { state, today, c } = useUi(), t = useTask(), [pick, setPick] = useState(ANY), [sure, setSure] = useState(false), over = raceOver(r, today), wait = r.people.filter((p) => !p.joined), mine = r.pick === ANY ? 'cualquier hábito del día' : state.habits.find((h) => h.id === r.pick)?.name;
  const leave = () => void t.run(() => friendLink.leaveRace(r.id)).then((ok) => { if (ok) back(); });
  return <View style={{ gap: 22 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Pad label="‹ Volver" name="Volver" onPress={back} style={{ paddingHorizontal: 18 }} /><Text dim>{raceTime(r, today)}</Text></View>
    <View style={{ gap: 6 }}><Text dim>{r.name}</Text><Title size={28}>{r.joined ? raceText(r, today) : `${r.by} te invita`}</Title></View>
    {r.joined ? <><Places r={r} /><Text dim size={14.5}>Del {short(r.starts)} al {short(r.ends)}. {mine ? `Para ti cuenta: ${mine}.` : 'El hábito que elegiste ya no existe, así que tu racha se queda como estaba.'} Los descansos y las pausas no rompen la racha.{!over && wait.length > 0 && ` Sin responder: ${wait.map((p) => p.name).join(', ')}.`}</Text>
      {sure ? <View style={{ gap: 12 }}><Text>Tu racha dejará de verse en este reto. ¿Salir?</Text><View style={s.wrap}><Button danger label="Sí, salir" disabled={t.busy} onPress={leave} /><Button label="Cancelar" onPress={() => setSure(false)} /></View></View> : <Quiet bad label={over ? 'Quitar de mi lista' : 'Salir del reto'} onPress={() => (over ? leave() : setSure(true))} />}</>
      : <><Text>A ver quién junta más días seguidos, del {short(r.starts)} al {short(r.ends)}. Participan: {r.people.filter((p) => !p.me).map((p) => p.name).join(', ')}.</Text><Pick value={pick} onChange={setPick} /><View style={s.wrap}><Button label="Aceptar" color={c.glow} disabled={t.busy} onPress={() => void t.run(() => friendLink.joinRace(r.id, pick)).then((ok) => { if (ok) success(); })} style={{ paddingHorizontal: 24 }} /><Button label="Rechazar" disabled={t.busy} onPress={leave} style={{ paddingHorizontal: 24 }} /></View><Text dim size={14.5}>Si aceptas, quienes participan verán tu nombre y tu racha en este reto, no qué hábito elegiste.</Text></>}
    <Bad>{t.error}</Bad></View>;
}

/** En Estadísticas: los retos en marcha. No aparece si no hay ninguno. */
export function RaceCards() {
  const { today } = useUi(), router = useRouter(), { status } = useFriends(), list = racesOf(status.circle?.races ?? [], today).filter((r) => !raceOver(r, today));
  if (!list.length) return null;
  return <Card style={{ gap: 18 }}><Title size={19}>Retos de racha</Title><Pages items={list} label="retos" gap={26}>{(shown) => shown.map((r) => <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/amigos', params: { race: r.id } })} style={({ pressed }) => ({ gap: 14, opacity: pressed ? 0.7 : 1 })}><View style={s.row}><Text bold style={{ flex: 1 }}>{r.name}</Text><Text dim size={14.5}>{r.joined ? raceTime(r, today) : 'Invitación'}</Text></View>{r.joined ? <Places r={r} few /> : <Text dim size={15}>{r.by} te invita. Toca para responder.</Text>}</Pressable>)}</Pages></Card>;
}
