import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Rect } from 'react-native-svg';
import { addDays, dayIntensity, statusOn, weekStart, type DayStatus, type Habit } from '@habitos/core';
import { useUi } from './ui';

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

/** Esfera del día: sesenta marcas, como las de un reloj, que se encienden con el avance. */
export function Dial({ value, size = 140, children }: { value: number; size?: number; children?: ReactNode }) {
  const { c } = useUi(), lit = Math.round(Math.min(1, value) * 60);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>{Array.from({ length: 60 }, (_, i) => { const t = (i / 60) * 2 * Math.PI - Math.PI / 2, a = i % 5 ? 45.5 : 48; return <Line key={i} x1={50 + Math.cos(t) * a} y1={50 + Math.sin(t) * a} x2={50 + Math.cos(t) * 39.5} y2={50 + Math.sin(t) * 39.5} stroke={i < lit ? c.glow : c.track} strokeWidth={1.15} strokeLinecap="round" />; })}</Svg>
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
