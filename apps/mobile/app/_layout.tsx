import { Stack } from 'expo-router';
import { BigShoulders_800ExtraBold } from '@expo-google-fonts/big-shoulders/800ExtraBold';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { Pressable, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { usedFiles } from '@habitos/core';
import { useEffect } from 'react';
import { cleanPhotos } from '../src/photos';
import { store } from '../src/storage';
import { TimerBar } from '../src/Routines';
import { Text, UiProvider, useUi } from '../src/ui';

export default function Layout() {
  const [ready, failed] = useFonts({ BigShoulders_800ExtraBold, JetBrainsMono_500Medium });
  // Si algo no se pudo leer, no se borra ningún archivo: podría pertenecer a lo que falta.
  useEffect(() => { try { if (!store.saveError()) cleanPhotos(usedFiles(store.getState())); } catch { /* se intenta de nuevo en el próximo inicio */ } }, []);
  // Si una fuente no carga, la app abre igual con la del sistema.
  if (!ready && !failed) return null;
  return <SafeAreaProvider><UiProvider><Screens /></UiProvider></SafeAreaProvider>;
}

function Screens() {
  const { c, state, message, clear, still } = useUi();
  const inset = useSafeAreaInsets();
  const modal = { presentation: 'modal' as const, headerShown: true };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={state.settings.theme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: still ? 'none' : 'default', contentStyle: { backgroundColor: c.bg }, headerStyle: { backgroundColor: c.card }, headerTintColor: c.ink, headerShadowVisible: false, headerBackTitle: 'Volver' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="nuevo" options={{ ...modal, title: 'Nuevo hábito' }} />
        <Stack.Screen name="habito/[id]" options={{ ...modal, title: '' }} />
        <Stack.Screen name="habito/editar" options={{ ...modal, title: 'Editar hábito' }} />
        <Stack.Screen name="meta" options={{ ...modal, title: 'Meta' }} />
        <Stack.Screen name="entrada" />
        <Stack.Screen name="escribir" />
        <Stack.Screen name="tablero" options={{ gestureEnabled: false }} />
        <Stack.Screen name="tablero-nuevo" options={{ ...modal, title: 'Tablero' }} />
        <Stack.Screen name="elemento" options={{ ...modal, title: 'Elemento' }} />
        <Stack.Screen name="rutina" options={{ ...modal, title: 'Rutina' }} />
        <Stack.Screen name="idea" options={{ ...modal, title: 'Editar idea' }} />
        <Stack.Screen name="areas" options={{ ...modal, title: 'Áreas de tu rueda' }} />
        <Stack.Screen name="ajustes" options={{ ...modal, title: 'Ajustes' }} />
      </Stack>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: inset.bottom + 96, alignItems: 'center', gap: 8 }}><TimerBar />
        {message && <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingLeft: 20, paddingRight: 8, borderRadius: 25, backgroundColor: c.ink }}>
          <Text size={15} style={{ color: c.bg, flexShrink: 1, paddingRight: 12 }}>{message.text}</Text>
          {message.undo && <Pressable accessibilityRole="button" onPress={() => { message.undo!(); clear(); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}><Text size={15} bold style={{ color: c.bg, textDecorationLine: 'underline' }}>Deshacer</Text></Pressable>}
        </View>}</View>
    </View>
  );
}
