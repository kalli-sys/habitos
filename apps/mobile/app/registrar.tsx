import { useState } from 'react';
import { ScrollView, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookHeart, Droplet, Repeat2, Signature, Target, type LucideIcon } from 'lucide-react-native';
import { formatNumber, inGlasses, widgetHabit } from '@habitos/core';
import { MoodPicker, useLogging } from '../src/panels';
import { QuickForm } from '../src/Quick';
import { Text, Title, useUi } from '../src/ui';

/** Todo lo que se puede registrar o crear, en un solo lugar y desde cualquier pestaña. */
export default function Screen() {
  const { state, c } = useUi();
  const router = useRouter(), inset = useSafeAreaInsets(), log = useLogging();
  const water = widgetHabit('water', state.habits);
  const [busy, setBusy] = useState(false);
  const act = (I: LucideIcon, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', gap: 10, padding: 16, borderRadius: 18, backgroundColor: c.key, boxShadow: c.lift, opacity: pressed ? 0.7 : 1 })}><I size={22} strokeWidth={1.5} color={c.glow} /><Text bold>{label}</Text></Pressable>
  );
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, paddingBottom: inset.bottom + (busy ? 170 : 32), gap: 24, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
      <QuickForm onSaved={() => router.back()} onReply={setBusy} />
      {!busy && <>
      <View style={{ gap: 12 }}><Title size={18}>¿Cómo te sientes?</Title><MoodPicker /></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {water && act(Droplet, inGlasses(water) ? 'Un vaso de agua' : `${formatNumber(water.step)} ${water.unit} de agua`, () => { log(water); router.back(); })}
        {act(BookHeart, 'Entrada del diario', () => router.replace('/escribir'))}{act(Signature, 'Escribir a mano', () => router.replace({ pathname: '/escribir', params: { ink: '1' } }))}{act(Repeat2, 'Nuevo hábito', () => router.replace('/nuevo'))}{act(Target, 'Nueva meta', () => router.replace('/meta'))}
      </View></>}
    </ScrollView>
  );
}
