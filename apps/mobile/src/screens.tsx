import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Settings } from 'lucide-react-native';
import { dayProgress, formatDay, greeting, openSubs, ruleText, scheduleOn, statusOn, TABS, targetText, type Habit, type TabId } from '@habitos/core';
import { store } from './storage';
import { capital, DayList, DayStrip, Fold, HabitRow, Home } from './panels';
import { Routines, Widgets } from './Routines';
import { Activity, Emotions, GoalMap, Goals, Health, Stats, Wheel } from './sections';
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
    'inicio/resumen': <Home />, 'habitos/hoy': <Today />, 'habitos/todos': <All />, 'inicio/actividad': <Activity />, 'inicio/widgets': <Widgets />, 'habitos/rutinas': <Routines />, 'habitos/estadisticas': <Stats />,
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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -18, borderBottomWidth: 1, borderColor: `${c.ink}14` }} contentContainerStyle={{ paddingHorizontal: 18, gap: 24 }}>
        {subs.map((x) => { const on = x.id === sub; return <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setSub(x.id)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text bold style={{ color: on ? c.ink : c.ink3 }}>{x.label}</Text><View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1.5, borderRadius: 1, backgroundColor: on ? c.ink : 'transparent' }} /></Pressable>; })}
      </ScrollView>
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
const useActive = () => useUi().state.habits.filter((h) => !h.archived);

function Today() {
  const { idx, today } = useUi();
  const active = useActive(), [day, setDay] = useState(today);
  if (!active.length) return <Empty />;
  const { due, done } = dayProgress(active, idx, day, today), rest = active.filter((h) => !due.includes(h));
  const why = (h: Habit) => { const x = statusOn(h, idx, day, today); return x === 'paused' ? 'En pausa' : x === 'rest' ? 'Descanso o meta del periodo cumplida' : 'Fuera de sus fechas'; };
  return (
    <><DayStrip day={day} onPick={setDay} />
      <Panel title={day === today ? 'Hoy' : capital(formatDay(day))} meta={`${done} de ${due.length}`}><View><DayList due={due} day={day} />
        {rest.length > 0 && <Fold label="No tocan este día" count={rest.length}>{rest.map((h) => <HabitRow key={h.id} h={h} note={why(h)} />)}</Fold>}</View></Panel></>
  );
}

function All() {
  const { state, today } = useUi();
  if (!state.habits.length) return <Empty />;
  const rows = (archived: boolean) => state.habits.filter((h) => h.archived === archived).map((h) => <HabitRow key={h.id} h={h} note={[ruleText(scheduleOn(h, today).rule), targetText(h, today)].filter(Boolean).join(' · ')} />);
  const live = rows(false), old = rows(true);
  return <Panel title="Todos" meta={String(live.length)}><View>{live}{old.length > 0 && <Fold label="Archivados" count={old.length}>{old}</Fold>}</View></Panel>;
}
