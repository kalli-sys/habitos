import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { LetterForm } from '../src/Letters';
import { useUi } from '../src/ui';

export default function Screen() {
  const { c } = useUi(), { opens, to } = useLocalSearchParams<{ opens?: string; to?: string }>();
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={80} style={{ flex: 1, backgroundColor: c.card }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 60, width: '100%', maxWidth: 620, alignSelf: 'center' }}><LetterForm opens={opens} to={to} /></ScrollView></KeyboardAvoidingView>;
}
