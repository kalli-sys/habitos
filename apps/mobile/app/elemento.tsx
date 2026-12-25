import { useLocalSearchParams } from 'expo-router';
import { useUi } from '../src/ui';
import { ItemForm } from '../src/Vision';

export default function Screen() {
  const p = useLocalSearchParams<{ board: string; id?: string; kind?: 'quote' | 'note' }>();
  const board = useUi().state.boards.find((b) => b.id === p.board);
  return board ? <ItemForm board={board} item={board.items.find((i) => i.id === p.id)} kind={p.kind === 'note' ? 'note' : 'quote'} /> : null;
}
