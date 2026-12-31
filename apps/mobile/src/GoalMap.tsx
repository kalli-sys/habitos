import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, ChevronDown, ChevronRight, Pencil, Plus } from 'lucide-react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { branchesOf, formatNumber, goalProgress, mapProgress, type MapNode } from '@habitos/core';
import { Pages } from './Pages';
import { randomUUID, store } from './storage';
import { Bar, Big, Card, Pad, s, Small, tap, Text, Title, useUi } from './ui';

const AROUND = 10;
/** El enfoque al centro y sus áreas alrededor. Al elegir una, el círculo gira hacia ella y se abren su meta y sus ideas. */
export function GoalMap() {
  const { state, idx, today, c, still } = useUi(), router = useRouter(), screen = useWindowDimensions().width;
  const [pick, setPick] = useState(''), [page, setPage] = useState(0), [width, setWidth] = useState(0);
  const root = state.map.find((n) => !n.parent), areas = root ? branchesOf(state.map, root.id) : [];
  // Cada vuelta del círculo muestra hasta diez áreas; con más, un botón pasa a las siguientes.
  const turns = Math.max(1, Math.ceil(areas.length / AROUND)), turn = Math.min(page, turns - 1), shown = areas.slice(turn * AROUND, (turn + 1) * AROUND), slots = shown.length + 1;
  const on = pick === root?.id ? null : shown.find((n) => n.id === pick) ?? shown[0] ?? null;
  const goalAngle = -(on ? shown.indexOf(on) : 0) * (360 / slots), [spin] = useState(() => new Animated.Value(goalAngle)), last = useRef(goalAngle);
  useEffect(() => {
    // Gira por el lado más corto.
    const next = last.current + ((((goalAngle - last.current) % 360) + 540) % 360) - 180; last.current = next;
    if (still) spin.setValue(next); else Animated.timing(spin, { toValue: next, duration: 650, easing: Easing.bezier(0.3, 0.9, 0.25, 1), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [goalAngle, spin, still]);
  if (!root) {
    const year = Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0);
    const start = () => { const id = randomUUID(); store.saveNode({ id, label: `Mi enfoque ${year}`, updatedAt: '' }); for (const label of ['Salud', 'Aprendizaje', 'Relaciones', 'Bienestar', 'Creatividad']) store.saveNode({ id: randomUUID(), parent: id, label, updatedAt: '' }); };
    return <Card style={{ alignItems: 'center', paddingVertical: 40 }}><Title style={{ textAlign: 'center' }}>Tu mapa empieza con una idea</Title><Text dim style={{ textAlign: 'center' }}>Escribe tu enfoque del año y de ahí saca las áreas que quieres mover.</Text><Pad lit label="Crear mi mapa" onPress={start} style={{ paddingHorizontal: 22 }} /></Card>;
  }
  const edit = (id: string) => router.push({ pathname: '/idea', params: { id } });
  const goalOf = (n: MapNode) => { const g = state.goals.find((x) => x.id === n.goalId); return g && { g, p: goalProgress(g, state.habits, idx, today) }; };
  const add = (parent: MapNode) => {
    const id = randomUUID(); if (parent.closed) store.saveNode({ ...parent, closed: false });
    store.saveNode({ id, parent: parent.id, label: 'Nueva idea', updatedAt: '' });
    if (!parent.parent) { setPick(id); setPage(Math.floor(areas.length / AROUND)); }
    edit(id);
  };
  const all = mapProgress(state, idx, today), wide = width >= 780, small = screen < 360, r = wide ? 176 : Math.min(132, screen / 2 - 62), core = wide ? 172 : Math.min(136, r * 1.03), disc = small ? 50 : 60, side = r * 2 + 92, mid = side / 2;
  const turning = spin.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] }), back = spin.interpolate({ inputRange: [-360, 360], outputRange: ['360deg', '-360deg'] });
  /** El área elegida queda junto a su ficha: abajo en el teléfono, a la derecha con espacio. */
  const spot = (i: number) => { const a = ((i * 360) / slots + (wide ? 0 : 90)) * (Math.PI / 180); return { left: mid + Math.cos(a) * r - 42, top: mid + Math.sin(a) * r - 30 }; };
  const slot = (key: string, i: number, child: ReactNode) => <Animated.View key={key} style={{ position: 'absolute', width: 84, height: 60, ...spot(i), alignItems: 'center', justifyContent: 'center', transform: [{ rotate: back }] }}>{child}</Animated.View>;
  const now = on ?? root, goal = on && goalOf(on), kids = on ? branchesOf(state.map, on.id) : [], C = 2 * Math.PI * 29;
  const idea = (n: MapNode, deep = 0): ReactNode => {
    const g = goalOf(n), own = branchesOf(state.map, n.id);
    return <View key={n.id} style={{ paddingLeft: deep ? 20 : 0 }}><View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, marginRight: 15, backgroundColor: deep ? 'transparent' : c.glow, borderWidth: deep ? 1.5 : 0, borderColor: c.ink3 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${n.label}. Editar`} onPress={() => edit(n.id)} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}><Text dim={deep > 0} size={deep ? 16 : 17}>{n.label}{g && <Small>  {g.p.pct}%</Small>}</Text></Pressable>
      {own.length > 0 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: !n.closed }} accessibilityLabel={`${n.closed ? 'Mostrar' : 'Ocultar'} las ideas de ${n.label}`} onPress={() => store.saveNode({ ...n, closed: !n.closed })} style={{ minWidth: 40, height: 44, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' }}>{n.closed ? <><Small>{own.length}</Small><ChevronRight size={16} color={c.ink3} /></> : <ChevronDown size={16} color={c.ink3} />}</Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={`Agregar una idea a ${n.label}`} onPress={() => add(n)} style={{ width: 40, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' }}><Plus size={16} strokeWidth={1.6} color={c.ink3} /></Pressable></View>
      {!n.closed && own.length > 0 && <View style={{ marginLeft: 3, borderLeftWidth: 1, borderColor: `${c.ink}30` }}>{own.map((k) => idea(k, deep + 1))}</View>}</View>;
  };
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={wide ? { flexDirection: 'row', alignItems: 'center', gap: 22 } : undefined}>
      <View style={{ alignItems: 'center', overflow: wide ? 'visible' : 'hidden', marginHorizontal: wide ? 0 : -18, paddingBottom: on || wide ? 0 : 18 }}><View style={{ width: side, height: side }}>
        <View style={{ position: 'absolute', left: mid - r, top: mid - r, width: r * 2, height: r * 2, borderRadius: r, borderWidth: 1, borderStyle: 'dashed', borderColor: `${c.ink}2E` }} />
        {on && <View style={[{ position: 'absolute', backgroundColor: c.glow }, wide ? { left: mid + core / 2 + 6, right: -22, top: mid, height: 1.5 } : { top: mid + core / 2 + 6, bottom: 0, left: mid, width: 1.5 }]} />}
        <Animated.View pointerEvents="box-none" style={{ position: 'absolute', width: side, height: side, transform: [{ rotate: turning }] }}>
          {shown.map((n, i) => { const g = goalOf(n), lit = n === on; return slot(n.id, i, <Pressable accessibilityRole="button" accessibilityState={{ selected: lit }} accessibilityLabel={`${n.label}${g ? `, ${g.p.pct} por ciento` : ', sin meta'}`} onPress={() => { tap(); setPick(n.id); }} style={{ width: disc, height: disc, borderRadius: disc / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: lit ? c.pill : c.card, boxShadow: c.lift, transform: [{ scale: lit ? 1.1 : 1 }] }}>
            <Svg width={disc} height={disc} viewBox="0 0 60 60" style={{ position: 'absolute' }}><Circle cx="30" cy="30" r="29" fill="none" stroke={lit ? `${c.onPill}28` : c.track} strokeWidth="2.4" />{g && g.p.pct > 0 && <Circle cx="30" cy="30" r="29" fill="none" stroke={lit ? c.ok : c.glow} strokeWidth="2.4" strokeLinecap="round" strokeDasharray={`${(C * g.p.pct) / 100} ${C}`} transform="rotate(-90 30 30)" />}</Svg>
            {g ? (g.p.done ? <Check size={20} color={lit ? c.onPill : c.ink} /> : <Text size={18.5} maxFontSizeMultiplier={1.2} style={lit && { color: c.onPill }}>{g.p.pct}</Text>) : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.ink3 }} />}
            {!lit && <View pointerEvents="none" style={{ position: 'absolute', top: disc + 4, width: 88, alignItems: 'center' }}><Text dim size={small ? 11.5 : 13} numberOfLines={1} maxFontSizeMultiplier={1.2}>{n.label}</Text></View>}</Pressable>); })}
          {slot('mas', shown.length, <Pressable accessibilityRole="button" accessibilityLabel="Agregar un área" onPress={() => add(root)} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: `${c.ink}33`, backgroundColor: c.bg }}><Plus size={18} strokeWidth={1.6} color={c.ink2} /></Pressable>)}</Animated.View>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: !on }} accessibilityLabel={`${root.label}${all.goals ? `, ${all.pct} por ciento` : ''}`} onPress={() => { tap(); setPick(root.id); }} style={{ position: 'absolute', left: mid - core / 2, top: mid - core / 2, width: core, height: core, borderRadius: core / 2, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={core} height={core} viewBox="0 0 160 160" style={{ position: 'absolute' }}>{Array.from({ length: 60 }, (_, i) => <Line key={i} x1="80" y1="3" x2="80" y2="13" stroke={(i + 0.5) / 60 <= all.pct / 100 ? c.glow : c.track} strokeWidth="2.4" strokeLinecap="round" transform={`rotate(${i * 6} 80 80)`} />)}</Svg>
          {all.goals > 0 ? <Big size={core * 0.34} maxFontSizeMultiplier={1}>{all.pct}<Big size={core * 0.13} maxFontSizeMultiplier={1}>%</Big></Big> : <Plus size={26} strokeWidth={1.3} color={c.ink} />}<Text dim size={small ? 11.5 : wide ? 15 : 13} numberOfLines={2} maxFontSizeMultiplier={1.1} style={{ maxWidth: '68%', textAlign: 'center' }}>{root.label}</Text></Pressable></View>
        {turns > 1 && <Pad label={`Ver otras áreas (${turn + 1} de ${turns})`} onPress={() => { const next = (turn + 1) % turns; setPage(next); setPick(areas[next * AROUND]!.id); }} style={{ paddingHorizontal: 18, marginBottom: 12 }} />}</View>
      <Card style={wide ? { flex: 1 } : undefined}><View style={[s.row, { justifyContent: 'space-between' }]}><Title size={25} style={{ flex: 1, fontWeight: '400' }}>{now.label}</Title><Pressable accessibilityRole="button" accessibilityLabel={`Editar ${now.label}`} onPress={() => edit(now.id)} style={{ width: 44, height: 44, marginVertical: -6, marginRight: -10, alignItems: 'center', justifyContent: 'center' }}><Pencil size={18} strokeWidth={1.6} color={c.ink3} /></Pressable></View>
        {on ? (goal ? <View style={{ gap: 9 }}><View style={s.row}><Text dim style={{ flex: 1 }}>{goal.g.name}</Text><Small style={{ color: c.ink }}>{goal.p.pct}%</Small></View><Bar value={goal.p.pct / 100} /></View> : <Pressable accessibilityRole="button" onPress={() => edit(on.id)} style={{ minHeight: 44, justifyContent: 'center' }}><Text dim style={{ textDecorationLine: 'underline' }}>Vincular una meta</Text></Pressable>)
          : <Text dim>{all.goals ? `Promedio de ${formatNumber(all.goals)} ${all.goals === 1 ? 'meta' : 'metas'}. Toca un área para ver sus ideas.` : 'Vincula una meta a cada área para ver tu avance.'}</Text>}
        {on && kids.length > 0 && <Pages items={kids} label="ideas" gap={0} follow>{(list) => list.map((k) => idea(k))}</Pages>}
        <Pad label={on ? '+ Idea' : '+ Área'} name={on ? `Agregar una idea a ${on.label}` : 'Agregar un área'} onPress={() => add(now)} style={{ alignSelf: 'flex-start', paddingHorizontal: 18 }} /></Card>
    </View>
  );
}
