import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, AppState as Lifecycle, Pressable, StyleSheet, Text as RNText, TextInput, View, type PressableProps, type TextInputProps, type TextProps, type ViewProps } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Apple, Bed, Bike, BookOpen, Brain, Brush, Check, CigaretteOff, Droplet, Dumbbell, Flower2, Footprints, Heart, Languages, Leaf, Music, PenLine,
  Smartphone, Sparkles, Sun, type LucideIcon,
} from 'lucide-react-native';
import { areaColors, dayOf, logIndex, surfaces, type AppState, type AreaId, type Habit, type LogIndex, type Surface } from '@habitos/core';
import { store } from './storage';

export const icons: Record<string, LucideIcon> = {
  check: Check, book: BookOpen, flower: Flower2, dumbbell: Dumbbell, pen: PenLine, droplet: Droplet, languages: Languages, bed: Bed, footprints: Footprints,
  bike: Bike, apple: Apple, brain: Brain, heart: Heart, sun: Sun, leaf: Leaf, music: Music, brush: Brush, phone: Smartphone, nosmoke: CigaretteOff, sparkles: Sparkles,
};

interface Ui {
  state: AppState; idx: LogIndex; today: string; c: Surface; area: (a: AreaId) => string; still: boolean;
  toast: (text: string, undo?: () => void) => void; message: { text: string; undo?: () => void } | null; clear: () => void;
  timer: { habitId: string; minutes: number; endsAt: number } | null; startTimer: (habitId: string, minutes: number) => void; stopTimer: () => void;
}
const Ctx = createContext<Ui | null>(null);
export const useUi = () => useContext(Ctx)!;

export function UiProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const [today, setToday] = useState(() => dayOf(new Date()));
  const [message, setMessage] = useState<Ui['message']>(null);
  const [timer, setTimer] = useState<Ui['timer']>(null);
  const [systemStill, setSystemStill] = useState(false);
  useEffect(() => {
    const check = () => setToday(dayOf(new Date()));
    const timer = setInterval(check, 30_000);
    const life = Lifecycle.addEventListener('change', check);
    void AccessibilityInfo.isReduceMotionEnabled().then(setSystemStill);
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemStill);
    return () => { clearInterval(timer); life.remove(); motion.remove(); };
  }, []);
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(null), 6000); return () => clearTimeout(t); }, [message]);
  const { theme, motion } = state.settings;
  const ui = useMemo<Ui>(() => ({
    state, today, message, idx: logIndex(state), c: surfaces[theme], area: (a) => areaColors[theme][a], still: motion === 'reduced' || systemStill,
    toast: (text, undo) => setMessage({ text, undo }), clear: () => setMessage(null),
    timer, startTimer: (habitId, minutes) => setTimer({ habitId, minutes, endsAt: Date.now() + minutes * 60_000 }), stopTimer: () => setTimer(null),
  }), [state, today, message, timer, theme, motion, systemStill]);
  return <Ctx.Provider value={ui}>{children}</Ctx.Provider>;
}

export const tap = () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };
export const success = () => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); };

export function Text({ style, dim, size = 16, bold, ...p }: TextProps & { dim?: boolean; size?: number; bold?: boolean }) {
  const { c } = useUi();
  return <RNText {...p} style={[{ color: dim ? c.ink2 : c.ink, fontSize: size, fontWeight: bold ? '600' : '400', letterSpacing: size > 20 ? -size * 0.03 : 0, fontVariant: ['tabular-nums'] }, style]} />;
}
/** Cifras y títulos grandes. */
export function Big({ style, size = 46, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText {...p} style={[{ color: c.ink, fontFamily: 'BigShoulders_800ExtraBold', fontSize: size, lineHeight: size * 1.08 }, style]} />;
}
/** Texto de máquina para rótulos y datos secundarios. */
export function Mono({ style, size = 12.5, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText {...p} style={[{ color: c.ink2, fontFamily: 'JetBrainsMono_500Medium', fontSize: size }, style]} />;
}
export function Card({ style, ...p }: ViewProps) {
  const { c } = useUi();
  return <View {...p} style={[{ backgroundColor: c.card, borderRadius: 20, borderWidth: 1, borderColor: c.line, padding: 16, gap: 12 }, style]} />;
}
/** Inicio y Hábitos usan paneles sin icono ni rótulo de color. */
export const CalmContext = createContext(false);
export function Panel({ title, icon: I, meta, children, style }: { title: string; icon?: LucideIcon; meta?: string; children: ReactNode; style?: ViewProps['style'] }) {
  const { c } = useUi();
  const calm = useContext(CalmContext);
  return (
    <Card style={style}>
      <View style={s.row}>
        {I && !calm && <View style={{ width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: `${c.glow}38` }}><I size={15} strokeWidth={2.2} color={c.glow} /></View>}
        <Mono accessibilityRole="header" style={{ color: calm ? c.ink2 : c.label, letterSpacing: 0.8, flex: 1 }}>{title.toLocaleUpperCase('es')}</Mono>{meta && <Mono>{meta}</Mono>}
      </View>
      {children}
    </Card>
  );
}
export function Bar({ value }: { value: number }) {
  const { c } = useUi();
  return <View style={{ height: 8, borderRadius: 5, backgroundColor: c.track, overflow: 'hidden' }}><View style={{ height: 8, borderRadius: 5, backgroundColor: c.glow, width: `${Math.min(100, value * 100)}%` }} /></View>;
}
/** Botón redondeado de los paneles; `lit` es la acción principal. */
export function Pad({ label, name, lit, style, ...p }: Omit<PressableProps, 'style'> & { label: string; name?: string; lit?: boolean; style?: ViewProps['style'] }) {
  const { c } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={name ?? label} {...p} style={({ pressed }) => [{ minHeight: 44, minWidth: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderWidth: 1, borderColor: lit ? c.glow : c.line, backgroundColor: lit ? c.glow : c.raised, opacity: p.disabled ? 0.38 : pressed ? 0.7 : 1 }, style]}><Text bold style={{ color: lit ? c.onAccent : c.ink }}>{label}</Text></Pressable>;
}
export function Button({ label, color, danger, style, ...p }: Omit<PressableProps, 'style'> & { label: string; color?: string; danger?: boolean; style?: ViewProps['style'] }) {
  const { c, area } = useUi();
  return (
    <Pressable accessibilityRole="button" {...p} style={({ pressed }) => [s.button, { backgroundColor: color ?? c.raised, borderColor: color ?? c.line, opacity: p.disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}>
      <Text bold style={{ color: color ? c.onAccent : danger ? area('health') : c.ink, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}
export function Chip({ label, on, color, dot, children, ...p }: PressableProps & { label: string; on: boolean; color?: string; dot?: boolean; children?: ReactNode }) {
  const { c } = useUi();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} {...p} style={[s.chip, { backgroundColor: c.raised, borderColor: on ? color ?? c.ink : c.line, borderWidth: on ? 2 : 1 }]}>
      {dot && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />}
      {children ?? <Text size={15} dim={!on}>{label}</Text>}
    </Pressable>
  );
}
export function Field({ label, ...p }: TextInputProps & { label: string }) {
  const { c } = useUi();
  return (
    <View style={{ gap: 7, flexGrow: 1, flexBasis: 110 }}>
      <Text dim size={14}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.ink3} {...p} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, color: c.ink, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16 }} />
    </View>
  );
}
export function Group({ label, children }: { label: string; children: ReactNode }) {
  return <View style={{ gap: 9 }}><Text dim size={14}>{label}</Text><View style={s.wrap}>{children}</View></View>;
}
export function Tile({ h, done }: { h: Habit; done?: boolean }) {
  const { area, c } = useUi();
  const I = icons[h.icon] ?? Check, color = area(h.area);
  return <View style={[s.tile, { backgroundColor: done ? color : `${color}22` }]}><I size={20} strokeWidth={1.9} color={done ? c.onAccent : color} /></View>;
}
export const s = StyleSheet.create({
  button: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 17, borderRadius: 14, borderWidth: 1 },
  chip: { minHeight: 44, minWidth: 44, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
