import { useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Settings } from 'lucide-react-native';
import { dayProgress, formatDay, greeting, openSubs, ruleText, scheduleOn, startText, statusOn, TABS, targetText, type Habit, type TabId } from '@habitos/core';
import { store } from './storage';
import { capital, DayList, DayStrip, Fold, HabitRow, Home } from './panels';
import { Routines } from './Routines';
import { Emotions, Goals, Health, Stats, Wheel } from './sections';
import { Hold, Pages, Roll, ToTop, useToTop } from './Pages';
import { Entries, Favorites, Photos } from './Journal';
import { GoalMap } from './GoalMap';
import { useFriends } from './Friends';
import { Letters, useUnread } from './Letters';
import { Memories } from './Memories';
import { Places } from './Places';
import { Vision } from './Vision';
import { Button, Card, Glass, Label, Panel, s, Segment, Text, Title, useUi } from './ui';

export const WIDE = 720;

export function TabScreen({ id }: { id: TabId }) {
  const { c } = useUi();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= WIDE;
  const { state, today } = useUi(), asks = useFriends().asks.length, unread = useUnread();
  const tab = TABS.find((t) => t.id === id)!, subs = openSubs(tab);
  const [sub, setSub] = useState(subs[0]!.id);
  // Un enlace puede pedir una subpestaña; `at` distingue dos peticiones iguales.
  const ask = useLocalSearchParams<{ sub?: string; at?: string }>(), [seen, setSeen] = useState<string>();
  if (ask.at !== seen) { setSeen(ask.at); const to = subs.find((x) => x.id === ask.sub); if (to) setSub(to.id); }
  const home = id === 'inicio' && sub === 'resumen';
  const cur = subs.find((x) => x.id === sub)!;
  const views: Record<string, ReactNode> = {
    'inicio/resumen': <Home />, 'habitos/hoy': <MyHabits />, 'habitos/estadisticas': <Stats />,
    'metas/objetivos': <Goals />, 'metas/mapa': <GoalMap />, 'metas/vision': <Vision />, 'bienestar/salud': <Health />, 'bienestar/emociones': <Emotions />, 'bienestar/rueda': <Wheel />, 'diario/entradas': <Entries />, 'diario/fotografias': <Photos />, 'diario/lugares': <Places />, 'diario/cartas': <Letters />, 'diario/recuerdos': <Memories />, 'diario/favoritos': <Favorites />,
  };
  const { box, toTop, roll, onScroll } = useToTop(inset.top + 60);
  const [held, setHeld] = useState(false);
  const error = store.saveError();
  const [y] = useState(() => new Animated.Value(0)), shown = y.interpolate({ inputRange: [34, 58], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}><Roll.Provider value={roll}><Hold.Provider value={setHeld}><ToTop.Provider value={toTop}><Animated.ScrollView ref={box} scrollEnabled={!held} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: Platform.OS !== 'web', listener: onScroll })} scrollEventThrottle={16} style={{ flex: 1 }} contentContainerStyle={{ paddingTop: inset.top + 20, paddingBottom: wide ? 40 : inset.bottom + 112, paddingHorizontal: 18, gap: 18, width: '100%', maxWidth: 980, alignSelf: 'center' }}>
      <View style={{ gap: 4 }}><View style={[s.row, { alignItems: 'flex-start' }]}>
        <View style={{ flex: 1, gap: 4 }}><View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Label numberOfLines={1}>{subs.length > 1 ? `Habitos / ${tab.label} / ${cur.label}` : `Habitos / ${tab.label}`}</Label></View><Title size={34}>{home ? `${greeting(new Date().getHours())}${state.settings.name.trim() && `, ${state.settings.name.trim()}`}` : tab.label}</Title></View>
        <Pressable accessibilityRole="button" accessibilityLabel={asks ? `Ajustes, ${asks === 1 ? '1 solicitud' : `${asks} solicitudes`} de amistad` : 'Ajustes'} onPress={() => router.push('/ajustes')} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.key, boxShadow: c.lift }}><Settings size={19} strokeWidth={1.6} color={c.ink} />{asks > 0 && <View style={{ position: 'absolute', top: 2, right: 2, width: 10, height: 10, borderRadius: 5, backgroundColor: c.glow }} />}</Pressable>
      </View>
        <Text dim>{home ? capital(formatDay(today)) : cur.hint}</Text>{home && !state.settings.name.trim() && <Pressable accessibilityRole="button" onPress={() => router.push('/ajustes')} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text dim style={{ textDecorationLine: 'underline' }}>¿Cómo te llamas?</Text></Pressable>}</View>
      {subs.length > 1 && <Segment tabs label={tab.label} value={sub} options={subs.map((x) => [x.id, x.label])} counts={{ cartas: unread }} onPick={setSub} style={{ width: '100%', maxWidth: 480 }} />}
      {error && <Card><Text accessibilityRole="alert">{error}</Text></Card>}
      {views[`${id}/${sub}`]}
    </Animated.ScrollView></ToTop.Provider></Hold.Provider></Roll.Provider>
      {!wide && <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', top: 0, left: 0, right: 0, height: inset.top + 46, paddingTop: inset.top, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderBottomWidth: 1, borderColor: c.line, opacity: shown }}><Glass /><Text size={17} style={{ fontWeight: '600' }}>{tab.label}</Text></Animated.View>}
    </View>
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
  const listed = (h: Habit) => <HabitRow key={h.id} h={h} note={[!h.archived && statusOn(h, idx, today, today) === 'paused' && 'En pausa', startText(h, today), ruleText(scheduleOn(h, today).rule), targetText(h, today)].filter(Boolean).join(' · ')} />;
  return (
    <><DayStrip day={day} onPick={setDay} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 18 }}>
        <View style={wide && { flex: 1.15 }}><Panel title={day === today ? 'Hoy' : capital(formatDay(day))} meta={`${done} de ${due.length}`}>{due.length ? <DayList due={due} day={day} /> : <Text dim>Este día no toca ningún hábito.</Text>}</Panel></View>
        <View style={[{ gap: 12 }, wide && { flex: 1 }]}>{active.length > 0 && <Routines />}
          <View style={{ paddingHorizontal: 4 }}><Fold label="Todos mis hábitos" count={active.length}><Pages items={active} label="hábitos" gap={0}>{(shown) => shown.map(listed)}</Pages>{old.length > 0 && <Fold label="Archivados" count={old.length}><Pages items={old} label="hábitos archivados" gap={0}>{(shown) => shown.map(listed)}</Pages></Fold>}</Fold></View></View>
      </View></>
  );
}
