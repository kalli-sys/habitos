import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { isDayKey, newEntry } from '@habitos/core';
import { EntryEditor } from '../src/Journal';
import { randomUUID } from '../src/storage';
import { useUi } from '../src/ui';

export default function Screen() {
  const { id, ask, day, field, at } = useLocalSearchParams<{ id?: string; field?: string; at?: string; ask?: string; day?: string }>();
  const { state, today } = useUi();
  // La entrada se toma una sola vez: el editor guarda y no debe reiniciarse con cada guardado.
  const [first] = useState(() => state.entries.find((e) => e.id === id) ?? newEntry(randomUUID(), day && isDayKey(day) && day <= today ? day : today, ask ? { text: `> ${ask}\n` } : {}));
  return <EntryEditor start={first} isNew={!id} touch={field ? { field, at: Number(at) || 0 } : undefined} />;
}
