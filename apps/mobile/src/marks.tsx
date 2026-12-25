import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { addDays, dayIntensity, statusOn, weekStart, type DayStatus, type Habit } from '@habitos/core';
import { useUi } from './ui';

/** Anillo de avance con contenido al centro. */
export function PctRing({ value, size = 108, color, track, children }: { value: number; size?: number; color?: string; track?: string; children?: ReactNode }) {
  const { c } = useUi();
  const r = 45, round = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Circle cx={50} cy={50} r={r} fill="none" stroke={track ?? c.track} strokeWidth={8} />
        {value > 0 && <G rotation={-90} origin="50, 50"><Circle cx={50} cy={50} r={r} fill="none" stroke={color ?? c.glow} strokeWidth={8} strokeLinecap="round" strokeDasharray={[Math.min(1, value) * round, round]} /></G>}
      </Svg>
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

export function Glass({ value }: { value: number }) {
  const { c } = useUi();
  const cup = 'M5 4h60l-5 82a7 7 0 0 1-7 6H17a7 7 0 0 1-7-6z', y = (1 - Math.min(1, value)) * 86;
  return (
    <Svg width={76} height={104} viewBox="0 0 70 96">
      <Defs><ClipPath id="cup"><Path d={cup} /></ClipPath></Defs>
      <G clipPath="url(#cup)"><Rect width={70} height={96} fill={c.raised} /><Rect x={19} y={8} width={5} height={80} rx={2.5} fill={c.pill} opacity={0.6} /><Path d={`M0 ${8 + y}q17-5 35 0t35 0v96H0z`} fill={c.glow2} /></G>
      <Path d={cup} fill="none" stroke={c.ink3} strokeWidth={1.5} />
    </Svg>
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
