import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { isDayKey, newEntry, notebookStart } from '@habitos/core';
import { EntryPage } from '../src/EntryPage';
import { randomUUID } from '../src/storage';
import { useUi } from '../src/ui';

export default function Screen() {
  const { ask, day, ink, book } = useLocalSearchParams<{ ask?: string; day?: string; ink?: string; book?: string }>(), { today, state } = useUi();
  const own = state.notebooks.find((n) => n.id === book);
  const [first] = useState(() => newEntry(randomUUID(), day && isDayKey(day) && day <= today ? day : today, ask ? { text: `> ${ask}\n`, notebook: own?.id } : notebookStart(own)));
  return <EntryPage start={first} isNew ink={ink === '1'} />;
}
