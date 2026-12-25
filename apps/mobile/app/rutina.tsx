import { useLocalSearchParams } from 'expo-router';
import { RoutineForm } from '../src/Sheets';
import { useUi } from '../src/ui';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <RoutineForm routine={useUi().state.routines.find((r) => r.id === id)} />;
}
