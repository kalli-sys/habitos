import { Children, createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, AppState as Lifecycle, Platform, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, useWindowDimensions, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewProps, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BlurView } from 'expo-blur';
import {
  Apple, Bed, Bike, BookOpen, Brain, Brush, Check, CigaretteOff, Droplet, Dumbbell, Flower2, Footprints, Heart, Languages, Leaf, Music, PenLine,
  Smartphone, Sparkles, Sun, type LucideIcon,
} from 'lucide-react-native';
import { areaNames, AREA_IDS, dayOf, isEmoji, logIndex, ownCategories, paletteOf, palettes, type AppState, type AreaId, type Habit, type LogIndex, type PaletteName, type Surface, type ThemeName } from '@habitos/core';
import { store } from './storage';

export const icons: Record<string, LucideIcon> = {
  check: Check, book: BookOpen, flower: Flower2, dumbbell: Dumbbell, pen: PenLine, droplet: Droplet, languages: Languages, bed: Bed, footprints: Footprints,
  bike: Bike, apple: Apple, brain: Brain, heart: Heart, sun: Sun, leaf: Leaf, music: Music, brush: Brush, phone: Smartphone, nosmoke: CigaretteOff, sparkles: Sparkles,
};

interface Ui {
  state: AppState; idx: LogIndex; today: string; c: Skin; still: boolean;
  toast: (text: string, undo?: () => void) => void; message: { text: string; undo?: () => void } | null; clear: () => void;
  timer: { habitId: string; minutes: number; endsAt: number } | null; startTimer: (habitId: string, minutes: number) => void; stopTimer: () => void;
}
/** El relieve de cada modo, igual que en la web: `lift` levanta lo que se toca, `well` hunde lo que se escribe o se elige. */
const relief = (theme: ThemeName, shade: string) => {
  const dim = (a: number) => `rgba(${shade.replaceAll(' ', ',')},${a})`;
  return theme === 'dark'
    ? { lift: 'inset 0px 1px 0px rgba(255,255,255,0.07), 0px 8px 16px -10px rgba(0,0,0,0.8)', panel: 'inset 0px 1px 0px rgba(255,255,255,0.05), 0px 20px 40px -28px rgba(0,0,0,1)', well: 'inset 0px 1px 3px rgba(0,0,0,0.5)' }
    : { lift: `0px 1px 2px ${dim(0.1)}, 0px 8px 16px -9px ${dim(0.32)}`, panel: `0px 2px 4px ${dim(0.05)}, 0px 24px 40px -28px ${dim(0.42)}`, well: `inset 0px 1px 3px ${dim(0.13)}` };
};
export type Skin = Surface & ReturnType<typeof relief>;
const skin = (p: PaletteName, t: ThemeName): Skin => ({ ...palettes[p][t], ...relief(t, palettes[p][t].shade) });
const skins = { verde: { dark: skin('verde', 'dark'), light: skin('verde', 'light') }, negro: { dark: skin('negro', 'dark'), light: skin('negro', 'light') } } satisfies Record<PaletteName, Record<ThemeName, Skin>>;
export const fade = (a: string, b: string, at = 100) => ({ experimental_backgroundImage: `linear-gradient(180deg, ${a}, ${b} ${at}%)` });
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
  const { theme, motion } = state.settings, palette = paletteOf(state.settings);
  const ui = useMemo<Ui>(() => ({
    state, today, message, idx: logIndex(state), c: skins[palette][theme], still: motion === 'reduced' || systemStill,
    toast: (text, undo) => setMessage({ text, undo }), clear: () => setMessage(null),
    timer, startTimer: (habitId, minutes) => setTimer({ habitId, minutes, endsAt: Date.now() + minutes * 60_000 }), stopTimer: () => setTimer(null),
  }), [state, today, message, timer, theme, palette, motion, systemStill]);
  return <Ctx.Provider value={ui}>{children}</Ctx.Provider>;
}

export const tap = () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };
export const success = () => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); };

const faces = { '200': 'Outfit_200ExtraLight', '300': 'Outfit_300Light', '400': 'Outfit_400Regular', '500': 'Outfit_500Medium', '600': 'Outfit_600SemiBold' } as const;
/** Cada grosor es un archivo aparte. */
export function typeface(...styles: StyleProp<TextStyle>[]): TextStyle {
  const { fontWeight = '400', ...rest } = StyleSheet.flatten(styles) as TextStyle;
  return { fontFamily: faces[String(fontWeight) as keyof typeof faces] ?? faces['600'], ...rest };
}
/** Letra de máquina para datos, fechas y etiquetas. */
export const MONO = 'GeistMono_400Regular';
export function Text({ style, dim, size = 16.5, bold, ...p }: TextProps & { dim?: boolean; size?: number; bold?: boolean }) {
  const { c } = useUi();
  return <RNText {...p} style={typeface({ color: dim ? c.ink2 : c.ink, fontSize: size, fontWeight: bold ? '500' : '400', letterSpacing: -size * 0.008, fontVariant: ['tabular-nums'] }, style)} />;
}
/** Cifras grandes, delgadas. */
export function Big({ style, size = 52, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText {...p} style={typeface({ color: c.ink, fontWeight: size >= 34 ? '200' : '300', fontSize: size, lineHeight: size * 1.1, letterSpacing: -size * 0.045, fontVariant: ['tabular-nums'] }, style)} />;
}
/** Título de sección o de pantalla vacía. */
export function Title({ style, size = 22, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText accessibilityRole="header" {...p} style={typeface({ color: c.ink, fontWeight: size > 28 ? '400' : '500', fontSize: size, lineHeight: size * 1.2, letterSpacing: -size * (size > 28 ? 0.035 : 0.012) }, style)} />;
}
/** Datos secundarios, en letra de máquina. */
export function Small({ style, size = 13, ...p }: TextProps & { size?: number }) {
  const { c } = useUi();
  return <RNText {...p} style={[{ color: c.ink3, fontSize: size, letterSpacing: -size * 0.02 }, style, { fontFamily: MONO, fontWeight: undefined }]} />;
}
/** Etiqueta corta en mayúsculas. */
export function Label({ style, children, numberOfLines }: { numberOfLines?: number; style?: StyleProp<TextStyle>; children: ReactNode }) {
  const { c } = useUi();
  return <RNText numberOfLines={numberOfLines} style={[{ fontFamily: MONO, fontSize: 11.5, letterSpacing: 0.7, textTransform: 'uppercase', color: c.ink3 }, style]}>{children}</RNText>;
}
/** Espacio que tiene un cuadro de Inicio; fuera del tablero no hay límite. */
export const Room = createContext<{ width: number; height?: number }>({ width: Infinity });
export const useSlim = () => useContext(Room).width < 250;
export function Card({ style, ...p }: ViewProps) {
  const { c } = useUi(), room = useContext(Room), slim = room.width < 250, box = [{ backgroundColor: c.card, borderRadius: 26, padding: slim ? 15 : 20, gap: slim ? 10 : 14, boxShadow: c.panel, borderBottomWidth: 1, borderColor: `${c.glow}55` }, fade(c.top, c.card, 46), style];
  // Con un alto elegido, lo que no cabe se recorre dentro del cuadro.
  return room.height ? <View style={[box, { height: room.height, padding: 0, overflow: 'hidden' }]}><ScrollView nestedScrollEnabled contentContainerStyle={{ padding: 20, gap: 14 }}><Room.Provider value={{ width: room.width }}>{p.children}</Room.Provider></ScrollView></View> : <View {...p} style={box} />;
}
export function Panel({ title, meta, children, style }: { title: string; meta?: string; children: ReactNode; style?: ViewProps['style'] }) {
  return <Card style={style}><View style={s.row}><Title size={17.5} style={{ flex: 1 }}>{title}</Title>{meta && <Small>{meta}</Small>}</View>{children}</Card>;
}
/** Avance en rayitas, como en la web. */
export function Bar({ value, height = 16 }: { value: number; height?: number }) {
  const { c } = useUi(), [wide, setWide] = useState(0), n = Math.floor((wide + 3) / 7), lit = value > 0 ? Math.max(1, Math.round(Math.min(1, value) * n)) : 0;
  return <View onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ height, flexDirection: 'row', gap: 3, overflow: 'hidden' }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ width: 4, height, backgroundColor: i < lit ? c.glow : c.track }} />)}</View>;
}
/** Botón redondeado de los paneles; `lit` es la acción principal. */
export function Pad({ label, name, lit, style, ...p }: Omit<PressableProps, 'style'> & { label: string; name?: string; lit?: boolean; style?: ViewProps['style'] }) {
  const { c } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={name ?? label} {...p} style={({ pressed }) => [{ minHeight: 44, minWidth: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, backgroundColor: lit ? c.pill : c.key, boxShadow: c.lift, opacity: p.disabled ? 0.38 : pressed ? 0.7 : 1 }, lit && fade(c.key1, c.key2), style]}><Text bold style={{ color: lit ? c.onPill : c.ink }}>{label}</Text></Pressable>;
}
export function Button({ label, color, danger, style, ...p }: Omit<PressableProps, 'style'> & { label: string; color?: string; danger?: boolean; style?: ViewProps['style'] }) {
  const { c } = useUi();
  return (
    <Pressable accessibilityRole="button" {...p} style={({ pressed }) => [s.button, { backgroundColor: color ? c.pill : c.key, boxShadow: c.lift, opacity: p.disabled ? 0.4 : pressed ? 0.7 : 1 }, Boolean(color) && fade(c.key1, c.key2), style]}>
      <Text bold style={{ color: color ? c.onPill : danger ? c.bad : c.ink, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}
export function Chip({ label, on, color, children, ...p }: PressableProps & { label: string; on: boolean; color?: string; children?: ReactNode }) {
  const { c } = useUi();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} {...p} style={[s.chip, { backgroundColor: on ? c.pill : c.key, boxShadow: on ? undefined : c.lift }]}>
      {children ?? <Text size={15} style={on && { color: c.onPill }}>{label}</Text>}
    </Pressable>
  );
}
export function Field({ label, ...p }: TextInputProps & { label: string }) {
  const { c } = useUi(), [on, setOn] = useState(false);
  return (
    <View style={{ gap: 1, flexGrow: 1, flexShrink: 1, minWidth: 0, flexBasis: 110, borderRadius: 18, backgroundColor: c.sunk, boxShadow: c.well, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 5, borderWidth: 1.5, borderColor: on ? `${c.ink}70` : 'transparent' }}>
      <Text size={13} style={{ color: c.ink3 }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.ink3} {...p} onFocus={(e) => { setOn(true); p.onFocus?.(e); }} onBlur={(e) => { setOn(false); p.onBlur?.(e); }} style={[{ minHeight: 36, minWidth: 0, width: '100%', color: c.ink, ...typeface({ fontSize: 17.5 }), padding: 0, paddingVertical: 4 }, Platform.OS === 'web' && { outlineWidth: 0 }]} />
    </View>
  );
}
/** Fondo translúcido de las barras. Android usa un color casi sólido, que no gasta de más. */
export function Glass() {
  const { c, state } = useUi(), box = StyleSheet.absoluteFill;
  return Platform.OS === 'android' ? <View style={[box, { backgroundColor: `${c.bg}F5` }]} /> : <><BlurView intensity={60} tint={state.settings.theme === 'light' ? 'light' : 'dark'} style={box} /><View style={[box, { backgroundColor: `${c.bg}8C` }]} /></>;
}
/** Control segmentado: una sola opción a la vez. */
const sideFade = (side: 'left' | 'right', color: string) => { const g = `linear-gradient(${side === 'left' ? 270 : 90}deg, ${color}00, ${color})`; return (Platform.OS === 'web' ? { backgroundImage: g } : { experimental_backgroundImage: g }) as ViewStyle; };
export function Segment<T extends string>({ options, value, onPick, label, tabs, counts, style }: { options: [T, string][]; value: T; onPick: (v: T) => void; label?: string; tabs?: boolean; /** Pendientes por opción. */ counts?: Partial<Record<string, number>>; style?: ViewProps['style'] }) {
  const { c } = useUi(), narrow = useWindowDimensions().width < 360, many = Boolean(tabs) && options.length > 5, five = tabs && options.length > 4 && !many;
  const box = useRef<ComponentRef<typeof ScrollView>>(null), at = useRef<Record<string, { x: number; width: number }>>({}), size = useRef({ view: 0, all: 0, x: 0 }), [more, setMore] = useState({ l: false, r: false });
  const look = () => { const { view, all, x } = size.current, l = x > 4, r = view > 0 && x + view < all - 4; setMore((m) => (m.l === l && m.r === r ? m : { l, r })); };
  const reveal = () => { const p = at.current[value]; if (p && size.current.view) box.current?.scrollTo({ x: Math.max(0, p.x - (size.current.view - p.width) / 2), animated: false }); };
  useEffect(reveal, [value]);
  const row = options.map(([v, l]) => {
    const on = v === value, n = counts?.[v] ?? 0;
    return <Pressable key={v} accessibilityRole={tabs ? 'tab' : 'button'} accessibilityLabel={n ? `${l}, ${n} sin abrir` : l} accessibilityState={{ selected: on }} hitSlop={{ top: 5, bottom: 5 }} onLayout={many ? (e) => { at.current[v] = e.nativeEvent.layout; if (on) reveal(); } : undefined} onPress={() => { if (!on) { tap(); onPick(v); } }} style={{ flexDirection: 'row', gap: 6, flexGrow: tabs ? 1 : 0, flexShrink: many ? 0 : 1, minHeight: 36, paddingHorizontal: many ? 13 : tabs ? (five ? 3 : 6) : 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.key : 'transparent', boxShadow: on ? c.lift : undefined }}><Text size={five ? (narrow ? 13 : 14) : 15} bold={on} numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ color: on ? c.ink : c.ink2 }}>{l}</Text>{n > 0 && <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: c.glow }}><Text size={11.5} maxFontSizeMultiplier={1.1} style={{ color: c.onOk, lineHeight: 15 }}>{n}</Text></View>}</Pressable>;
  });
  const shell = { borderRadius: 14, backgroundColor: c.sunk, boxShadow: c.well };
  if (!many) return <View accessibilityRole={tabs ? 'tablist' : undefined} accessibilityLabel={label} style={[{ flexDirection: 'row', padding: 4 }, shell, style]}>{row}</View>;
  // Si no caben se deslizan: la elegida queda a la vista y el borde se desvanece donde hay más.
  const edge = (side: 'left' | 'right') => <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, [side]: 0, width: 40, ...sideFade(side, c.sunk) }} />;
  return <View style={[shell, { overflow: 'hidden' }, style, { maxWidth: 600 }]}><ScrollView ref={box} horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={label} scrollEventThrottle={32} onLayout={(e) => { size.current.view = e.nativeEvent.layout.width; reveal(); look(); }} onContentSizeChange={(w) => { size.current.all = w; look(); }} onScroll={(e) => { size.current.x = e.nativeEvent.contentOffset.x; look(); }} contentContainerStyle={{ flexGrow: 1, padding: 4 }}>{row}</ScrollView>{more.l && edge('left')}{more.r && edge('right')}</View>;
}
/** Lista agrupada con separadores, como los ajustes del sistema. */
export function Inset({ title, note, well, children }: { title?: string; note?: string; /** Hundido, para usarse dentro de una hoja. */ well?: boolean; children: ReactNode }) {
  const { c } = useUi(), rows = Children.toArray(children);
  return <View style={{ gap: 7 }}>{title && <Label style={{ paddingLeft: 16 }}>{title}</Label>}<View style={{ borderRadius: 20, backgroundColor: well ? c.sunk : c.card, boxShadow: well ? c.well : c.panel }}>{rows.map((r, i) => <View key={i}>{i > 0 && <View style={{ height: StyleSheet.hairlineWidth, marginLeft: 16, backgroundColor: `${c.ink}30` }} />}{r}</View>)}</View>{note && <Text size={14} style={{ paddingHorizontal: 16, lineHeight: 20, color: c.ink3 }}>{note}</Text>}</View>;
}
export function InsetRow({ label, icon: I, bad, on, value, wrap, children, onPress }: { label: string; icon?: LucideIcon; /** Baja el control a otra línea si no cabe. */ wrap?: boolean; bad?: boolean; on?: boolean; value?: string; children?: ReactNode; onPress?: () => void }) {
  const { c } = useUi(), color = bad ? c.bad : c.ink;
  const body = <>{I && <I size={20} strokeWidth={1.6} color={bad ? color : c.ink2} />}<Text style={{ color, flex: children ? undefined : 1, flexShrink: 1 }}>{label}</Text>{value && <Small>{value}</Small>}{on && <Check size={19} strokeWidth={2} color={c.glow} />}{children && <View style={wrap ? { flexGrow: 1, alignItems: 'flex-end' } : { flex: 1, alignItems: 'flex-end' }}>{children}</View>}</>, box = { flexDirection: 'row', alignItems: 'center', columnGap: 14, rowGap: 6, minHeight: 52, paddingHorizontal: 16, paddingVertical: 6, flexWrap: wrap ? 'wrap' : 'nowrap' } as const;
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={on === undefined ? undefined : { selected: on }} onPress={onPress} style={({ pressed }) => [box, pressed && { backgroundColor: `${c.ink}12` }]}>{body}</Pressable> : <View style={box}>{body}</View>;
}
export function Group({ label, children }: { label: string; children: ReactNode }) {
  return <View style={{ gap: 9 }}><Label>{label}</Label><View style={s.wrap}>{children}</View></View>;
}
/** Icono de la app o un emoji del teclado, dibujado con el mismo trazo de un solo color. */
export function Glyph({ name, size = 20, color, strokeWidth = 1.6 }: { name: string; size?: number; color: string; strokeWidth?: number }) {
  if (!icons[name] && isEmoji(name)) return <RNText allowFontScaling={false} accessibilityElementsHidden importantForAccessibility="no" style={{ fontFamily: 'NotoEmoji_400Regular', fontSize: size * 1.05, lineHeight: size * 1.25, color, textAlign: 'center' }}>{name}</RNText>;
  const I = icons[name] ?? Check; return <I size={size} strokeWidth={strokeWidth} color={color} />;
}
export const HabitIcon = ({ h, color }: { h: Habit; color: string }) => <Glyph name={h.icon} color={color} />;
/** Opciones en una sola línea que se desliza, con la elegida a la vista. */
export function Strip({ edge = 16, at, children }: { edge?: number; /** Lugar de la elegida. */ at?: number; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  return <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" onLayout={() => { if (at && at > 2) ref.current?.scrollTo({ x: (at - 1) * 96, animated: false }); }} style={{ marginHorizontal: -edge, flexGrow: 0 }} contentContainerStyle={{ gap: 7, paddingHorizontal: edge, paddingVertical: 4 }}>{children}</ScrollView>;
}
/** Categorías de la app y las propias. Una nueva se escribe aquí mismo. */
export function CategoryPick({ area, category, onPick }: { area: AreaId; category?: string; onPick: (area: AreaId, category?: string) => void }) {
  const { state, c } = useUi(), [adding, setAdding] = useState(false), own = ownCategories(state);
  return <><Strip at={category ? own.indexOf(category) + 1 : own.length + AREA_IDS.indexOf(area) + 1}><Chip label="+ Agregar" on={adding} color={c.ink} onPress={() => { setAdding(!adding); onPick('habits'); }} />
    {own.map((n) => <Chip key={n} label={n} on={!adding && n === category} color={c.ink} onPress={() => { setAdding(false); onPick('habits', n); }} />)}
    {AREA_IDS.map((a) => <Chip key={a} label={areaNames[a]} on={!adding && !category && a === area} color={c.ink} onPress={() => { setAdding(false); onPick(a); }} />)}</Strip>
    {adding && <View style={s.row}><Field label="Nombre de la categoría" autoFocus maxLength={30} value={category ?? ''} placeholder="Familia" onChangeText={(t) => onPick('habits', t)} /></View>}</>;
}
export function Tile({ h, done }: { h: Habit; done?: boolean }) {
  const { c } = useUi();
  return <View style={[s.tile, { backgroundColor: done ? c.ok : c.key, boxShadow: c.lift }]}><Glyph name={h.icon} color={done ? c.onOk : c.ink} /></View>;
}
export const s = StyleSheet.create({
  button: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 17, borderRadius: 23 },
  chip: { minHeight: 44, minWidth: 44, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
