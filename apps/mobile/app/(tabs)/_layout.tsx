import { Tabs, useRouter } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart, House, NotebookPen, Plus, Repeat2, Target } from 'lucide-react-native';
import { TABS, type TabId } from '@habitos/core';
import { WIDE } from '../../src/screens';
import { Glass, tap, Text, useUi } from '../../src/ui';

const glyph = { inicio: House, habitos: Repeat2, metas: Target, bienestar: Heart, diario: NotebookPen } satisfies Record<TabId, typeof House>;
const route = (id: TabId) => (id === 'inicio' ? 'index' : id);

/** Barra inferior en teléfonos y barra lateral en pantallas anchas. */
export default function Layout() {
  const { c } = useUi();
  const router = useRouter();
  const inset = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= WIDE;
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: c.bg } }}
      tabBar={({ state, navigateToTab }) => (
        <View pointerEvents="box-none" style={wide ? undefined : { position: 'absolute', left: 10, right: 10, bottom: inset.bottom + 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
        <View accessibilityRole="tablist" style={wide
          ? { width: 208, flex: 1, paddingTop: inset.top + 24, paddingLeft: inset.left + 12, paddingRight: 12, gap: 2, backgroundColor: c.bg, borderRightWidth: 1, borderRightColor: `${c.ink}12` }
          : { flex: 1, maxWidth: 400, flexDirection: 'row', paddingHorizontal: 6, borderRadius: 30, overflow: 'hidden', borderWidth: 1, borderColor: `${c.ink}14` }}>
          {!wide && <Glass />}
          {TABS.map((t) => {
            const r = state.routes.find((x) => x.name === route(t.id)), on = state.routes[state.index] === r, I = glyph[t.id];
            return (
              <Pressable key={t.id} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} onPress={() => { tap(); if (r) navigateToTab(r.key); }}
                style={wide ? { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 46, paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? c.raised : 'transparent' }
                  : { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, height: 58 }}>
                <I size={22} strokeWidth={on && !wide ? 2.1 : 1.6} color={on ? c.ink : wide ? c.ink2 : c.ink3} />
                <Text size={wide ? 16 : 11} bold style={{ color: on ? c.ink : wide ? c.ink2 : c.ink3 }} numberOfLines={1} adjustsFontSizeToFit={!wide} maxFontSizeMultiplier={wide ? undefined : 1.3}>{t.label}</Text>
              </Pressable>
            );
          })}
          {wide && <Pressable accessibilityRole="button" accessibilityLabel="Registrar o crear" onPress={() => router.push('/registrar')} style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 48, paddingHorizontal: 12, borderRadius: 24, backgroundColor: c.pill }}><Plus size={20} color={c.onPill} /><Text bold style={{ color: c.onPill }}>Registrar</Text></Pressable>}
        </View>
        {!wide && <Pressable accessibilityRole="button" accessibilityLabel="Registrar o crear" onPress={() => { tap(); router.push('/registrar'); }} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: c.pill }}><Plus size={21} strokeWidth={1.8} color={c.onPill} /></Pressable>}
        </View>
      )}>
      {TABS.map((t) => <Tabs.Screen key={t.id} name={route(t.id)} options={{ title: t.label }} />)}
    </Tabs>
  );
}
