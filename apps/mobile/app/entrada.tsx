import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isHidden } from '@habitos/core';
import { EntryPage } from '../src/EntryPage';
import { PinLock, usePrivate } from '../src/Pin';
import { useUi } from '../src/ui';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>(), { state, c } = useUi(), open = usePrivate(), inset = useSafeAreaInsets();
  // La entrada se toma una sola vez: la página guarda y no debe reiniciarse con cada guardado.
  const [first] = useState(() => state.entries.find((e) => e.id === id)), [asked, setAsked] = useState(() => isHidden(state, first?.notebook) && !open);
  if (!first) return <Redirect href="/diario" />;
  if (asked && open) setAsked(false);
  return asked ? <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: inset.top + 40, paddingBottom: 40 }}><PinLock name="Entrada privada" /></ScrollView> : <EntryPage start={first} />;
}
