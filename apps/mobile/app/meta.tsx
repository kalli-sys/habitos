import { useLocalSearchParams } from 'expo-router';
import { GoalForm } from '../src/Sheets';
import { useUi } from '../src/ui';

export default function Screen() {
  const { id, seed } = useLocalSearchParams<{ id?: string; seed?: string }>();
  return <GoalForm goal={useUi().state.goals.find((g) => g.id === id)} seed={seed} />;
}
