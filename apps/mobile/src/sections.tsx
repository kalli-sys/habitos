import { useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Circle, G, Line, Path, Polygon, Text as SvgText } from 'react-native-svg';
import { Activity as Pulse, ChartNoAxesColumn, ChevronDown, ChevronLeft, ChevronRight, CircleDot, NotebookPen, Plus, Target, X } from 'lucide-react-native';
import {
  activeDayStreak, addDays, areaNames, consistency, formatDay, formatNumber, goalProgress, isBinary, latestWheel, monthEnd, monthStart, statusNames, statusOn, streakOf, weekday,
  type Goal, type MapNode,
} from '@habitos/core';
import { DayMark, PctRing, YearMap } from './marks';
import { CheckIn, ENERGY, MOODS, Move, OneLine, Sleep, streakText, Water } from './panels';
import { Empty } from './screens';
import { randomUUID, store } from './storage';
import { Big, Card, Chip, Mono, Pad, Panel, s, tap, Text, useUi } from './ui';

const useGo = () => {
  const router = useRouter();
  return {
    goal: (id?: string, seed?: string) => router.push({ pathname: '/meta', params: { ...(id && { id }), ...(seed && { seed }) } }),
    node: (id: string) => router.push({ pathname: '/idea', params: { id } }),
    areas: () => router.push('/areas'),
  };
};

export function Goals() {
  const { state, idx, today, c } = useUi();
  const go = useGo();
  const all = state.goals.map((g) => ({ g, p: goalProgress(g, state.habits, idx, today) }));
  if (!all.length) return <Card style={{ alignItems: 'center', paddingVertical: 40 }}><Big size={30} style={{ textAlign: 'center' }}>¿QUÉ QUIERES LOGRAR?</Big><Text dim style={{ textAlign: 'center' }}>Pon una cifra a tu meta y vincúlala con un hábito. Cada registro la hará avanzar.</Text><Pad lit label="Crear una meta" onPress={() => go.goal()} style={{ paddingHorizontal: 22 }} /></Card>;
  const card = ({ g, p }: { g: Goal; p: (typeof all)[number]['p'] }) => {
    const h = state.habits.find((x) => x.id === g.habitId);
    const when = p.done ? ' · Cumplida' : p.daysLeft === null ? '' : p.daysLeft < 0 ? ` · Venció el ${formatDay(g.due!, { day: 'numeric', month: 'long' })}` : ` · ${p.daysLeft === 1 ? 'queda 1 día' : `quedan ${p.daysLeft} días`}`;
    return (
      <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={`${g.name}, ${p.pct} por ciento. Editar`} onPress={() => go.goal(g.id)} style={{ borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 16, flexDirection: 'row', gap: 16, alignItems: 'center' }}>
        <PctRing size={86} value={p.pct / 100}><Big size={26}>{p.pct}%</Big></PctRing>
        <View style={{ flex: 1, gap: 4 }}><Text bold>{g.name}</Text><Mono>{formatNumber(p.value)} de {formatNumber(g.target)} {g.unit}</Mono><Text dim size={14}>{h ? `Avanza con ${h.name}` : areaNames[g.area]}{when}</Text></View>
      </Pressable>
    );
  };
  const done = all.filter((x) => x.p.done);
  return <>{all.filter((x) => !x.p.done).map(card)}{done.length > 0 && <><Mono accessibilityRole="header" style={{ color: c.label }}>CUMPLIDAS</Mono>{done.map(card)}</>}<Pad lit label="Nueva meta" onPress={() => go.goal()} /></>;
}

export function GoalMap() {
  const { state, idx, today, c } = useUi();
  const go = useGo();
  const [focus, setFocus] = useState('');
  const [width, setWidth] = useState(0);
  const root = state.map.find((n) => !n.parent);
  if (!root) {
    const year = Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0);
    const start = () => { const id = randomUUID(); store.saveNode({ id, label: `Mi enfoque ${year}`, updatedAt: '' }); for (const label of ['Salud', 'Aprendizaje', 'Relaciones', 'Bienestar', 'Creatividad']) store.saveNode({ id: randomUUID(), parent: id, label, updatedAt: '' }); };
    return <Card style={{ alignItems: 'center', paddingVertical: 40 }}><Big size={30} style={{ textAlign: 'center' }}>TU MAPA EMPIEZA CON UNA IDEA</Big><Text dim style={{ textAlign: 'center' }}>Pon en el centro tu enfoque del año y alrededor las áreas que quieres mover.</Text><Pad lit label="Crear mi mapa" onPress={start} style={{ paddingHorizontal: 22 }} /></Card>;
  }
  const kids = (id: string) => state.map.filter((n) => n.parent === id);
  const pct = (n: MapNode) => { const g = state.goals.find((x) => x.id === n.goalId); return g ? goalProgress(g, state.habits, idx, today).pct : null; };
  const add = (parent: MapNode) => { const id = randomUUID(); if (parent.closed) store.saveNode({ ...parent, closed: false }); store.saveNode({ id, parent: parent.id, label: 'Nueva idea', updatedAt: '' }); go.node(id); };
  const ideas = kids(root.id), cur = ideas.find((n) => n.id === focus);

  // Todas las burbujas caben sin encimarse: el óvalo crece y las burbujas se ajustan a su número.
  const W = Math.min(width, 620), size = Math.min(96, Math.max(66, W / 3.9)), rx = W / 2 - size / 2 - 2, ry = Math.max(rx, ((size + 12) * ideas.length) / 5.2), H = ry * 2 + size + 8, sun = Math.min(128, rx * 1.1);
  const at = (i: number) => { const t = (i / ideas.length) * 2 * Math.PI - Math.PI / 2; return { x: width / 2 + Math.cos(t) * rx, y: H / 2 + Math.sin(t) * ry }; };
  const branch = (n: MapNode, depth: number) => {
    const own = kids(n.id), g = pct(n);
    return (
      <View key={n.id} style={{ marginLeft: depth ? 14 : 0, paddingLeft: depth ? 12 : 0, borderLeftWidth: depth ? 2 : 0, borderLeftColor: `${c.glow}70`, gap: 8 }}>
        <View style={[s.row, { gap: 6 }]}>
          {own.length > 0 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: !n.closed }} accessibilityLabel={`${n.closed ? 'Expandir' : 'Contraer'} ${n.label}`} onPress={() => store.saveNode({ ...n, closed: !n.closed })} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}>{n.closed ? <ChevronRight size={18} color={c.ink2} /> : <ChevronDown size={18} color={c.ink2} />}</Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={`${n.label}. Editar`} onPress={() => go.node(n.id)} style={{ flex: 1, minHeight: 44, paddingVertical: 9, justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, paddingHorizontal: 14 }}><Text bold={depth === 0}>{n.label}{g !== null && <Mono style={{ color: c.label }}>  {g}%</Mono>}</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Agregar a ${n.label}`} onPress={() => add(n)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Plus size={18} color={c.glow} /></Pressable>
        </View>
        {!n.closed && own.map((k) => branch(k, depth + 1))}
      </View>
    );
  };
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}><Chip label="Vista completa" on={!cur} onPress={() => setFocus('')} />{ideas.map((n) => <Chip key={n.id} label={n.label} on={cur === n} onPress={() => setFocus(n.id)} />)}</ScrollView>
      {cur ? <Panel title={cur.label} icon={Target}>{branch(cur, 0)}<Mono>Toca una idea para editarla.</Mono></Panel>
        : <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: width ? H : 360 }}>{width > 0 && <>
          <Svg width={width} height={H} style={{ position: 'absolute' }}>{ideas.map((n, i) => { const p = at(i); return <Line key={n.id} x1={width / 2} y1={H / 2} x2={p.x} y2={p.y} stroke={c.glow} strokeOpacity={0.45} strokeWidth={1.5} />; })}</Svg>
          {ideas.map((n, i) => { const p = at(i), g = pct(n), k = kids(n.id).length; return (
            <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${n.label}. Abrir`} onPress={() => { tap(); setFocus(n.id); }} style={{ position: 'absolute', left: p.x - size / 2, top: p.y - size / 2, width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: c.glow, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', padding: 7 }}>
              <Text bold size={13} numberOfLines={2} adjustsFontSizeToFit style={{ textAlign: 'center' }}>{n.label}</Text><Mono size={10.5}>{g !== null ? `${g}%` : k ? `${k} ${k === 1 ? 'rama' : 'ramas'}` : 'Ábrela'}</Mono></Pressable>); })}
          <Pressable accessibilityRole="button" accessibilityLabel={`${root.label}. Editar`} onPress={() => go.node(root.id)} style={{ position: 'absolute', left: width / 2 - sun / 2, top: H / 2 - sun / 2, width: sun, height: sun, borderRadius: sun / 2, backgroundColor: c.glow, alignItems: 'center', justifyContent: 'center', padding: 14 }}><Big size={22} numberOfLines={3} adjustsFontSizeToFit style={{ textAlign: 'center', color: c.onAccent }}>{root.label.toLocaleUpperCase('es')}</Big></Pressable></>}
        </View>}
      {!cur && <Pad lit label="Agregar una idea" onPress={() => add(root)} />}
    </>
  );
}

export function Wheel() {
  const { state, today, c } = useUi();
  const go = useGo();
  const [compare, setCompare] = useState('');
  const areas = state.areas, n = areas.length, now = latestWheel(state, today), R = 100;
  const past = state.wheels.filter((w) => w !== now).sort((a, b) => (a.day < b.day ? 1 : -1)), old = past.find((w) => w.day === compare);
  const at = (i: number, r: number) => { const t = (i / n) * 2 * Math.PI - Math.PI / 2; return [Math.cos(t) * r, Math.sin(t) * r] as const; };
  const poly = (score: (id: string) => number) => areas.map((a, i) => at(i, score(a.id) * 10).join()).join(' ');
  const rated = areas.filter((a) => now?.scores[a.id]), avg = rated.reduce((x, a) => x + now!.scores[a.id]!, 0) / (rated.length || 1);
  const low = rated.length === n ? [...rated].sort((a, b) => now!.scores[a.id]! - now!.scores[b.id]!)[0] : undefined;
  const set = (id: string, v: number) => { tap(); store.setScore(today, id, v); };
  return (
    <>
      <Panel title="Rueda de la vida" icon={CircleDot} meta={rated.length ? `promedio ${formatNumber(avg)}` : undefined}>
        <View accessible accessibilityRole="image" accessibilityLabel={`Rueda de la vida. ${areas.map((a) => `${a.name} ${now?.scores[a.id] ?? 'sin calificar'}`).join(', ')}`} style={{ width: '100%', maxWidth: 560, alignSelf: 'center', aspectRatio: 330 / 264 }}>
          <Svg width="100%" height="100%" viewBox="-165 -132 330 264">
            {[2, 4, 6, 8, 10].map((k) => <Polygon key={k} points={poly(() => k)} fill="none" stroke={c.line} />)}
            {areas.map((a, i) => { const [x, y] = at(i, R); return <Line key={a.id} x1={0} y1={0} x2={x} y2={y} stroke={c.line} />; })}
            {old && <Polygon points={poly((id) => old.scores[id] ?? 0)} fill="none" stroke={c.ink2} strokeDasharray={[4, 4]} />}
            <Polygon points={poly((id) => now?.scores[id] ?? 0)} fill={c.glow} fillOpacity={0.3} stroke={c.glow} strokeWidth={2} />
            {areas.map((a, i) => { const v = now?.scores[a.id] ?? 0, [x, y] = at(i, v * 10), [lx, ly] = at(i, R + 13); return <G key={a.id}><Circle cx={x} cy={y} r={4.5} fill={a.id === low?.id ? c.pill : c.glow} stroke={c.card} strokeWidth={1.5} />
              <SvgText x={lx} y={ly + 3} fontSize={10} fontFamily="JetBrainsMono_500Medium" fill={c.ink2} textAnchor={Math.abs(lx) < 12 ? 'middle' : lx > 0 ? 'start' : 'end'}>{`${a.name} ${v || ''}`}</SvgText></G>; })}
          </Svg></View>
        {low ? <><Text>La más baja ahora: <Text bold>{low.name}</Text>. Empieza por ahí.</Text><Pad label="Crear una meta" onPress={() => go.goal(undefined, `Mejorar ${low.name.toLocaleLowerCase('es')}`)} /></> : <Text dim>Califica cada área del 1 al 10 para ver tu equilibrio.</Text>}
        {past.length > 0 && <><Mono>Comparar con</Mono><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>{past.map((w) => <Chip key={w.day} label={formatDay(w.day, { day: 'numeric', month: 'short', year: 'numeric' })} on={w === old} onPress={() => setCompare(w === old ? '' : w.day)} />)}</ScrollView></>}
      </Panel>
      <Panel title="Tu equilibrio" icon={CircleDot} meta="del 1 al 10">
        {areas.map((a) => { const v = now?.scores[a.id] ?? 0; return (
          <View key={a.id}><View style={[s.row, { justifyContent: 'space-between' }]}><Text bold size={15}>{a.name}</Text><Big size={22}>{v || '–'}</Big></View>
            <View accessible accessibilityRole="adjustable" accessibilityLabel={a.name} accessibilityValue={{ min: 1, max: 10, now: v || undefined, text: v ? `${v} de 10` : 'sin calificar' }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => set(a.id, Math.min(10, Math.max(1, v + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))} style={{ flexDirection: 'row' }}>
              {Array.from({ length: 10 }, (_, i) => <Pressable key={i} testID={`${a.id}-${i + 1}`} onPress={() => set(a.id, i + 1)} style={{ flex: 1, height: 44, justifyContent: 'center', paddingHorizontal: 2 }}><View style={{ height: 20, borderRadius: 6, backgroundColor: i < v ? c.glow : c.track }} /></Pressable>)}</View></View>); })}
        <Pad label="Cambiar áreas" onPress={go.areas} />
      </Panel>
    </>
  );
}

export function Health() {
  const { state } = useUi();
  const wide = useWindowDimensions().width >= 900;
  const list = state.habits.filter((h) => !h.archived && !isBinary(h.kind) && h.kind !== 'limit' && h.kind !== 'reduction');
  const cards = [...list.filter((h) => h.area === 'water').map((h) => <Water key={h.id} h={h} />), <Sleep key="sleep" />, ...list.filter((h) => h.area === 'health' || h.area === 'wellness').map((h) => <Move key={h.id} h={h} />)];
  return wide ? <View style={{ flexDirection: 'row', gap: 14 }}>{[0, 1].map((k) => <View key={k} style={{ flex: 1, gap: 14 }}>{cards.filter((_, i) => i % 2 === k)}</View>)}</View> : <>{cards}</>;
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
      <Panel title="Últimos 30 días" icon={Pulse} meta="ánimo"><Mono size={11}>{MOODS[4]}</Mono>
        <View style={{ height: H }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>{W > 0 && <Svg width={W} height={H} style={{ position: 'absolute' }}>{[1, 2, 3, 4, 5].map((v) => <Line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke={c.line} />)}<Path d={path || 'M0 0'} fill="none" stroke={c.glow} strokeWidth={2} />
          {days.map((d, i) => { const m = by.get(d)?.mood; return m ? <Circle key={d} cx={x(i)} cy={y(m)} r={d === pick ? 6 : 3.5} fill={d === pick ? c.pill : c.glow} /> : null; })}</Svg>}
          <View style={{ flexDirection: 'row', height: H }}>{days.map((d) => { const m = by.get(d)?.mood; return <Pressable key={d} accessibilityRole="button" accessibilityLabel={`${formatDay(d)}: ${m ? MOODS[m - 1] : 'sin registro'}`} onPress={() => setPick(d)} style={{ flex: 1 }} />; })}</View></View>
        <Mono size={11}>{MOODS[0]}</Mono>
        <Text><Text bold>{formatDay(pick)}. </Text>{sel?.mood ? `Ánimo: ${MOODS[sel.mood - 1]!.toLowerCase()}` : 'Sin registro de ánimo'}{sel?.energy ? ` · Energía: ${ENERGY[sel.energy - 1]!.toLowerCase()}` : ''}</Text>
      </Panel></>
  );
}

export function Entries() {
  const { state } = useUi();
  const list = [...state.lines].sort((a, b) => (a.day < b.day ? 1 : -1));
  return <><OneLine past={false} /><Panel title="Tus líneas" icon={NotebookPen} meta={String(list.length)}>{list.map((l) => <View key={l.day} style={[s.row, { gap: 14, alignItems: 'flex-start' }]}><View style={{ width: 42, alignItems: 'center' }}><Big size={28}>{Number(l.day.slice(8))}</Big><Mono size={11}>{formatDay(l.day, { month: 'short' }).replace('.', '')}</Mono></View><Text style={{ flex: 1 }}>{l.text}</Text></View>)}
    {!list.length && <Text dim>Escribe la primera arriba. Se guarda sola.</Text>}<Text dim size={14}>Por ahora el diario guarda una nota de texto por día. Fotografías, audio, lugares y Apple Pencil llegan en las fases 10 a 13.</Text></Panel></>;
}

export function Stats() {
  const { state, idx, today, c } = useUi();
  const active = state.habits.filter((h) => !h.archived);
  const [pick, setPick] = useState(''), [month, setMonth] = useState(monthStart(today));
  if (!active.length) return <Empty />;
  const one = active.find((h) => h.id === pick), shown = one ? [one] : active, end = monthEnd(month), last = addDays(month, -1);
  const rate = (from: string, to: string) => { const r = shown.map((h) => consistency(h, idx, from, to, today)), due = r.reduce((a, x) => a + x.due, 0), done = r.reduce((a, x) => a + x.done, 0); return { due, done, pct: due ? Math.round((done / due) * 100) : null }; };
  const now = rate(month, end), before = rate(monthStart(last), last), st = one ? streakOf(one, idx, today) : { ...activeDayStreak(active, idx, today), unit: 'días' };
  const days = Array.from({ length: Number(end.slice(8)) }, (_, i) => addDays(month, i));
  const box = (label: string, big: string, note: string) => <Card style={{ flexGrow: 1, flexBasis: 150, gap: 4 }}><Mono style={{ color: c.label }}>{label}</Mono><Big>{big}</Big><Text dim size={14}>{note}</Text></Card>;
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}><Chip label="Todos" on={!one} onPress={() => setPick('')} />{active.map((h) => <Chip key={h.id} label={h.name} on={h === one} onPress={() => setPick(h.id)} />)}</ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {box('CONSTANCIA', now.pct === null ? '–' : `${now.pct}%`, now.pct !== null && before.pct !== null ? `${now.pct >= before.pct ? '+' : ''}${now.pct - before.pct} puntos frente al mes anterior` : 'Sin mes anterior para comparar')}
        {box('RACHA', String(st.current), `${streakText(st.current, st.unit).split(' ')[1]} · mejor: ${st.best}`)}
        {box('COMPLETADOS', String(now.done), `de ${now.due} programados en el mes`)}</View>
      <Panel title={formatDay(month, { month: 'long', year: 'numeric' })} icon={ChartNoAxesColumn}>
        <View style={s.row}><Pad label="‹ Anterior" name="Mes anterior" onPress={() => setMonth(monthStart(last))} style={{ flex: 1 }} /><Pad label="Siguiente ›" name="Mes siguiente" disabled={end >= today} onPress={() => setMonth(addDays(end, 1))} style={{ flex: 1 }} /></View>
        {one ? <View><View style={{ flexDirection: 'row' }}>{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <Mono key={i} style={{ width: `${100 / 7}%`, textAlign: 'center' }}>{d}</Mono>)}</View><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Array.from({ length: weekday(month) }, (_, i) => <View key={i} style={{ width: `${100 / 7}%` }} />)}
          {days.map((d) => { const z = statusOn(one, idx, d, today); return <View key={d} accessible accessibilityLabel={`${formatDay(d)}: ${statusNames[z]}`} style={{ width: `${100 / 7}%`, height: 52, alignItems: 'center', justifyContent: 'center', gap: 3 }}><Mono size={11}>{Number(d.slice(8))}</Mono><DayMark status={z} color={c.glow} /></View>; })}</View></View>
          : active.map((h) => { const r = consistency(h, idx, month, end, today); return <Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.name}: ${r.pct === null ? 'sin datos' : `${r.pct} por ciento`}. Ver su mes`} onPress={() => setPick(h.id)} style={{ gap: 6, minHeight: 48 }}>
            <View style={[s.row, { justifyContent: 'space-between' }]}><Text bold size={15}>{h.name}</Text><Mono style={{ color: c.label }}>{r.pct === null ? '–' : `${r.pct}%`}</Mono></View>
            <View style={{ flexDirection: 'row', gap: 2 }}>{days.map((d) => { const z = statusOn(h, idx, d, today); return <View key={d} style={{ flex: 1, height: 14, borderRadius: 3, backgroundColor: z === 'completed' ? c.glow : z === 'partial' ? `${c.glow}80` : c.track, opacity: d > today || z === 'rest' || z === 'paused' ? 0.4 : 1 }} />; })}</View></Pressable>; })}
      </Panel>
      <Panel title="Mapa de constancia" icon={Pulse} meta="12 meses"><YearMap habits={shown} /></Panel>
    </>
  );
}

export function Activity() {
  const { state, today, c, toast } = useUi();
  const [n, setN] = useState(7);
  const by = new Map(state.habits.map((h) => [h.id, h])), days = new Map<string, typeof state.logs>();
  for (const l of state.logs) if (!l.deleted && l.day <= today) days.set(l.day, [...(days.get(l.day) ?? []), l]);
  const keys = [...days.keys()].sort().reverse();
  if (!keys.length) return <Card><Text bold>Sin registros todavía</Text><Text dim>Aquí verás cada registro que hagas, y podrás quitar los que no correspondan.</Text></Card>;
  return (
    <>
      {keys.slice(0, n).map((d) => <Panel key={d} title={d === today ? 'Hoy' : formatDay(d)} style={{ gap: 4 }}>{days.get(d)!.map((l) => { const h = by.get(l.habitId); return h && <View key={l.id} style={[s.row, { minHeight: 44 }]}><Text style={{ flex: 1 }}>{h.name}</Text><Mono style={{ color: c.label }}>{isBinary(h.kind) ? 'Completado' : `${formatNumber(l.value)} ${h.unit}`}</Mono>
        <Pressable accessibilityRole="button" accessibilityLabel={`Quitar registro de ${h.name}`} onPress={() => { store.removeLog(l.id); toast(`${h.name}: registro quitado`, () => store.restoreLog(l.id)); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><X size={17} color={c.ink2} /></Pressable></View>; })}</Panel>)}
      {keys.length > n && <Pad label="Ver días anteriores" onPress={() => setN(n + 14)} />}
    </>
  );
}
