import { useLocalSearchParams } from 'expo-router';
import { HabitForm } from '../../src/HabitForm';
import { useUi } from '../../src/ui';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const habit = useUi().state.habits.find((h) => h.id === id);
  return habit ? <HabitForm habit={habit} /> : null;
}
