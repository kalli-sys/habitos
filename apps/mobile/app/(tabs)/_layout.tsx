import { Tabs, useRouter } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart, House, NotebookPen, Plus, Repeat2, Target } from 'lucide-react-native';
import { TABS, type TabId } from '@habitos/core';
import { WIDE } from '../../src/screens';
import { fade, tap, Text, useUi, type Skin } from '../../src/ui';

const glyph = { inicio: House, habitos: Repeat2, metas: Target, bienestar: Heart, diario: NotebookPen } satisfies Record<TabId, typeof House>;
const route = (id: TabId) => (id === 'inicio' ? 'index' : id);

/** La barra es oscura en los dos modos. */
const bar = (c: Skin) => ({ backgroundColor: c.rail2, boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.12), 0px 18px 34px -16px rgba(0,0,0,0.65)', ...fade(c.rail1, c.rail2) });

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
          ? { width: 76, flex: 1, marginTop: inset.top + 14, marginBottom: inset.bottom + 14, marginLeft: inset.left + 14, paddingVertical: 14, alignItems: 'center', gap: 6, borderRadius: 28, ...bar(c) }
          : { flex: 1, maxWidth: 400, flexDirection: 'row', padding: 5, borderRadius: 30, ...bar(c) }}>
          {TABS.map((t) => {
            const r = state.routes.find((x) => x.name === route(t.id)), on = state.routes[state.index] === r, I = glyph[t.id];
            return (
              <Pressable key={t.id} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} onPress={() => { tap(); if (r) navigateToTab(r.key); }}
                style={{ ...(wide ? { width: 60 } : { flex: 1 }), alignItems: 'center', justifyContent: 'center', gap: 3, height: wide ? 58 : 50, borderRadius: wide ? 18 : 22, backgroundColor: on ? c.railOn : 'transparent' }}>
                <I size={22} strokeWidth={on ? 2 : 1.6} color={on ? '#FFFFFF' : c.railInk} />
                <Text size={11} style={{ color: on ? '#FFFFFF' : c.railInk }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>{t.label}</Text>
              </Pressable>
            );
          })}
          {wide && <Pressable accessibilityRole="button" accessibilityLabel="Registrar o crear" onPress={() => router.push('/registrar')} style={{ marginTop: 10, width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: c.add }}><Plus size={22} color={c.onAdd} /></Pressable>}
        </View>
        {!wide && <Pressable accessibilityRole="button" accessibilityLabel="Registrar o crear" onPress={() => { tap(); router.push('/registrar'); }} style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: c.add, boxShadow: c.lift }}><Plus size={23} strokeWidth={1.8} color={c.onAdd} /></Pressable>}
        </View>
      )}>
      {TABS.map((t) => <Tabs.Screen key={t.id} name={route(t.id)} options={{ title: t.label }} />)}
    </Tabs>
  );
}
