import { Redirect, useLocalSearchParams } from 'expo-router';
import { useUi } from '../src/ui';
import { Editor } from '../src/Vision';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const board = useUi().state.boards.find((b) => b.id === id);
  return board ? <Editor key={board.id} board={board} /> : <Redirect href="/metas" />;
}
