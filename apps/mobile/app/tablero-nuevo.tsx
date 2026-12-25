import { useLocalSearchParams } from 'expo-router';
import { useUi } from '../src/ui';
import { BoardForm } from '../src/Vision';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <BoardForm board={useUi().state.boards.find((b) => b.id === id)} />;
}
