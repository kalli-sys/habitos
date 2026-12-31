import { ScrollView } from 'react-native';
import { RecapParts } from '../src/Memories';
import { useUi } from '../src/ui';

export default function Screen() {
  const { c } = useUi();
  return <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}><RecapParts /></ScrollView>;
}
