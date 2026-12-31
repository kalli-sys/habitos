import { ScrollView } from 'react-native';
import { Letters } from '../src/Letters';
import { useUi } from '../src/ui';

export default function Screen() {
  const { c } = useUi();
  return <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 60, width: '100%', maxWidth: 620, alignSelf: 'center' }}><Letters /></ScrollView>;
}
