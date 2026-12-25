import { Tabs } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Heart, House, NotebookPen, Repeat2, Target } from 'lucide-react-native';
import { TABS, type TabId } from '@habitos/core';
import { WIDE } from '../../src/screens';
import { tap, Text, useUi } from '../../src/ui';

const glyph = { inicio: House, habitos: Repeat2, metas: Target, bienestar: Heart, diario: NotebookPen } satisfies Record<TabId, typeof House>;
const route = (id: TabId) => (id === 'inicio' ? 'index' : id);

/** Barra inferior en teléfonos y barra lateral en pantallas anchas. */
export default function Layout() {
  const { c } = useUi();
  const inset = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= WIDE;
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: c.bg } }}
      tabBar={({ state, navigateToTab }) => (
        <View accessibilityRole="tablist" style={wide
          ? { width: 208, paddingTop: inset.top + 24, paddingLeft: inset.left + 12, paddingRight: 12, gap: 2, backgroundColor: c.bg, borderRightWidth: 1, borderRightColor: c.line }
          : { position: 'absolute', left: 10, right: 10, bottom: inset.bottom + 10, maxWidth: 430, marginHorizontal: 'auto', flexDirection: 'row', padding: 5, borderRadius: 32, backgroundColor: c.raised, borderWidth: 1, borderColor: c.line }}>
          {TABS.map((t) => {
            const r = state.routes.find((x) => x.name === route(t.id)), on = state.routes[state.index] === r, I = glyph[t.id];
            return (
              <Pressable key={t.id} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} onPress={() => { tap(); if (r) navigateToTab(r.key); }}
                style={wide ? { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 46, paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? c.pill : 'transparent' }
                  : { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 8, borderRadius: 27, backgroundColor: on ? c.pill : 'transparent' }}>
                <I size={22} strokeWidth={1.9} color={on ? c.onPill : c.ink2} />
                <Text size={wide ? 16 : 11} bold style={{ color: on ? c.onPill : c.ink2 }} numberOfLines={1} maxFontSizeMultiplier={wide ? undefined : 1.3}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}>
      {TABS.map((t) => <Tabs.Screen key={t.id} name={route(t.id)} options={{ title: t.label }} />)}
    </Tabs>
  );
}
