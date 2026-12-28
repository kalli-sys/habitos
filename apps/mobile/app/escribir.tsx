import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { isDayKey, newEntry } from '@habitos/core';
import { EntryPage } from '../src/EntryPage';
import { randomUUID } from '../src/storage';
import { useUi } from '../src/ui';

export default function Screen() {
  const { ask, day, ink } = useLocalSearchParams<{ ask?: string; day?: string; ink?: string }>(), { today } = useUi();
  const [first] = useState(() => newEntry(randomUUID(), day && isDayKey(day) && day <= today ? day : today, ask ? { text: `> ${ask}\n` } : {}));
  return <EntryPage start={first} isNew ink={ink === '1'} />;
}
