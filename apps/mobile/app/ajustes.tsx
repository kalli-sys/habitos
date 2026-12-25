import { useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { emptyState } from '@habitos/core';
import { store } from '../src/storage';
import { Button, Chip, Field, Group, s, Text, useUi } from '../src/ui';

export default function Settings() {
  const { state, c, toast } = useUi();
  const [sure, setSure] = useState(false);
  const { name, theme, motion, writingHabit } = state.settings;
  const writing = state.habits.filter((h) => !h.archived && h.kind !== 'limit' && h.kind !== 'reduction' && h.kind !== 'abstain');
  return (
    <ScrollView style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, gap: 24, paddingBottom: 60 }}>
      <Field label="¿Cómo quieres que te llamemos?" value={name} maxLength={60} onChangeText={(t) => store.setSettings({ name: t })} />
      <Group label="Modo"><Chip label="Oscuro" on={theme === 'dark'} onPress={() => store.setSettings({ theme: 'dark' })} /><Chip label="Claro" on={theme === 'light'} onPress={() => store.setSettings({ theme: 'light' })} /></Group>
      <Group label="Animaciones"><Chip label="Según el dispositivo" on={motion === 'system'} onPress={() => store.setSettings({ motion: 'system' })} /><Chip label="Reducidas" on={motion === 'reduced'} onPress={() => store.setSettings({ motion: 'reduced' })} /></Group>
      {writing.length > 0 && <Group label="Hábito que se marca al escribir en tu diario"><Chip label="Ninguno" on={!writing.some((h) => h.id === writingHabit)} onPress={() => store.setSettings({ writingHabit: undefined })} />{writing.map((h) => <Chip key={h.id} label={h.name} on={h.id === writingHabit} onPress={() => store.setSettings({ writingHabit: h.id })} />)}</Group>}
      <View style={{ gap: 12 }}>
        <Text dim>Tus registros se guardan solo en este dispositivo. La copia no incluye las fotos ni los audios.</Text>
        <Button label="Compartir una copia" onPress={() => { void Share.share({ message: JSON.stringify(state) }).catch(() => toast('No se pudo compartir la copia')); }} />
        {sure ? <><Text>¿Borrar todos los hábitos y registros?</Text><View style={s.wrap}><Button danger label="Sí, borrar" onPress={() => { const before = state; store.replace({ ...emptyState(), settings: state.settings }); setSure(false); toast('Datos borrados', () => store.replace(before)); }} /><Button label="Cancelar" onPress={() => setSure(false)} /></View></>
          : <Button danger label="Borrar datos de este dispositivo" onPress={() => setSure(true)} />}
      </View>
    </ScrollView>
  );
}
