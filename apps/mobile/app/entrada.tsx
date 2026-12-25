import { useState } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { EntryPage } from '../src/EntryPage';
import { useUi } from '../src/ui';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>(), { state } = useUi();
  // La entrada se toma una sola vez: la página guarda y no debe reiniciarse con cada guardado.
  const [first] = useState(() => state.entries.find((e) => e.id === id));
  return first ? <EntryPage start={first} /> : <Redirect href="/diario" />;
}
