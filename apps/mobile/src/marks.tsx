import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, ScrollView, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { addDays, dayColumns, dayIntensity, formatDay, MONTHS_SHORT, progressOn, statusOn, weekStart, type DayStatus, type GoalDayState, type GoalYear, type Habit } from '@habitos/core';
import { Small, tap, Title, useUi } from './ui';

/** Anillo de avance con contenido al centro. */
export function PctRing({ value, size = 108, width = 4, color, track, children }: { value: number; size?: number; /** Grosor, en centésimas del tamaño. */ width?: number; color?: string; track?: string; children?: ReactNode }) {
  const { c } = useUi();
  const r = 50 - width / 2 - 0.5, round = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Circle cx={50} cy={50} r={r} fill="none" stroke={track ?? c.track} strokeWidth={width} />
        {value > 0 && <G rotation={-90} origin="50, 50"><Circle cx={50} cy={50} r={r} fill="none" stroke={color ?? c.glow} strokeWidth={width} strokeLinecap="round" strokeDasharray={[Math.min(1, value) * round, round]} /></G>}
      </Svg>
      {children}
    </View>
  );
}

/** Gráfica de puntos: una columna por día y un punto por hábito. Tocar una columna elige el día. */
export function DotChart({ habits, day, onPick, wide }: { habits: Habit[]; day: string; onPick: (d: string) => void; wide?: boolean }) {
  const { idx, today, c } = useUi(), back = wide ? 20 : 11, cols = dayColumns(habits, idx, addDays(today, -back), addDays(today, wide ? 7 : 3), today);
  const top = Math.max(1, ...cols.map((x) => x.due)), rows = Math.min(10, Math.max(5, top)), each = Math.max(1, top / 10), dot = wide ? 13 : 12;
  return (
    <View accessibilityLabel="Elegir día" style={{ flexDirection: 'row', paddingTop: 30 }}>{cols.map((x, i) => {
      const done = x.done ? Math.max(1, Math.round(x.done / each)) : 0, due = Math.max(done, Math.round(x.due / each)), on = x.day === day, label = x.day === today ? 'Hoy' : formatDay(x.day, { weekday: 'short', day: 'numeric' }).replace(/[.,]/g, '');
      return (
        <Pressable key={x.day} disabled={x.ahead} accessibilityRole="button" accessibilityState={{ selected: on, disabled: x.ahead }} onPress={() => { tap(); onPick(x.day); }} style={{ flex: 1, zIndex: on ? 1 : 0 }}
          accessibilityLabel={`${x.day === today ? 'Hoy, ' : ''}${formatDay(x.day)}, ${x.ahead ? `${x.due} programados` : `${x.done} de ${x.due}`}`}>
          <View style={{ flexDirection: 'column-reverse', alignItems: 'center', gap: 4, paddingBottom: 9, borderBottomWidth: 1, borderBottomColor: c.line }}>{Array.from({ length: rows }, (_, k) => {
            const now = k < done ? 'done' : k < due ? (x.ahead || x.day === today ? 'next' : 'left') : '', size = now === 'left' ? 4 : 2;
            return <View key={k} style={{ width: dot, height: dot, borderRadius: dot, alignItems: 'center', justifyContent: 'center', backgroundColor: now === 'done' ? c.glow : 'transparent', borderWidth: now === 'next' ? 1.3 : 0, borderColor: c.ink3 }}>{now !== 'done' && now !== 'next' && <View style={{ width: size, height: size, borderRadius: size, backgroundColor: now ? c.ink3 : c.track }} />}</View>;
          })}</View>
          <View style={{ height: 20, alignItems: 'center', justifyContent: 'flex-end' }}>{(i - back) % 3 === 0 && <Small size={11} maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ width: 24, textAlign: 'center' }}>{Number(x.day.slice(8))}</Small>}</View>
          {on && <View pointerEvents="none" style={{ position: 'absolute', top: -10, bottom: 20, right: -0.5, width: 1, backgroundColor: c.ink }} />}
          {on && <View pointerEvents="none" style={{ position: 'absolute', top: -30, right: -40, width: 80, alignItems: 'center' }}><View style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, backgroundColor: c.pill }}><Small size={11} maxFontSizeMultiplier={1.1} style={{ color: c.onPill, textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</Small></View></View>}
        </Pressable>
      );
    })}</View>
  );
}

/** Los últimos siete días en una línea: cada tramo se llena según lo que se cumplió y el último es el día elegido. */
export function Week({ h, day }: { h: Habit; day?: string }) {
  const { idx, today: now, c } = useUi(), today = day ?? now;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 8, marginTop: 6, width: '100%', maxWidth: 300 }}>{Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d, i) => {
      const st = statusOn(h, idx, d, today), last = i === 6, quiet = !last && (st === 'rest' || st === 'paused' || st === 'none');
      return <View key={i} style={{ flex: 1, height: last ? 7 : 5, borderRadius: 4, overflow: 'hidden', alignItems: quiet ? 'center' : undefined, justifyContent: 'center', backgroundColor: quiet ? 'transparent' : c.track, borderWidth: last && st !== 'completed' ? 1 : 0, borderColor: `${c.ink}38` }}>{quiet ? <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c.track }} /> : <Fill to={st === 'completed' ? 1 : progressOn(h, idx, d)} color={c.glow} soft={!last} />}</View>;
    })}</View>
  );
}
/** Siete días ya calculados, como los que manda un amigo. -1 es un día que no tocaba. */
export function WeekLine({ week, color }: { week: number[]; color?: string }) {
  const { c } = useUi();
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 8, marginTop: 5, width: '100%', maxWidth: 340 }}>{week.map((p, i) => p < 0 ? <View key={i} style={{ flex: 1, alignItems: 'center' }}><View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c.track }} /></View> : <View key={i} style={{ flex: 1, height: 5, borderRadius: 4, overflow: 'hidden', backgroundColor: c.track }}><View style={{ width: `${Math.min(1, p) * 100}%`, height: 5, borderRadius: 4, backgroundColor: color ?? c.glow }} /></View>)}</View>;
}
function Fill({ to, color, soft }: { to: number; color: string; soft?: boolean }) {
  const { still } = useUi(), [v] = useState(() => new Animated.Value(to));
  useEffect(() => { if (still) v.setValue(to); else Animated.timing(v, { toValue: to, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [still, to, v]);
  return <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4, backgroundColor: color, opacity: soft ? 0.62 : 1, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />;
}
/** Corona de rayitas que se llena con el avance. */
export function Dial({ pct, size }: { pct: number; size: number }) {
  const { c } = useUi();
  return <Svg width={size} height={size} viewBox="0 0 160 160" style={{ position: 'absolute' }}>{Array.from({ length: 60 }, (_, i) => <Line key={i} x1="80" y1="3" x2="80" y2="13" stroke={(i + 0.5) / 60 <= pct / 100 ? c.glow : c.track} strokeWidth="2.4" strokeLinecap="round" transform={`rotate(${i * 6} 80 80)`} />)}</Svg>;
}
/** El año entero en una mirada: una columna por semana y un punto por día. Tocar o recorrer los puntos muestra el día. */
export function DotYear({ y, day, onDay }: { y: GoalYear; day: string; onDay: (d: string) => void }) {
  const { c } = useUi(), [width, setWidth] = useState(0), k = width / (y.cols * 10), on = y.days.find((d) => d.day === day);
  const dots = (state: GoalDayState) => y.days.filter((d) => d.state === state).map((d) => `M${d.col * 10 + 1.1} ${d.row * 10 + 25}a3.9 3.9 0 1 0 7.8 0a3.9 3.9 0 1 0 -7.8 0`).join('');
  const find = (e: GestureResponderEvent) => { const col = Math.floor(e.nativeEvent.locationX / k / 10), row = Math.floor((e.nativeEvent.locationY / k - 20) / 10), x = y.days.find((d) => d.col === col && d.row === row); if (x) onDay(x.day); };
  return (
    <View style={{ gap: 6 }}><View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}><Title size={27} style={{ fontWeight: '300' }}>{y.year}</Title><Small>{y.done} {y.done === 1 ? 'día' : 'días'}</Small></View>
      <View accessible accessibilityRole="image" accessibilityLabel={`${y.year}: ${y.done} días cumplidos`} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} onStartShouldSetResponder={() => true} onResponderGrant={find} onResponderMove={find} style={{ height: k * 90 }}>
        {width > 0 && <View pointerEvents="none"><Svg width={width} height={k * 90} viewBox={`0 0 ${y.cols * 10} 90`}>{y.months.map((m) => <SvgText key={m.month} x={m.col * 10 + 1} y="11" fontSize="13.5" fontFamily="Outfit_400Regular" fill={c.ink3}>{MONTHS_SHORT[m.month - 1]}</SvgText>)}
          <Path d={dots('out')} fill={c.track} opacity={0.42} /><Path d={dots('empty')} fill={c.track} /><Path d={dots('some')} fill={c.track} /><Path d={dots('some')} fill={c.glow} opacity={0.42} /><Path d={dots('done')} fill={c.glow} />
          {on && <Circle cx={on.col * 10 + 5} cy={on.row * 10 + 25} r="4.7" fill="none" stroke={c.ink} strokeWidth="1.5" />}</Svg></View>}</View></View>
  );
}

/** Medio reloj de rayitas, de cero a doce horas. */
export function Gauge({ value, children }: { value: number; children?: ReactNode }) {
  const { c } = useUi();
  return (
    <View style={{ width: '100%', maxWidth: 320, alignSelf: 'center', aspectRatio: 200 / 108, justifyContent: 'flex-end', alignItems: 'center' }}>
      <Svg width="100%" height="100%" viewBox="0 0 200 108" style={{ position: 'absolute' }}>{Array.from({ length: 49 }, (_, i) => { const t = Math.PI + (i / 48) * Math.PI, a = i % 4 ? 80 : 75, x = Math.cos(t), y = Math.sin(t); return <Line key={i} x1={100 + x * 92} y1={100 + y * 92} x2={100 + x * a} y2={100 + y * a} stroke={value > 0 && i / 4 <= value ? c.sleep : c.track} strokeWidth={2.2} strokeLinecap="round" />; })}</Svg>
      {children}
    </View>
  );
}

/** Semana en curso; hoy va dentro de un aro. */
export function WeekDots({ h }: { h: Habit }) {
  const { idx, today, c } = useUi();
  const first = weekStart(today);
  return (
    <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: 7 }, (_, i) => addDays(first, i)).map((d) => {
        const st = statusOn(h, idx, d, today);
        const dot = <View key={d} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: st === 'completed' ? c.glow : st === 'missed' ? 'transparent' : c.track, borderWidth: st === 'missed' || st === 'partial' ? 1.5 : 0, borderColor: st === 'partial' ? c.glow : c.ink3 }} />;
        return d === today ? <View key={d} style={{ padding: 2.5, borderRadius: 9, borderWidth: 1.5, borderColor: c.ink2 }}>{dot}</View> : dot;
      })}
    </View>
  );
}

/** Estado de un día. La forma lo distingue, no solo el color. */
export function DayMark({ status, color, size = 18 }: { status: DayStatus; color: string; size?: number }) {
  const { c } = useUi();
  const line = { stroke: c.ink3, strokeWidth: 1.8, strokeLinecap: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16">
      {status === 'completed' && <Circle cx={8} cy={8} r={7} fill={color} />}
      {status === 'partial' && <><Circle cx={8} cy={8} r={6.2} fill="none" stroke={color} strokeWidth={1.6} /><Path d="M8 1.8a6.2 6.2 0 0 0 0 12.4z" fill={color} /></>}
      {status === 'pending' && <Circle cx={8} cy={8} r={6.2} fill="none" stroke={c.ink3} strokeWidth={1.6} />}
      {status === 'missed' && <Path d="M5 5l6 6M11 5l-6 6" {...line} />}
      {status === 'paused' && <Path d="M6 5v6M10 5v6" {...line} />}
      {status === 'rest' && <Path d="M5 8h6" {...line} />}
    </Svg>
  );
}

export function YearMap({ habits }: { habits: Habit[] }) {
  const { idx, today, c } = useUi();
  const box = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { const t = setTimeout(() => box.current?.scrollToEnd({ animated: false }), 0); return () => clearTimeout(t); }, []);
  const first = addDays(weekStart(today), -52 * 7), cells = [];
  for (let i = 0, d = first; d <= today; d = addDays(first, ++i)) {
    const v = dayIntensity(habits, idx, d, today);
    cells.push(<Rect key={d} x={Math.floor(i / 7) * 15} y={(i % 7) * 15} width={12} height={12} rx={3.5} fill={v ? c.glow : c.track} fillOpacity={v ? [0.28, 0.5, 0.74, 1][Math.max(1, Math.ceil(v * 4)) - 1] : 1} />);
  }
  return <ScrollView ref={box} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Mapa de constancia de los últimos doce meses"><Svg width={53 * 15} height={105}>{cells}</Svg></ScrollView>;
}
