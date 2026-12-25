import { useState } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { Reader } from '../src/Journal';
import { useUi } from '../src/ui';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useUi().state.entries.find((e) => e.id === id);
  const [found] = useState(Boolean(entry));
  // Al eliminarla, la pantalla ya se está cerrando: no hace falta otra navegación.
  return entry ? <Reader entry={entry} /> : found ? null : <Redirect href="/diario" />;
}
