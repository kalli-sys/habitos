import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Settings } from 'lucide-react-native';
import { dayProgress, formatDay, greeting, openSubs, ruleText, scheduleOn, statusOn, TABS, targetText, type Habit, type TabId } from '@habitos/core';
import { store } from './storage';
import { capital, DayList, DayStrip, Fold, HabitRow, Home } from './panels';
import { Routines } from './Routines';
import { Emotions, GoalMap, Goals, Health, Stats, Wheel } from './sections';
import { Entries, Favorites, Photos } from './Journal';
import { Vision } from './Vision';
import { Button, Card, Panel, s, Text, Title, useUi } from './ui';

export const WIDE = 720;

export function TabScreen({ id }: { id: TabId }) {
  const { c } = useUi();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= WIDE;
  const { state, today } = useUi();
  const tab = TABS.find((t) => t.id === id)!, subs = openSubs(tab);
  const [sub, setSub] = useState(subs[0]!.id);
  const home = id === 'inicio' && sub === 'resumen';
  const cur = subs.find((x) => x.id === sub)!;
  const views: Record<string, ReactNode> = {
    'inicio/resumen': <Home />, 'habitos/hoy': <MyHabits />, 'habitos/estadisticas': <Stats />,
    'metas/objetivos': <Goals />, 'metas/mapa': <GoalMap />, 'metas/vision': <Vision />, 'bienestar/salud': <Health />, 'bienestar/emociones': <Emotions />, 'bienestar/rueda': <Wheel />, 'diario/entradas': <Entries />, 'diario/fotografias': <Photos />, 'diario/favoritos': <Favorites />,
  };
  const error = store.saveError();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: inset.top + 20, paddingBottom: wide ? 40 : inset.bottom + 112, paddingHorizontal: 18, gap: 18, width: '100%', maxWidth: 980, alignSelf: 'center' }}>
      <View style={[s.row, { alignItems: 'flex-start' }]}>
        <View style={{ flex: 1, gap: 4 }}><Title size={32}>{home ? `${greeting(new Date().getHours())}${state.settings.name && `, ${state.settings.name}`}` : tab.label}</Title>
          <Text dim>{home ? capital(formatDay(today)) : cur.hint}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Ajustes" onPress={() => router.push('/ajustes')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Settings size={21} strokeWidth={1.6} color={c.ink2} /></Pressable>
      </View>
      {subs.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -18, borderBottomWidth: 1, borderColor: `${c.ink}14` }} contentContainerStyle={{ paddingHorizontal: 18, gap: 24 }}>
        {subs.map((x) => { const on = x.id === sub; return <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setSub(x.id)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text bold style={{ color: on ? c.ink : c.ink3 }}>{x.label}</Text><View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1.5, borderRadius: 1, backgroundColor: on ? c.ink : 'transparent' }} /></Pressable>; })}
      </ScrollView>}
      {error && <Card><Text accessibilityRole="alert">{error}</Text></Card>}
      {views[`${id}/${sub}`]}
    </ScrollView>
  );
}

export function Empty() {
  const { c } = useUi();
  const router = useRouter();
  return (
    <Card style={{ paddingVertical: 48, alignItems: 'center' }}>
      <Title style={{ textAlign: 'center' }}>Empieza con un hábito</Title>
      <Text dim style={{ textAlign: 'center' }}>Elige algo pequeño que puedas hacer hoy. Después podrás agregar todos los que quieras.</Text>
      <Button label="Crear mi primer hábito" color={c.glow} onPress={() => router.push('/nuevo')} />
    </Card>
  );
}
/** Los hábitos del día, las rutinas y la lista completa, en una sola pantalla. */
function MyHabits() {
  const { state, idx, today } = useUi();
  const wide = useWindowDimensions().width >= 960;
  const active = state.habits.filter((h) => !h.archived), old = state.habits.filter((h) => h.archived), [day, setDay] = useState(today);
  if (!state.habits.length) return <Empty />;
  const { due, done } = dayProgress(active, idx, day, today);
  const listed = (h: Habit) => <HabitRow key={h.id} h={h} note={[!h.archived && statusOn(h, idx, today, today) === 'paused' && 'En pausa', ruleText(scheduleOn(h, today).rule), targetText(h, today)].filter(Boolean).join(' · ')} />;
  return (
    <><DayStrip day={day} onPick={setDay} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 18 }}>
        <View style={wide && { flex: 1.15 }}><Panel title={day === today ? 'Hoy' : capital(formatDay(day))} meta={`${done} de ${due.length}`}>{due.length ? <DayList due={due} day={day} /> : <Text dim>Este día no toca ningún hábito.</Text>}</Panel></View>
        <View style={[{ gap: 12 }, wide && { flex: 1 }]}>{active.length > 0 && <Routines />}
          <View style={{ paddingHorizontal: 4 }}><Fold label="Todos mis hábitos" count={active.length}>{active.map(listed)}{old.length > 0 && <Fold label="Archivados" count={old.length}>{old.map(listed)}</Fold>}</Fold></View></View>
      </View></>
  );
}
