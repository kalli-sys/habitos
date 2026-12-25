import { Children, createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, AppState as Lifecycle, Platform, Pressable, StyleSheet, Text as RNText, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewProps } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BlurView } from 'expo-blur';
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

const faces = { '300': 'HankenGrotesk_300Light', '400': 'HankenGrotesk_400Regular', '500': 'HankenGrotesk_500Medium', '600': 'HankenGrotesk_600SemiBold' } as const;
/** En iPhone y iPad se usa la letra del sistema. En lo demás, cada grosor es un archivo aparte. */
export function typeface(...styles: StyleProp<TextStyle>[]): TextStyle {
  const { fontWeight = '400', ...rest } = StyleSheet.flatten(styles) as TextStyle;
  if (Platform.OS === 'ios') return { fontWeight, ...rest };
  return { fontFamily: faces[String(fontWeight) as keyof typeof faces] ?? faces['600'], ...rest };
}
export function Text({ style, dim, size = 16.5, bold, ...p }: TextProps & { dim?: boolean; size?: number; bold?: boolean }) {
  const { c } = useUi();
  return <RNText {...p} style={typeface({ color: dim ? c.ink2 : c.ink, fontSize: size, fontWeight: bold ? '500' : '400', letterSpacing: -size * 0.008, fontVariant: ['tabular-nums'] }, style)} />;
}
/** Cifras grandes, delgadas. */
export function Big({ style, size = 52, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText {...p} style={typeface({ color: c.ink, fontWeight: size >= 34 ? '300' : '400', fontSize: size, lineHeight: size * 1.1, letterSpacing: -size * 0.045, fontVariant: ['tabular-nums'] }, style)} />;
}
/** Título de sección o de pantalla vacía. */
export function Title({ style, size = 22, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText accessibilityRole="header" {...p} style={typeface({ color: c.ink, fontWeight: '500', fontSize: size, lineHeight: size * 1.2, letterSpacing: -size * 0.024 }, style)} />;
}
/** Datos secundarios. */
export function Small({ style, size = 14.5, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText {...p} style={typeface({ color: c.ink3, fontSize: size, fontVariant: ['tabular-nums'] }, style)} />;
}
export function Card({ style, ...p }: ViewProps) {
  const { c } = useUi();
  return <View {...p} style={[{ backgroundColor: c.card, borderRadius: 24, borderWidth: 1, borderColor: `${c.ink}10`, padding: 20, gap: 14 }, style]} />;
}
export function Panel({ title, meta, children, style }: { title: string; meta?: string; children: ReactNode; style?: ViewProps['style'] }) {
  return <Card style={style}><View style={s.row}><Title size={17.5} style={{ flex: 1 }}>{title}</Title>{meta && <Small>{meta}</Small>}</View>{children}</Card>;
}
export function Bar({ value, color, height = 3 }: { value: number; color?: string; height?: number }) {
  const { c } = useUi();
  return <View style={{ height, borderRadius: 5, backgroundColor: c.track, overflow: 'hidden' }}><View style={{ height, borderRadius: 5, backgroundColor: color ?? c.glow, width: `${Math.min(100, value * 100)}%` }} /></View>;
}
/** Botón redondeado de los paneles; `lit` es la acción principal. */
export function Pad({ label, name, lit, style, ...p }: Omit<PressableProps, 'style'> & { label: string; name?: string; lit?: boolean; style?: ViewProps['style'] }) {
  const { c } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={name ?? label} {...p} style={({ pressed }) => [{ minHeight: 44, minWidth: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderWidth: 1, borderColor: lit ? c.pill : `${c.ink}26`, backgroundColor: lit ? c.pill : 'transparent', opacity: p.disabled ? 0.38 : pressed ? 0.7 : 1 }, style]}><Text bold style={{ color: lit ? c.onPill : c.ink }}>{label}</Text></Pressable>;
}
export function Button({ label, color, danger, style, ...p }: Omit<PressableProps, 'style'> & { label: string; color?: string; danger?: boolean; style?: ViewProps['style'] }) {
  const { c, area } = useUi();
  return (
    <Pressable accessibilityRole="button" {...p} style={({ pressed }) => [s.button, { backgroundColor: color ? c.pill : 'transparent', borderColor: color ? c.pill : `${c.ink}26`, opacity: p.disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}>
      <Text bold style={{ color: color ? c.onPill : danger ? area('health') : c.ink, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}
export function Chip({ label, on, color, dot, children, ...p }: PressableProps & { label: string; on: boolean; color?: string; dot?: boolean; children?: ReactNode }) {
  const { c } = useUi();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} {...p} style={[s.chip, { backgroundColor: on ? c.raised : 'transparent', borderColor: on ? color ?? c.ink : `${c.ink}22`, borderWidth: 1 }]}>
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
      <TextInput accessibilityLabel={label} placeholderTextColor={c.ink3} {...p} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: `${c.ink}18`, backgroundColor: `${c.ink}0A`, color: c.ink, ...typeface({ fontSize: 16 }), paddingHorizontal: 14, paddingVertical: 11 }} />
    </View>
  );
}
/** Fondo translúcido de las barras. Android usa un color casi sólido, que no gasta de más. */
export function Glass() {
  const { c, state } = useUi(), box = StyleSheet.absoluteFill;
  return Platform.OS === 'android' ? <View style={[box, { backgroundColor: `${c.bg}F5` }]} /> : <><BlurView intensity={60} tint={state.settings.theme === 'light' ? 'light' : 'dark'} style={box} /><View style={[box, { backgroundColor: `${c.bg}8C` }]} /></>;
}
/** Control segmentado: una sola opción a la vez. */
export function Segment<T extends string>({ options, value, onPick, label, tabs, style }: { options: [T, string][]; value: T; onPick: (v: T) => void; label?: string; tabs?: boolean; style?: ViewProps['style'] }) {
  const { c, state } = useUi(), light = state.settings.theme === 'light';
  return (
    <View accessibilityRole={tabs ? 'tablist' : undefined} accessibilityLabel={label} style={[{ flexDirection: 'row', padding: 3, borderRadius: 13, backgroundColor: `${c.ink}14` }, style]}>{options.map(([v, l]) => {
      const on = v === value;
      return <Pressable key={v} accessibilityRole={tabs ? 'tab' : 'button'} accessibilityLabel={l} accessibilityState={{ selected: on }} hitSlop={{ top: 5, bottom: 5 }} onPress={() => { if (!on) { tap(); onPick(v); } }} style={{ flex: tabs ? 1 : undefined, minHeight: 36, paddingHorizontal: tabs ? 4 : 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? (light ? '#fff' : `${c.ink}26`) : 'transparent' }}><Text size={15} bold={on} numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ color: on ? c.ink : c.ink2 }}>{l}</Text></Pressable>;
    })}</View>
  );
}
/** Lista agrupada con separadores, como los ajustes del sistema. */
export function Inset({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  const { c } = useUi(), rows = Children.toArray(children);
  return <View style={{ gap: 7 }}>{title && <Small style={{ paddingLeft: 16 }}>{title}</Small>}<View style={{ borderRadius: 20, overflow: 'hidden', backgroundColor: `${c.ink}0B` }}>{rows.map((r, i) => <View key={i}>{i > 0 && <View style={{ height: StyleSheet.hairlineWidth, marginLeft: 16, backgroundColor: `${c.ink}30` }} />}{r}</View>)}</View>{note && <Small style={{ paddingHorizontal: 16, lineHeight: 20 }}>{note}</Small>}</View>;
}
export function InsetRow({ label, icon: I, bad, on, value, children, onPress }: { label: string; icon?: LucideIcon; bad?: boolean; on?: boolean; value?: string; children?: ReactNode; onPress?: () => void }) {
  const { c, area } = useUi(), color = bad ? area('health') : c.ink;
  const body = <>{I && <I size={20} strokeWidth={1.6} color={bad ? color : c.ink2} />}<Text style={{ color, flex: children ? undefined : 1, flexShrink: 1 }}>{label}</Text>{value && <Small>{value}</Small>}{on && <Check size={19} strokeWidth={2} color={c.glow} />}{children && <View style={{ flex: 1, alignItems: 'flex-end' }}>{children}</View>}</>, box = { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 16, paddingVertical: 6 } as const;
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={on === undefined ? undefined : { selected: on }} onPress={onPress} style={({ pressed }) => [box, pressed && { backgroundColor: `${c.ink}12` }]}>{body}</Pressable> : <View style={box}>{body}</View>;
}
export function Group({ label, children }: { label: string; children: ReactNode }) {
  return <View style={{ gap: 9 }}><Text dim size={14}>{label}</Text><View style={s.wrap}>{children}</View></View>;
}
export function Tile({ h, done }: { h: Habit; done?: boolean }) {
  const { area, c } = useUi();
  const I = icons[h.icon] ?? Check, color = area(h.area);
  return <View style={[s.tile, { borderWidth: done ? 0 : 1.4, borderColor: c.track, backgroundColor: done ? color : 'transparent' }]}><I size={20} strokeWidth={1.6} color={done ? c.onAccent : color} /></View>;
}
export const s = StyleSheet.create({
  button: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 17, borderRadius: 23, borderWidth: 1 },
  chip: { minHeight: 44, minWidth: 44, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
