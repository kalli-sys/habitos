import { useEffect, useEffectEvent, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { shareAsync } from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import Svg, { Circle } from 'react-native-svg';
import { Pause, Play, Share, X } from 'lucide-react-native';
import { dotsOf, fieldCols, formatNumber, type Slide } from '@habitos/core';
import { Photo } from './Journal';
import { Bar, Big, fade, Pad, Small, Text, Title, useUi } from './ui';

const native = Platform.OS !== 'web';
/** Cada parte sube y aparece, una después de otra. */
function Rise({ at, children }: { at: number; children: ReactNode }) {
  const { still } = useUi(), [v] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => { if (still) return; const a = Animated.timing(v, { toValue: 1, duration: 650, delay: at * 110, easing: Easing.out(Easing.cubic), useNativeDriver: native }); a.start(); return () => a.stop(); }, [v, at, still]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}>{children}</Animated.View>;
}
function Count({ to, size }: { to: number; size: number }) {
  const { still } = useUi(), [n, setN] = useState(still ? to : 0);
  useEffect(() => {
    if (still) return;
    let id = 0; const start = Date.now(), step = () => { const k = Math.min(1, (Date.now() - start) / 1100); setN(Math.round(to * (1 - (1 - k) ** 4))); if (k < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }, [to, still]);
  return <Big size={size} accessibilityLabel={formatNumber(to)} maxFontSizeMultiplier={1.2} adjustsFontSizeToFit numberOfLines={1}>{formatNumber(n)}</Big>;
}
function Dots({ s, width }: { s: Slide; width: number }) {
  const { c } = useUi(), { rows, cols } = dotsOf(s), step = width / cols.length, d = Math.min(15, step * 0.76), gap = 5, h = rows * (d + gap);
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Svg width={width} height={h}>{cols.flatMap((b, i) => Array.from({ length: rows }, (_, k) => <Circle key={`${i}-${k}`} cx={step * (i + 0.5)} cy={h - d / 2 - k * (d + gap)} r={k < b.on ? d / 2 : 1} fill={k < b.on ? c.glow : c.ink3} />))}</Svg>
    <View style={{ height: 20, marginTop: 4 }}>{cols.map((b, i) => (cols.length > 12 && i % 7 ? null : <Small key={i} size={11} maxFontSizeMultiplier={1.2} style={{ position: 'absolute', left: step * (i + 0.5) - 14, width: 28, textAlign: 'center' }}>{b.label}</Small>))}</View></View>;
}
function Field({ days, width, height }: { days: boolean[]; width: number; height: number }) {
  const { c } = useUi(), cols = fieldCols(days.length), rows = Math.ceil(days.length / cols), step = Math.min(width / cols, height / rows);
  return <Svg accessibilityElementsHidden importantForAccessibility="no-hide-descendants" width={cols * step} height={rows * step}>{days.map((on, i) => <Circle key={i} cx={((i % cols) + 0.4) * step} cy={(Math.floor(i / cols) + 0.5) * step} r={step * (on ? 0.32 : 0.1)} fill={on ? c.glow : c.ink3} />)}</Svg>;
}
function SlideView({ s, width, height, top, bottom }: { s: Slide; width: number; height: number; top: number; bottom: number }) {
  const { c, still } = useUi(), photo = s.photos?.length === 1, ink = photo ? '#FFFFFF' : c.ink, ink2 = photo ? 'rgba(255,255,255,0.86)' : c.ink2, inner = width - 56, [z] = useState(() => new Animated.Value(still || !photo ? 1 : 1.14));
  useEffect(() => { if (still || !photo) return; const a = Animated.timing(z, { toValue: 1, duration: 9000, easing: Easing.out(Easing.quad), useNativeDriver: native }); a.start(); return () => a.stop(); }, [z, still, photo]);
  const cover = s.id === 'cover' && !photo;
  return (
    <View style={[{ flex: 1, backgroundColor: c.card }, fade(c.top, c.bg)]}>
      {photo && <><Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: z }] }]}><Photo id={s.photos![0]!} style={{ width, height }} /></Animated.View><View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: 'linear-gradient(180deg, rgba(6,9,8,0.5), rgba(6,9,8,0) 24%, rgba(6,9,8,0) 38%, rgba(6,9,8,0.76) 78%, rgba(6,9,8,0.9))' }]} /></>}
      <ScrollView scrollEnabled={false} style={{ flex: 1 }} contentContainerStyle={{ minHeight: height, justifyContent: cover && !s.field ? 'center' : 'flex-end', paddingTop: top, paddingBottom: bottom, paddingHorizontal: 28, gap: 11 }}>
        {s.photos && s.photos.length > 1 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{s.photos.map((p, i) => <Photo key={p} id={p} style={{ width: s.photos!.length === 2 || (s.photos!.length === 3 && !i) ? inner : (inner - 8) / 2 - 0.5, height: (height - top - bottom - 90) / 2, borderRadius: 20 }} />)}</View>}
        {s.field && <View style={{ marginBottom: 12 }}><Rise at={0}><Field days={s.field} width={inner} height={height * 0.44} /></Rise></View>}
        <Rise at={0}><Text size={17} maxFontSizeMultiplier={1.3} style={{ color: ink2 }}>{s.over}</Text></Rise>
        {s.value !== undefined && <Rise at={1}><Count to={s.value} size={height < 620 ? 78 : 108} /><Text size={23} maxFontSizeMultiplier={1.3} style={{ color: ink }}>{s.unit}</Text></Rise>}
        {s.title && <Rise at={1}><Title maxFontSizeMultiplier={1.2} size={cover ? 78 : height < 620 ? 29 : 38} style={{ color: ink, fontWeight: cover ? '200' : '300' }}>{s.title}</Title></Rise>}
        {s.text && <Rise at={2}><Text size={height < 620 ? 18 : 22} maxFontSizeMultiplier={1.2} style={{ color: ink, lineHeight: height < 620 ? 25 : 31 }}>{s.text}</Text></Rise>}
        {s.bars && <Rise at={2}><View style={{ marginTop: 8 }}><Dots s={s} width={inner} /></View></Rise>}
        {s.rows && <View style={{ marginTop: 4 }}>{s.rows.map((r, i) => <Rise key={r.label} at={2 + i}><View style={{ gap: 8, paddingVertical: height < 620 ? 7 : 11, borderTopWidth: 1, borderColor: c.line }}><View style={{ flexDirection: 'row', gap: 14, alignItems: 'baseline' }}><Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={{ flex: 1 }}>{r.label}</Text>{r.value && <Small size={14} maxFontSizeMultiplier={1.3}>{r.value}</Small>}</View>{r.share !== undefined && <Bar value={r.share} height={12} />}</View></Rise>)}</View>}
        {s.note && <Rise at={3}><Text size={16} maxFontSizeMultiplier={1.3} style={{ color: ink2, lineHeight: 23 }}>{s.note}</Text></Rise>}
      </ScrollView>
    </View>
  );
}

/** Presentación a pantalla completa. Avanza sola; se toca para seguir y se mantiene para detener. */
export function Story({ slides, name, onClose, onEntry, end }: { slides: Slide[]; name: string; onClose: () => void; onEntry?: (id: string) => void; /** Lo que sigue, en la última tarjeta. */ end?: ReactNode }) {
  const { still, c, toast, message } = useUi(), size = useWindowDimensions(), inset = useSafeAreaInsets();
  const wide = size.width >= 720, width = wide ? 470 : size.width, height = wide ? Math.min(836, size.height * 0.94) : size.height;
  const [n, setN] = useState(0), [hold, setHold] = useState(false), [paused, setPaused] = useState(false), [busy, setBusy] = useState(false), s = slides[n]!;
  const [bar] = useState(() => new Animated.Value(0)), left = useRef(0), shot = useRef<ComponentRef<typeof View>>(null), stop = hold || paused || busy || still || Boolean(s.last);
  const go = (by: number) => { left.current = 0; bar.setValue(0); setN((x) => Math.max(0, Math.min(slides.length - 1, x + by))); };
  const next = useEffectEvent(() => go(1)), time = s.text || s.rows ? 9000 : 6500;
  useEffect(() => { const id = bar.addListener(({ value }) => { left.current = value; }); return () => bar.removeListener(id); }, [bar]);
  // Al soltar sigue desde donde se detuvo.
  useEffect(() => { if (stop) return; const a = Animated.timing(bar, { toValue: 1, duration: time * (1 - left.current), easing: Easing.linear, useNativeDriver: false }); a.start(({ finished }) => { if (finished) next(); }); return () => a.stop(); }, [n, stop, bar, time]);
  async function share() {
    setBusy(true);
    try { await shareAsync(await captureRef(shot, { format: 'png', quality: 1 }), { mimeType: 'image/png', dialogTitle: name }); } catch { toast('No se pudo compartir la tarjeta'); }
    setBusy(false);
  }
  const ink = s.photos?.length === 1 ? '#FFFFFF' : c.ink, tool = (I: typeof X, label: string, onPress: () => void) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', opacity: pressed || busy ? 0.5 : 1 })}><I size={20} strokeWidth={1.7} color={ink} /></Pressable>;
  const step = (by: number, label: string, w: `${number}%`) => <Pressable accessibilityRole="button" accessibilityLabel={label} style={{ width: w, height: '100%' }} delayLongPress={320} onPressIn={() => setHold(true)} onPressOut={() => setHold(false)} onLongPress={() => {}} onPress={() => go(by)} />;
  return (
    <Modal visible transparent={wide} animationType={still ? 'none' : 'fade'} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: wide ? `${c.bg}E6` : c.bg }}><View style={{ width, height, borderRadius: wide ? 34 : 0, overflow: 'hidden' }}>
        <View ref={shot} collapsable={false} style={{ flex: 1 }}><SlideView key={s.id} s={s} width={width} height={height} top={(wide ? 16 : inset.top) + 84} bottom={(wide ? 0 : inset.bottom) + (s.last && end ? 158 : s.entry && onEntry ? 104 : 38)} /></View>
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>{step(-1, 'Tarjeta anterior', '32%')}{step(1, 'Tarjeta siguiente', '68%')}</View>
        <View pointerEvents="box-none" style={{ position: 'absolute', top: (wide ? 0 : inset.top) + 14, left: 16, right: 10 }}><View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 4, paddingRight: 6 }}>{slides.map((x, i) => <View key={x.id} style={{ flex: 1, height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: `${ink}44` }}><Animated.View style={{ height: 3, backgroundColor: ink, width: i < n || (i === n && (s.last || still)) ? '100%' : i === n ? bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) : '0%' }} /></View>)}</View>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 6 }}><Small accessibilityLiveRegion="polite" style={{ flex: 1, color: ink }}>{n + 1} de {slides.length}</Small>{tool(Share, 'Compartir esta tarjeta', () => void share())}{!still && tool(paused ? Play : Pause, paused ? 'Continuar' : 'Pausar', () => setPaused(!paused))}{tool(X, 'Cerrar', onClose)}</View></View>
        {(s.last ? end : s.entry && onEntry) && <View pointerEvents="box-none" style={{ position: 'absolute', left: 28, bottom: (wide ? 0 : inset.bottom) + 38 }}>{s.last ? end : <Pad label="Abrir la entrada" onPress={() => onEntry!(s.entry!)} style={{ paddingHorizontal: 18 }} />}</View>}
        {message && <View style={{ position: 'absolute', bottom: 30, alignSelf: 'center', padding: 14, borderRadius: 18, backgroundColor: c.rail2 }}><Text size={15} style={{ color: '#FFFFFF' }}>{message.text}</Text></View>}
      </View></View>
    </Modal>
  );
}
