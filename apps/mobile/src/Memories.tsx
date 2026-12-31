import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Play } from 'lucide-react-native';
import { entryName, formatDay, memoriesOf, onThisDay, plainText, recapParts, storyOf, yearsOf, yearStory, type Memory, type RecapPart, type Slide } from '@habitos/core';
import { Photo, Serif } from './Journal';
import { Pages } from './Pages';
import { store } from './storage';
import { Story } from './Story';
import { Big, Card, Chip, Inset, InsetRow, Pad, Panel, s, Small, Text, Title, useUi } from './ui';

/** Lo de esta misma fecha, un mes o varios años atrás. */
function ThisDay() {
  const { state, today, c } = useUi(), router = useRouter(), list = onThisDay(state, today);
  return (
    <View style={{ gap: 14 }}><Title size={20}>Un día como hoy</Title>
      {list.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>{list.slice(0, 6).flatMap((m) => m.entries.slice(0, 4).map((e) => <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${m.ago}: ${entryName(e)}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={({ pressed }) => ({ flexGrow: 1, flexBasis: 300, flexShrink: 1, maxWidth: '100%', opacity: pressed ? 0.75 : 1 })}><Card style={{ padding: 0, gap: 0, overflow: 'hidden', flexGrow: 1 }}>{e.photos[0] && <Photo id={e.photos[0]} style={{ width: '100%', height: 200 }} />}<View style={{ padding: 20, gap: 6, flexGrow: 1, justifyContent: 'flex-end' }}><Text size={14} dim>{m.ago}, {formatDay(m.day, { day: 'numeric', month: 'long', year: 'numeric' })}</Text><Serif size={23}>{entryName(e)}</Serif>{e.title.trim() !== '' && plainText(e.text) !== '' && <Text dim size={15.5} numberOfLines={2}>{plainText(e.text)}</Text>}{e.place && <Text size={14} style={{ color: c.ink3 }}>{e.place}</Text>}</View></Card></Pressable>))}</View>
        : <Text dim>Cuando tengas algo escrito en esta fecha, de hace un mes o de hace años, aparecerá aquí.</Text>}</View>
  );
}

export function Memories({ letters }: { letters?: ReactNode }) {
  const { state, idx, today, c } = useUi(), router = useRouter();
  const [show, setShow] = useState<{ name: string; year?: number; slides: Slide[] } | null>(null);
  const list = useMemo(() => memoriesOf(state, today), [state, today]), years = useMemo(() => yearsOf(state, today), [state, today]), year = years[0];
  const playYear = (y: number) => setShow({ name: `Tu año ${y}`, year: y, slides: yearStory(state, idx, y, today, state.settings.recapSkip) });
  const open = (m: Memory) => setShow({ name: m.kind === 'month' ? `${m.title} ${m.note}` : m.title, slides: storyOf(m, state, idx, today) });
  return (
    <View style={{ gap: 28 }}><ThisDay />
      {year !== undefined && <Card style={{ gap: 14 }}><View><Text dim>{today.slice(5) < '12-15' && year === Number(today.slice(0, 4)) ? 'Lo que llevas de' : 'Tu año'}</Text><Big size={84}>{year}</Big></View>
        <View style={s.wrap}><Pad lit label="Ver resumen" onPress={() => playYear(year)} style={{ paddingHorizontal: 20 }} /><Pad label="Qué incluir" onPress={() => router.push('/resumen')} style={{ paddingHorizontal: 18 }} /></View>
        {years.length > 1 && <View style={s.wrap} accessibilityLabel="Años anteriores">{years.slice(1, 13).map((y) => <Chip key={y} label={String(y)} on={false} onPress={() => playYear(y)} />)}</View>}</Card>}
      {letters}
      <View style={{ gap: 14 }}><Title size={20}>Meses y salidas</Title>
        {list.length ? <Pages items={list} label="recopilaciones" gap={14}>{(shown) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{shown.map((m) => { const pic = m.photos[0]; return <Pressable key={m.kind + m.id} accessibilityRole="button" accessibilityLabel={`Ver ${m.title}, ${m.note}`} onPress={() => open(m)} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '44%', maxWidth: 260, aspectRatio: 0.8, borderRadius: 24, overflow: 'hidden', backgroundColor: c.card, boxShadow: c.panel, justifyContent: 'flex-end', transform: [{ scale: pressed ? 0.98 : 1 }] })}>
          {pic && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}><Photo id={pic} style={{ width: '100%', height: '100%' }} /></View>}
          <View style={[{ padding: 16, paddingTop: 44, gap: 3 }, Boolean(pic) && { experimental_backgroundImage: 'linear-gradient(180deg, rgba(6,9,8,0), rgba(6,9,8,0.8))' }]}><Text size={19.5} bold style={pic && { color: '#FFFFFF' }}>{m.title}</Text><Text size={13.5} style={{ color: pic ? 'rgba(255,255,255,0.86)' : c.ink2 }}>{m.note}</Text></View>
          <View style={{ position: 'absolute', top: 12, right: 12, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,13,12,0.55)' }}><Play size={14} color="#FFFFFF" fill="#FFFFFF" /></View></Pressable>; })}</View>}</Pages>
          : <Text dim>Con dos entradas en un mes, o una con foto, se arma aquí su recopilación.</Text>}</View>
      {show && <Story slides={show.slides} name={show.name} onClose={() => setShow(null)} onEntry={(id) => { setShow(null); router.push({ pathname: '/entrada', params: { id } }); }} end={<View style={{ gap: 10, alignItems: 'flex-start' }}><Pad lit label={`Escribir a mi yo de ${(show.year ?? 0) + 1}`} onPress={() => { const opens = `${show.year! + 1}-12-31`; setShow(null); router.push({ pathname: '/carta', params: opens > today ? { opens } : {} }); }} style={{ paddingHorizontal: 20 }} /><Pad label="Ver mis metas" onPress={() => { setShow(null); router.navigate('/metas'); }} style={{ paddingHorizontal: 20 }} /></View>} />}
    </View>
  );
}
/** Qué partes entran en el resumen del año. */
export function RecapParts() {
  const { state, c } = useUi(), skip = state.settings.recapSkip ?? [];
  return <Inset note="Lo que apagues no aparece en ningún año, ni en las tarjetas que compartas. Los cuadernos privados nunca se incluyen.">{(Object.keys(recapParts) as RecapPart[]).map((p) => { const on = !skip.includes(p); return <InsetRow key={p} label={recapParts[p]}><Switch accessibilityLabel={recapParts[p]} value={on} trackColor={{ true: c.ok, false: c.track }} thumbColor="#FFFFFF" onValueChange={() => store.setSettings({ recapSkip: on ? [...skip, p] : skip.filter((x) => x !== p) })} /></InsetRow>; })}</Inset>;
}
/** Cuadro de Inicio. */
export function MemoryCard() {
  const { state, today } = useUi(), router = useRouter(), m = onThisDay(state, today)[0], e = m?.entries[0];
  return <Panel title="Un día como hoy">{m && e ? <Pressable accessibilityRole="button" accessibilityLabel={`${m.ago}: ${entryName(e)}`} onPress={() => router.push({ pathname: '/entrada', params: { id: e.id } })} style={{ flexDirection: 'row', gap: 12 }}>{e.photos[0] && <Photo id={e.photos[0]} style={{ width: 60, height: 60, borderRadius: 12 }} />}<View style={{ flex: 1, gap: 3 }}><Small>{m.ago}</Small><Text bold numberOfLines={2}>{entryName(e)}</Text>{e.title.trim() !== '' && <Text dim size={15} numberOfLines={2}>{plainText(e.text)}</Text>}</View></Pressable> : <Text dim>Lo que escribas hoy volverá aquí dentro de un mes y cada año.</Text>}</Panel>;
}
