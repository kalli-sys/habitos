import { useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { X } from 'lucide-react-native';
import {
  activeDayStreak, addDays, areaNames, consistency, formatDay, formatNumber, goalCalendar, goalDayText, goalPace, goalProgress, isBinary, isMet, latestWheel, monthEnd, monthStart, paceNames, statusNames, statusOn, streakOf, weekday,
  type Goal, type Habit,
} from '@habitos/core';
import { DayMark, Dial, DotYear, YearMap } from './marks';
import { capital, CheckIn, Fold, ENERGY, MOODS, Move, Sleep, streakText, Water } from './panels';
import { Empty } from './screens';
import { Sheet, useCloseSheet } from './Sheet';
import { store } from './storage';
import { Bar, Big, Card, Chip, Small, Pad, Panel, s, tap, Text, Title, useUi } from './ui';
import { Pages } from './Pages';
import { useFriends } from './Friends';
import { GoalInvites, GoalRace, GoalRaceLine, RaceCards } from './Races';

const useGo = () => {
  const router = useRouter();
  return {
    goal: (id?: string, seed?: string) => router.push({ pathname: '/meta', params: { ...(id && { id }), ...(seed && { seed }) } }),
    node: (id: string) => router.push({ pathname: '/idea', params: { id } }),
    areas: () => router.push('/areas'),
  };
};

export function Goals() {
  const { state, idx, today, toast } = useUi();
  const go = useGo(), router = useRouter(), { link } = useFriends(), [view, setView] = useState(''), seen = state.goals.find((g) => g.id === view);
  const all = state.goals.map((g) => ({ g, p: goalProgress(g, state.habits, idx, today) }));
  if (!all.length) return <Card style={{ alignItems: 'center', paddingVertical: 40 }}><Title style={{ textAlign: 'center' }}>¿Qué quieres lograr?</Title><Text dim style={{ textAlign: 'center' }}>Pon una cifra a tu meta y vincúlala con un hábito. Cada registro la hará avanzar.</Text><Pad lit label="Crear una meta" onPress={() => go.goal()} style={{ paddingHorizontal: 22 }} /></Card>;
  const add = (g: Goal, n: number) => { tap(); store.saveGoal({ ...g, manual: Math.max(0, g.manual + n) }); toast(`${g.name}: ${n > 0 ? '+' : '−'}1`, () => store.saveGoal(g)); };
  const card = ({ g, p }: { g: Goal; p: (typeof all)[number]['p'] }) => {
    const h = state.habits.find((x) => x.id === g.habitId), pace = goalPace(g, p, today), steps = g.steps.length > 0 && !h && !g.manual;
    const when = p.done || !g.due ? '' : p.daysLeft! < 0 ? ` · venció el ${formatDay(g.due, { day: 'numeric', month: 'long' })}` : ` · hasta ${formatDay(g.due, { month: 'long', year: 'numeric' })}`;
    return (
      <Card key={g.id}><Pressable accessibilityRole="button" accessibilityLabel={`${g.name}, ${p.pct} por ciento. Ver calendario`} onPress={() => setView(g.id)} style={{ gap: 8 }}>
        <Small>{areaNames[g.area]}{h ? `, con ${h.name}` : ''}</Small>
        <Title size={18}>{g.name}</Title>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}><Big size={46}>{steps ? g.steps.filter((x) => x.done).length : formatNumber(p.value)}</Big><Text dim>{steps ? `de ${g.steps.length} etapas` : `de ${formatNumber(g.target)} ${g.unit}`}</Text></View>
        {pace && <Text dim size={15}>{paceNames[pace]}</Text>}<GoalRaceLine goal={g.id} /><Bar value={p.pct / 100} /></Pressable>
        <View style={s.row}><Small style={{ flex: 1 }}>{p.pct}%{when}</Small>{!h && !steps && <><Pad label="−" name={`Restar 1 a ${g.name}`} disabled={!g.manual} onPress={() => add(g, -1)} /><Pad lit label="+" name={`Sumar 1 a ${g.name}`} onPress={() => add(g, 1)} /></>}</View></Card>
    );
  };
  const done = all.filter((x) => x.p.done);
  return <><GoalInvites /><Pages items={all.filter((x) => !x.p.done)} label="metas" gap={18}>{(shown) => shown.map(card)}</Pages>{done.length > 0 && <><Title size={18}>Cumplidas</Title><Pages items={done} label="metas cumplidas" gap={18}>{(shown) => shown.map(card)}</Pages></>}<View style={[s.row, { gap: 10 }]}><Pad label="Nueva meta" onPress={() => go.goal()} style={{ flex: 1 }} />{link && done.length < all.length && <Pad label="Competir" onPress={() => router.push({ pathname: '/amigos', params: { goal: '' } })} style={{ flex: 1 }} />}</View>{seen && <GoalView goal={seen} onClose={() => setView('')} onEdit={() => go.goal(seen.id)} />}</>;
}

const longDay = (d: string) => { const t = formatDay(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return t.charAt(0).toLocaleUpperCase('es') + t.slice(1); };
/** Una meta por dentro: su avance y un calendario por año, con un punto por día. */
function GoalView({ goal: g, onClose, onEdit }: { goal: Goal; onClose: () => void; onEdit: () => void }) {
  const { state, idx, today, c } = useUi(), p = goalProgress(g, state.habits, idx, today), h = state.habits.find((x) => x.id === g.habitId), pace = goalPace(g, p, today), steps = g.steps.length > 0 && !h && !g.manual;
  const years = useMemo(() => goalCalendar(g, state.habits, idx, today), [g, state.habits, idx, today]), [day, setDay] = useState(today), at = years.flatMap((y) => y.days).find((x) => x.day === day);
  const add = (n: number) => { tap(); store.saveGoal({ ...g, manual: Math.max(0, g.manual + n) }); setDay(today); };
  const key = (label: string, some = false, none = false) => <View key={label} style={[s.row, { gap: 7 }]}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: none ? c.track : c.glow, opacity: some ? 0.5 : 1 }} /><Text dim size={14}>{label}</Text></View>;
  return (
    <Sheet title={g.name} onClose={onClose}>
      <View style={{ gap: 12 }}><View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 }}><Big size={56}>{steps ? g.steps.filter((x) => x.done).length : formatNumber(p.value)}</Big><Text dim>{steps ? `de ${g.steps.length} etapas` : `de ${formatNumber(g.target)} ${g.unit}`}</Text></View><Bar value={p.pct / 100} />
        <View style={s.row}><Text dim size={15} style={{ flex: 1 }}>{[`${p.pct}%`, pace && paceNames[pace], g.due && !p.done && `hasta ${formatDay(g.due, { month: 'long', year: 'numeric' })}`].filter(Boolean).join(' · ')}</Text>{!h && !steps && <><Pad label="−" name="Restar 1" disabled={!g.manual} onPress={() => add(-1)} /><Pad lit label="+" name="Sumar 1" onPress={() => add(1)} /></>}</View></View>
      {steps && <Pages items={g.steps} label="etapas" gap={0}>{(shown) => shown.map((x) => <Pressable key={x.id} accessibilityRole="checkbox" accessibilityState={{ checked: x.done }} accessibilityLabel={x.name} onPress={() => { tap(); store.saveGoal({ ...g, steps: g.steps.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)) }); }} style={[s.row, { minHeight: 48 }]}><View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: x.done ? c.ok : c.ink3, backgroundColor: x.done ? c.ok : 'transparent' }} /><Text dim={x.done} style={{ flex: 1 }}>{x.name}</Text></Pressable>)}</Pages>}
      <View accessibilityLiveRegion="polite" style={{ gap: 2, minHeight: 46 }}><Text bold>{day === today ? 'Hoy' : longDay(day)}</Text>{at && <Text dim size={15}>{goalDayText(at, g, h, formatNumber)}</Text>}</View>
      <Pages items={years} label="años" gap={24}>{(shown) => shown.map((y) => <DotYear key={y.year} y={y} day={day} onDay={setDay} />)}</Pages>
      <View style={[s.wrap, { columnGap: 18 }]}>{key('Cumplido')}{h && !isBinary(h.kind) && key('Con avance', true)}{key('Sin registro', false, true)}</View>
      <GoalRace goal={g} done={p.done} />
      <EditGoal run={onEdit} />
    </Sheet>
  );
}
const EditGoal = ({ run }: { run: () => void }) => { const close = useCloseSheet(); return <Pad label="Editar meta" onPress={() => close(run)} style={{ minHeight: 50, borderRadius: 25 }} />; };

export function Wheel() {
  const { state, today, c, toast } = useUi();
  const go = useGo();
  const [compare, setCompare] = useState('');
  const areas = state.areas, n = areas.length, now = latestWheel(state, today), R = 100;
  const past = state.wheels.filter((w) => w !== now).sort((a, b) => (a.day < b.day ? 1 : -1)), old = past.find((w) => w.day === compare);
  const at = (i: number, r: number) => { const t = (i / n) * 2 * Math.PI - Math.PI / 2; return [Math.cos(t) * r, Math.sin(t) * r] as const; };
  const half = Math.PI / n, [wide, setWide] = useState(0);
  /** Porción del área `i` hasta el radio `r`; `arc` deja solo el borde. */
  const slice = (i: number, r: number, arc = false) => { const t = (i / n) * 2 * Math.PI - Math.PI / 2, a = t - half, b = t + half; return `${arc ? 'M' : 'M0 0L'}${Math.cos(a) * r} ${Math.sin(a) * r}A${r} ${r} 0 0 1 ${Math.cos(b) * r} ${Math.sin(b) * r}${arc ? '' : 'Z'}`; };
  const rated = areas.filter((a) => now?.scores[a.id]), avg = rated.reduce((x, a) => x + now!.scores[a.id]!, 0) / (rated.length || 1);
  const low = rated.length === n ? [...rated].sort((a, b) => now!.scores[a.id]! - now!.scores[b.id]!)[0] : undefined;
  const set = (id: string, v: number) => { tap(); store.setScore(today, id, v); };
  const touch = (e: GestureResponderEvent) => {
    const k = 330 / wide, x = e.nativeEvent.locationX * k - 165, y = e.nativeEvent.locationY * k - 142, far = Math.hypot(x, y);
    if (!wide || far > R + 12) return;
    const a = areas[(Math.round(((Math.atan2(y, x) + Math.PI / 2) / (2 * Math.PI)) * n) + n) % n]!, v = Math.min(10, Math.max(1, Math.ceil((far / R) * 10)));
    set(a.id, v); toast(`${a.name}: ${v} de 10`);
  };
  return (
    <>
      <Panel title="Rueda de la vida" meta={rated.length ? `promedio ${formatNumber(avg)}` : undefined}>
        <View testID="rueda" accessible accessibilityRole="image" accessibilityLabel={`Rueda de la vida. ${areas.map((a) => `${a.name} ${now?.scores[a.id] ?? 'sin calificar'}`).join(', ')}`} onLayout={(e) => setWide(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true} onResponderRelease={touch} style={{ width: '100%', maxWidth: 560, alignSelf: 'center', aspectRatio: 330 / 284 }}>
          <Svg width="100%" height="100%" viewBox="-165 -142 330 284" pointerEvents="none">
            {areas.map((a, i) => <Path key={a.id} d={slice(i, R)} fill={c.track} stroke={c.card} strokeWidth={2} />)}
            {areas.map((a, i) => { const v = now?.scores[a.id] ?? 0; return v > 0 && <Path key={a.id} d={slice(i, v * 10)} fill={a.id !== low?.id ? c.glow : c.lime} stroke={c.card} strokeWidth={2} />; })}
            {[2, 4, 6, 8].map((k) => <Circle key={k} r={k * 10} fill="none" stroke={c.card} strokeOpacity={0.55} strokeWidth={0.8} />)}
            {old && areas.map((a, i) => { const v = old.scores[a.id] ?? 0; return v > 0 && <Path key={a.id} d={slice(i, v * 10, true)} fill="none" stroke={c.ink} strokeWidth={1.4} strokeDasharray={[4, 3]} />; })}
            {areas.map((a, i) => { const [lx, y] = at(i, R + 13), ly = y + (y < -60 ? -13 : y > 60 ? 6 : -2), side = Math.abs(lx) < 12 ? 'middle' : lx > 0 ? 'start' : 'end'; return <G key={a.id}>
              <SvgText x={lx} y={ly} fontSize={11} fontFamily="Outfit_400Regular" fill={c.ink2} textAnchor={side}>{a.name.length > 14 ? `${a.name.slice(0, 13)}…` : a.name}</SvgText><SvgText x={lx} y={ly + 13} fontSize={13} fontFamily="Outfit_500Medium" fill={c.ink} textAnchor={side}>{now?.scores[a.id] ?? '–'}</SvgText></G>; })}
          </Svg></View>
        {low ? <><Text>La más baja ahora: <Text bold>{low.name}</Text>. Empieza por ahí.</Text><Pad label="Crear una meta" onPress={() => go.goal(undefined, `Mejorar ${low.name.toLocaleLowerCase('es')}`)} /></> : <Text dim>Califica cada área del 1 al 10 para ver tu equilibrio.</Text>}
        {past.length > 0 && <><Small>Comparar con</Small><Pages items={past} label="ruedas anteriores">{(shown) => <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, margin: -10 }} contentContainerStyle={{ gap: 7, padding: 10 }}>{shown.map((w) => <Chip key={w.day} label={formatDay(w.day, { day: 'numeric', month: 'short', year: 'numeric' })} on={w === old} onPress={() => setCompare(w === old ? '' : w.day)} />)}</ScrollView>}</Pages></>}
      </Panel>
      <Card><Fold label="Calificar con barras">
        {areas.map((a) => { const v = now?.scores[a.id] ?? 0; return (
          <View key={a.id}><View style={[s.row, { justifyContent: 'space-between' }]}><Text bold size={15}>{a.name}</Text><Big size={22}>{v || '–'}</Big></View>
            <View accessible accessibilityRole="adjustable" accessibilityLabel={a.name} accessibilityValue={{ min: 1, max: 10, now: v || undefined, text: v ? `${v} de 10` : 'sin calificar' }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => set(a.id, Math.min(10, Math.max(1, v + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))} style={{ flexDirection: 'row' }}>
              {Array.from({ length: 10 }, (_, i) => <Pressable key={i} testID={`${a.id}-${i + 1}`} onPress={() => set(a.id, i + 1)} style={{ flex: 1, height: 44, justifyContent: 'center', paddingHorizontal: 2 }}><View style={{ height: 22, borderRadius: 2, backgroundColor: i < v ? c.glow : c.track }} /></Pressable>)}</View></View>); })}</Fold>
        <Pad label="Cambiar áreas" onPress={go.areas} /></Card>
    </>
  );
}

export function Health() {
  const { state } = useUi();
  const wide = useWindowDimensions().width >= 900;
  const list = state.habits.filter((h) => !h.archived && !isBinary(h.kind) && h.kind !== 'limit' && h.kind !== 'reduction');
  const cards = [...list.filter((h) => h.area === 'water').map((h) => <Water key={h.id} h={h} />), <Sleep key="sleep" />, ...list.filter((h) => h.area === 'health' || h.area === 'wellness').map((h) => <Move key={h.id} h={h} />)];
  return <Pages items={cards} label="salud" gap={18}>{(shown) => wide ? <View style={{ flexDirection: 'row', gap: 14 }}>{[0, 1].map((k) => <View key={k} style={{ flex: 1, gap: 14 }}>{shown.filter((_, i) => i % 2 === k)}</View>)}</View> : shown}</Pages>;
}

export function Emotions() {
  const { state, today, c } = useUi();
  const [pick, setPick] = useState(today);
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)), by = new Map(state.checkins.map((x) => [x.day, x])), sel = by.get(pick);
  const [W, setW] = useState(0), H = 150, x = (i: number) => ((i + 0.5) / 30) * W, y = (v: number) => H - 12 - ((v - 1) / 4) * (H - 24);
  // Un día sin registro corta la línea: no se inventa lo que pasó en medio.
  let path = '', open = false;
  days.forEach((d, i) => { const m = by.get(d)?.mood; if (m) path += `${open ? 'L' : 'M'}${x(i)} ${y(m)}`; open = Boolean(m); });
  return (
    <><CheckIn />
      <Panel title="Últimos 30 días" meta="ánimo"><Small size={11}>{MOODS[4]}</Small>
        <View style={{ height: H }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>{W > 0 && <Svg width={W} height={H} style={{ position: 'absolute' }}>{[1, 2, 3, 4, 5].map((v) => <Line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke={c.line} />)}<Path d={path || 'M0 0'} fill="none" stroke={c.glow} strokeWidth={2} />
          {days.map((d, i) => { const m = by.get(d)?.mood; return m ? <Circle key={d} cx={x(i)} cy={y(m)} r={d === pick ? 6 : 3.5} fill={d === pick ? c.ink : c.glow} /> : null; })}</Svg>}
          <View style={{ flexDirection: 'row', height: H }}>{days.map((d) => { const m = by.get(d)?.mood; return <Pressable key={d} accessibilityRole="button" accessibilityLabel={`${formatDay(d)}: ${m ? MOODS[m - 1] : 'sin registro'}`} onPress={() => setPick(d)} style={{ flex: 1 }} />; })}</View></View>
        <Small size={11}>{MOODS[0]}</Small>
        <Text><Text bold>{formatDay(pick)}. </Text>{sel?.mood ? `Ánimo: ${MOODS[sel.mood - 1]!.toLowerCase()}` : 'Sin registro de ánimo'}{sel?.energy ? ` · Energía: ${ENERGY[sel.energy - 1]!.toLowerCase()}` : ''}</Text>
      </Panel></>
  );
}

export function Stats() {
  const { state, idx, today, c, toast } = useUi();
  const router = useRouter();
  const active = state.habits.filter((h) => !h.archived);
  const [pick, setPick] = useState(''), [month, setMonth] = useState(monthStart(today));
  const screen = useWindowDimensions().width;
  if (!active.length) return <Empty />;
  const one = active.find((h) => h.id === pick), shown = one ? [one] : active, end = monthEnd(month), last = addDays(month, -1);
  const rate = (from: string, to: string) => { const r = shown.map((h) => consistency(h, idx, from, to, today)), due = r.reduce((a, x) => a + x.due, 0), done = r.reduce((a, x) => a + x.done, 0); return { due, done, pct: due ? Math.round((done / due) * 100) : null }; };
  const now = rate(month, end), before = rate(monthStart(last), last), st = one ? streakOf(one, idx, today) : { ...activeDayStreak(active, idx, today), unit: 'días' };
  const days = Array.from({ length: Number(end.slice(8)) }, (_, i) => addDays(month, i));
  // Los límites y reducciones piden una cantidad: se registran en el detalle.
  const mark = (h: Habit, d: string) => {
    if (h.kind === 'limit' || h.kind === 'reduction') { router.push({ pathname: '/habito/[id]', params: { id: h.id } }); return; }
    const old = idx.get(h.id)?.get(d), met = isMet(h, idx, d);
    tap(); store.toggle(h, d, !met); toast(`${h.name}, ${formatDay(d, { day: 'numeric', month: 'long' })}: ${met ? 'registro quitado' : 'completado'}`, () => store.setDay(h.id, d, old ?? null));
  };
  const roomy = screen >= 760, dial = screen < 360 ? 112 : roomy ? 160 : 136, by = now.pct !== null && before.pct !== null ? now.pct - before.pct : null;
  const figure = (label: string, big: number, unit: string, part: number, note: ReactNode) => <View style={{ flexGrow: 1, flexBasis: roomy ? 0 : 'auto', gap: 6 }}><Text dim size={15}>{label}</Text><Big size={31} style={{ fontWeight: '300' }}>{big}<Small size={12.5}> {unit}</Small></Big><View style={{ height: 4, borderRadius: 2, backgroundColor: c.track, overflow: 'hidden' }}><View style={{ width: `${Math.min(1, part) * 100}%`, height: 4, borderRadius: 2, backgroundColor: c.glow }} /></View>{note !== '' && <Text size={13.5} style={{ color: c.ink3 }}>{note}</Text>}</View>;
  return (
    <>
      {one && <View style={s.row}><Pad label="‹ Todos" name="Volver a todos los hábitos" onPress={() => setPick('')} style={{ paddingHorizontal: 16 }} /><Text bold style={{ flex: 1 }}>{one.name}</Text></View>}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: roomy ? 36 : 20 }}>
        <View style={{ width: dial, height: dial, alignItems: 'center', justifyContent: 'center' }}><Dial pct={now.pct ?? 0} size={dial} /><Big size={dial * 0.34} maxFontSizeMultiplier={1}>{now.pct ?? '–'}{now.pct !== null && <Big size={dial * 0.14} maxFontSizeMultiplier={1}>%</Big>}</Big><Text dim size={13} maxFontSizeMultiplier={1.1}>Constancia</Text></View>
        <View style={{ flex: 1, gap: 18, flexDirection: roomy ? 'row' : 'column' }}>
          {figure('Racha', st.current, streakText(st.current, st.unit).split(' ')[1]!, st.best ? st.current / st.best : 0, st.best > st.current ? `La mejor: ${streakText(st.best, st.unit)}` : st.best ? 'Es tu mejor racha' : 'Empieza hoy')}
          {figure('Completados', now.done, now.due ? `de ${now.due}` : '', (now.pct ?? 0) / 100, by === null ? '' : by ? <><Text size={13.5} style={{ color: by > 0 ? c.label : c.ink2 }}>{by > 0 ? '+' : '−'}{Math.abs(by)}</Text> {Math.abs(by) === 1 ? 'punto' : 'puntos'} que el mes anterior</> : 'Igual que el mes anterior')}</View></Card>
      {!one && <RaceCards />}
      <Panel title={capital(formatDay(month, { month: 'long', year: 'numeric' }))}>
        <View style={s.row}><Pad label="‹ Anterior" name="Mes anterior" onPress={() => setMonth(monthStart(last))} style={{ flex: 1 }} /><Pad label="Siguiente ›" name="Mes siguiente" disabled={end >= today} onPress={() => setMonth(addDays(end, 1))} style={{ flex: 1 }} /></View>
        {one ? <View><View style={{ flexDirection: 'row' }}>{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <Small key={i} style={{ width: `${100 / 7}%`, textAlign: 'center' }}>{d}</Small>)}</View><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Array.from({ length: weekday(month) }, (_, i) => <View key={i} style={{ width: `${100 / 7}%` }} />)}
          {days.map((d) => { const z = statusOn(one, idx, d, today); return <Pressable key={d} disabled={d > today || d < one.start} accessibilityRole="button" accessibilityLabel={`${formatDay(d)}: ${statusNames[z]}`} onPress={() => mark(one, d)} style={{ width: `${100 / 7}%`, height: 52, alignItems: 'center', justifyContent: 'center', gap: 3 }}><Small size={12}>{Number(d.slice(8))}</Small><DayMark status={z} color={c.glow} size={22} /></Pressable>; })}</View></View>
          : <Pages items={active} label="hábitos del mes">{(some) => <MonthGrid habits={some} days={days} onName={setPick} onMark={mark} />}</Pages>}
      </Panel>
      <Panel title="Mapa de constancia" meta="12 meses"><YearMap habits={shown} /></Panel>
      <Fold label="Ver registros por día"><Records habits={shown} /></Fold>
    </>
  );
}

/** Cuadrícula del mes: los nombres quedan fijos y cada cuadro marca o desmarca ese día. */
function MonthGrid({ habits, days, onName, onMark }: { habits: Habit[]; days: string[]; onName: (id: string) => void; onMark: (h: Habit, d: string) => void }) {
  const { idx, today, c } = useUi();
  const box = useRef<ComponentRef<typeof ScrollView>>(null), wide = useRef(0), first = days[0]!, W = 36, row = { height: 46, justifyContent: 'center' } as const;
  // Empieza mostrando los días más recientes.
  const recent = () => { const i = days.indexOf(today); box.current?.scrollTo({ x: i < 0 ? 0 : Math.max(0, (i + 1) * W - wide.current), animated: false }); };
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: 124, paddingTop: 24 }}>{habits.map((h) => { const r = consistency(h, idx, first, days[days.length - 1]!, today); return <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.name}: ${r.pct === null ? 'sin datos' : `${r.pct} por ciento`}. Ver su mes`} onPress={() => onName(h.id)} style={row}><Text bold size={14.5} numberOfLines={1}>{h.name}</Text><Small size={12.5}>{r.pct === null ? 'sin datos' : `${r.pct}%`}</Small></Pressable>; })}</View>
      <ScrollView key={first} ref={box} horizontal showsHorizontalScrollIndicator={false} onLayout={(e) => { wide.current = e.nativeEvent.layout.width; recent(); }} onContentSizeChange={recent} style={{ flex: 1, marginRight: -20 }}>
        {days.map((d) => <View key={d} style={{ width: W }}><Small size={12.5} style={{ height: 24, textAlign: 'center', ...(d === today && { color: c.ink, fontWeight: '700' }) }}>{Number(d.slice(8))}</Small>
          {habits.map((h) => { const z = statusOn(h, idx, d, today), off = d > today || d < h.start, quiet = z === 'rest' || z === 'paused' || z === 'none'; return (
            <Pressable key={h.id} disabled={off} accessibilityRole="button" accessibilityLabel={`${h.name}, ${formatDay(d)}: ${statusNames[z]}`} onPress={() => onMark(h, d)} style={[row, { alignItems: 'center', opacity: off ? 0.35 : 1 }]}>
              {quiet ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.track }} /> : <View style={{ width: 25, height: 29, borderRadius: 7, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: z === 'completed' ? c.glow : c.track }}>{z === 'partial' && <View style={{ height: '50%', backgroundColor: c.glow }} />}</View>}</Pressable>); })}</View>)}
      </ScrollView>
    </View>
  );
}

/** Lo registrado día por día, para revisar cantidades o quitar un error. */
function Records({ habits }: { habits: Habit[] }) {
  const { state, today, c, toast } = useUi();
  const by = new Map(habits.map((h) => [h.id, h])), logs = state.logs.filter((l) => !l.deleted && l.day <= today && by.has(l.habitId)).sort((a, b) => b.day.localeCompare(a.day));
  if (!logs.length) return <Text dim>Todavía no hay registros.</Text>;
  return (
    <Pages items={logs} label="registros" filter={habits.length === 1 ? habits[0]!.id : ''}>
      {(shown) => [...new Set(shown.map((l) => l.day))].map((d) => <View key={d} style={{ marginTop: 8 }}><Text bold>{d === today ? 'Hoy' : capital(formatDay(d))}</Text>{shown.filter((l) => l.day === d).map((l) => { const h = by.get(l.habitId)!; return <View key={l.id} style={[s.row, { minHeight: 44 }]}><Text dim style={{ flex: 1 }}>{h.name}</Text><Small>{isBinary(h.kind) ? 'Completado' : `${formatNumber(l.value)} ${h.unit}`}</Small>
        <Pressable accessibilityRole="button" accessibilityLabel={`Quitar registro de ${h.name}`} onPress={() => { store.removeLog(l.id); toast(`${h.name}: registro quitado`, () => store.restoreLog(l.id)); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><X size={17} strokeWidth={1.7} color={c.ink3} /></Pressable></View>; })}</View>)}
    </Pages>
  );
}
