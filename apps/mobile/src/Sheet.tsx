import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X, type LucideIcon } from 'lucide-react-native';
import { Hold } from './Pages';
import { InsetRow, Title, useUi } from './ui';

const Close = createContext<(then?: () => void) => void>(() => {});
/** Hoja que sube desde abajo y se cierra arrastrándola o tocando fuera. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { c, still } = useUi(), inset = useSafeAreaInsets(), tall = useWindowDimensions().height;
  const [y] = useState(() => new Animated.Value(still ? 0 : tall)), latest = useRef<(then?: () => void) => void>(() => {}), leaving = useRef(false);
  const [held, setHeld] = useState(false);
  function close(then?: () => void) {
    if (leaving.current) return;
    leaving.current = true;
    // iOS no abre un selector ni el teclado mientras esta ventana se está cerrando.
    const end = () => { onClose(); if (then) setTimeout(then, Platform.OS === 'ios' ? 320 : 0); };
    if (still) end(); else Animated.timing(y, { toValue: tall, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start(end);
  }
  useEffect(() => { latest.current = close; });
  const [pan] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => { if (g.dy > 110 || (g.dy > 30 && g.vy > 0.6)) latest.current(); else Animated.spring(y, { toValue: 0, bounciness: 2, useNativeDriver: Platform.OS !== 'web' }).start(); },
    onPanResponderTerminate: () => Animated.spring(y, { toValue: 0, bounciness: 2, useNativeDriver: Platform.OS !== 'web' }).start(),
  }));
  useEffect(() => { if (!still) Animated.spring(y, { toValue: 0, bounciness: 2, speed: 16, useNativeDriver: Platform.OS !== 'web' }).start(); }, [still, y]);
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => close()}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Animated.View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#050706', opacity: y.interpolate({ inputRange: [0, tall], outputRange: [0.58, 0] }) }}><Pressable accessibilityLabel="Cerrar" onPress={() => close()} style={{ flex: 1 }} /></Animated.View>
      <Animated.View accessibilityViewIsModal style={{ width: '100%', maxWidth: 560, maxHeight: '88%', alignSelf: 'center', borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: c.card, transform: [{ translateY: y }] }}>
        <View {...pan.panHandlers} style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12 }}><View style={{ width: 38, height: 5, borderRadius: 3, alignSelf: 'center', backgroundColor: `${c.ink}40`, marginBottom: 8 }} /><View style={{ flexDirection: 'row', alignItems: 'center' }}><Title size={20} selectable={false} numberOfLines={1} style={{ flex: 1, userSelect: 'none' }}>{title}</Title><Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={() => close()} style={{ width: 44, height: 44, marginRight: -8, alignItems: 'center', justifyContent: 'center' }}><X size={20} strokeWidth={1.7} color={c.ink2} /></Pressable></View></View>
        <Close.Provider value={close}><Hold.Provider value={setHeld}><ScrollView scrollEnabled={!held} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: inset.bottom + 24, gap: 18 }}>{children}</ScrollView></Hold.Provider></Close.Provider>
      </Animated.View></KeyboardAvoidingView></Modal>
  );
}
/** Renglón de una hoja: primero la cierra y después hace lo suyo. */
export function SheetRow({ run, ...p }: { label: string; icon?: LucideIcon; bad?: boolean; on?: boolean; value?: string; run: () => void }) {
  const close = useContext(Close);
  return <InsetRow {...p} onPress={() => close(run)} />;
}
export const useCloseSheet = () => useContext(Close);
