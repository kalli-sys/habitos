import { Stack } from 'expo-router';
import { GeistMono_400Regular } from '@expo-google-fonts/geist-mono/400Regular';
import { NotoEmoji_400Regular } from '@expo-google-fonts/noto-emoji/400Regular';
import { Outfit_200ExtraLight } from '@expo-google-fonts/outfit/200ExtraLight';
import { Outfit_300Light } from '@expo-google-fonts/outfit/300Light';
import { Outfit_400Regular } from '@expo-google-fonts/outfit/400Regular';
import { Outfit_500Medium } from '@expo-google-fonts/outfit/500Medium';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Newsreader_400Regular } from '@expo-google-fonts/newsreader/400Regular';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { Pressable, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { usedFiles } from '@habitos/core';
import { useEffect } from 'react';
import { cleanPhotos } from '../src/photos';
import { useCloudSync } from '../src/cloud';
import { useVaultSync } from '../src/obsidian';
import { store } from '../src/storage';
import { TimerBar } from '../src/Routines';
import { Text, typeface, UiProvider, useUi } from '../src/ui';

export default function Layout() {
  const [ready, failed] = useFonts({ Outfit_200ExtraLight, Outfit_300Light, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, GeistMono_400Regular, Newsreader_400Regular, NotoEmoji_400Regular });
  // Si algo no se pudo leer, no se borra ningún archivo: podría pertenecer a lo que falta.
  useEffect(() => { try { if (!store.saveError()) cleanPhotos(usedFiles(store.getState())); } catch { /* se intenta de nuevo en el próximo inicio */ } }, []);
  useVaultSync(); useCloudSync();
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
      <Stack screenOptions={{ headerShown: false, animation: still ? 'none' : 'default', contentStyle: { backgroundColor: c.bg }, headerStyle: { backgroundColor: c.card }, headerTintColor: c.ink, headerShadowVisible: false, headerBackTitle: 'Volver', headerTitleStyle: { ...(typeface({ fontWeight: '600' }) as { fontFamily?: string; fontWeight?: '600' }) } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="registrar" options={{ ...modal, title: '¿Qué quieres registrar?' }} />
        <Stack.Screen name="vista" options={{ ...modal, title: 'Agregar cuadros' }} />
        <Stack.Screen name="nuevo" options={{ ...modal, title: 'Nuevo hábito' }} />
        <Stack.Screen name="habito/[id]" options={{ ...modal, title: '' }} />
        <Stack.Screen name="habito/editar" options={{ ...modal, title: 'Editar hábito' }} />
        <Stack.Screen name="meta" options={{ ...modal, title: 'Meta' }} />
        <Stack.Screen name="entrada" />
        <Stack.Screen name="escribir" />
        <Stack.Screen name="tablero" options={{ gestureEnabled: false }} />
        <Stack.Screen name="tablero-nuevo" options={{ ...modal, title: 'Tablero' }} />
        <Stack.Screen name="elemento" options={{ ...modal, title: 'Elemento' }} />
        <Stack.Screen name="resumen" options={{ ...modal, title: 'Qué incluir en tu resumen' }} />
        <Stack.Screen name="carta" options={{ ...modal, title: 'Escribir una carta' }} />
        <Stack.Screen name="amigos" options={{ ...modal, title: 'Amigos' }} />
        <Stack.Screen name="rutina" options={{ ...modal, title: 'Rutina' }} />
        <Stack.Screen name="idea" options={{ ...modal, title: 'Idea' }} />
        <Stack.Screen name="areas" options={{ ...modal, title: 'Áreas de tu rueda' }} />
        <Stack.Screen name="cuenta" options={{ ...modal, title: 'Cuenta' }} />
        <Stack.Screen name="ajustes" options={{ ...modal, title: 'Ajustes' }} />
      </Stack>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: inset.bottom + 96, alignItems: 'center', gap: 8 }}><TimerBar />
        {message && <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingLeft: 20, paddingRight: 8, borderRadius: 18, backgroundColor: c.rail2, boxShadow: c.lift }}>
          <Text size={15} style={{ color: '#FFFFFF', flexShrink: 1, paddingRight: 12 }}>{message.text}</Text>
          {message.undo && <Pressable accessibilityRole="button" onPress={() => { message.undo!(); clear(); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}><Text size={15} bold style={{ color: '#FFFFFF', textDecorationLine: 'underline' }}>Deshacer</Text></Pressable>}
        </View>}</View>
    </View>
  );
}
