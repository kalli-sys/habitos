import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plus, Settings } from 'lucide-react-native';
import { habitsFor, isMet, ruleText, scheduleOn, statusOn, TABS, targetText, type Habit, type TabId } from '@habitos/core';
import { store } from './storage';
import { DayList, Fold, HabitRow, Home } from './panels';
import { Routines, Widgets } from './Routines';
import { Activity, Emotions, GoalMap, Goals, Health, Stats, Wheel } from './sections';
import { Entries, Favorites, Photos } from './Journal';
import { Vision } from './Vision';
import { Big, Button, CalmContext, Card, Mono, Panel, s, Text, useUi } from './ui';

export const WIDE = 720;

export function TabScreen({ id }: { id: TabId }) {
  const { c } = useUi();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= WIDE;
  const tab = TABS.find((t) => t.id === id)!;
  const [sub, setSub] = useState(tab.subs[0]!.id);
  const cur = tab.subs.find((x) => x.id === sub)!;
  const views: Record<string, ReactNode> = {
    'inicio/resumen': <Home />, 'habitos/hoy': <Today />, 'habitos/todos': <All />, 'inicio/actividad': <Activity />, 'inicio/widgets': <Widgets />, 'habitos/rutinas': <Routines />, 'habitos/estadisticas': <Stats />,
    'metas/objetivos': <Goals />, 'metas/mapa': <GoalMap />, 'metas/vision': <Vision />, 'bienestar/salud': <Health />, 'bienestar/emociones': <Emotions />, 'bienestar/rueda': <Wheel />, 'diario/entradas': <Entries />, 'diario/fotografias': <Photos />, 'diario/favoritos': <Favorites />,
  };
  const error = store.saveError();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: inset.top + 16, paddingBottom: wide ? 40 : inset.bottom + 112, paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 980, alignSelf: 'center' }}>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <View style={{ flex: 1 }}>
          <Big accessibilityRole="header" size={38}>{(id === 'inicio' ? 'Habitos' : cur.label).toLocaleUpperCase('es')}</Big>
        </View>
        {(id === 'inicio' || id === 'habitos') && <Round label="Nuevo hábito" onPress={() => router.push('/nuevo')}><Plus size={20} color={c.ink} /></Round>}
        <Round label="Ajustes" onPress={() => router.push('/ajustes')}><Settings size={20} color={c.ink2} /></Round>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {tab.subs.map((x) => <Pressable key={x.id} accessibilityRole="tab" accessibilityState={{ selected: x.id === sub }} onPress={() => setSub(x.id)}
          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 22, backgroundColor: x.id === sub ? c.card : 'transparent' }}><Mono style={{ color: x.id === sub ? c.label : c.ink2 }}>{x.label}</Mono></Pressable>)}
      </ScrollView>
      <CalmContext value={id === 'inicio' || id === 'habitos'}>
      {error && <Card><Text accessibilityRole="alert">{error}</Text></Card>}
      {views[`${id}/${sub}`] ?? <Card style={{ alignItems: 'center', paddingVertical: 48 }}>
        <Big size={30} style={{ textAlign: 'center' }}>{cur.label.toLocaleUpperCase('es')}</Big><Text dim style={{ textAlign: 'center' }}>{cur.about}</Text>
        {cur.phase && <Text dim size={14}>Se construye en la fase {cur.phase} del plan.</Text>}</Card>}
      </CalmContext>
    </ScrollView>
  );
}

function Round({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const { c } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card }}>{children}</Pressable>;
}

export function Empty() {
  const { c } = useUi();
  const router = useRouter();
  return (
    <Card style={{ paddingVertical: 48, alignItems: 'center' }}>
      <Big size={30}>EMPIEZA CON UN HÁBITO</Big>
      <Text dim style={{ textAlign: 'center' }}>Elige algo pequeño que puedas hacer hoy. Después podrás agregar todos los que quieras.</Text>
      <Button label="Crear mi primer hábito" color={c.glow} onPress={() => router.push('/nuevo')} />
    </Card>
  );
}
const useActive = () => useUi().state.habits.filter((h) => !h.archived);

function Today() {
  const { idx, today } = useUi();
  const active = useActive();
  if (!active.length) return <Empty />;
  const due = habitsFor(active, idx, today, today);
  const rest = active.filter((h) => !due.includes(h));
  return (
    <Panel title="Hábitos de hoy" meta={`${due.filter((h) => isMet(h, idx, today)).length}/${due.length}`}><View><DayList due={due} />
      {rest.length > 0 && <Fold label="Hoy no tocan" count={rest.length}>{rest.map((h) => <HabitRow key={h.id} h={h} note={statusOn(h, idx, today, today) === 'paused' ? 'En pausa' : statusOn(h, idx, today, today) === 'rest' ? 'Descanso o meta del periodo cumplida' : 'Fuera de sus fechas'} />)}</Fold>}</View></Panel>
  );
}

function All() {
  const { state, today } = useUi();
  if (!state.habits.length) return <Empty />;
  const rows = (archived: boolean) => state.habits.filter((h) => h.archived === archived).map((h) => <HabitRow key={h.id} h={h} note={[ruleText(scheduleOn(h, today).rule), targetText(h, today)].filter(Boolean).join(' · ')} />);
  const live = rows(false), old = rows(true);
  return <Panel title="Todos" meta={String(live.length)}><View>{live}{old.length > 0 && <Fold label="Archivados" count={old.length}>{old}</Fold>}</View></Panel>;
}
