import { useLocalSearchParams } from 'expo-router';
import { NodeForm } from '../src/Sheets';
import { useUi } from '../src/ui';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const node = useUi().state.map.find((n) => n.id === id);
  return node ? <NodeForm node={node} /> : null;
}
