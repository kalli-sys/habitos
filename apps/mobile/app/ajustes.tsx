import { useState } from 'react';
import { useRouter } from 'expo-router';
import { ScrollView, Share, TextInput } from 'react-native';
import { paletteNames, paletteOf, type PaletteName, emptyState } from '@habitos/core';
import { Account } from '../src/Account';
import { useCloud } from '../src/cloud';
import { useFriends } from '../src/Friends';
import { Obsidian } from '../src/obsidian';
import { PlaceSwitch } from '../src/Places';
import { store } from '../src/storage';
import { Inset, InsetRow, Segment, typeface, useUi } from '../src/ui';

export default function Settings() {
  const { state, c, toast } = useUi();
  const router = useRouter(), { friends, asks } = useFriends();
  const online = useCloud().on;
  const [sure, setSure] = useState(false);
  const { name, theme, motion, writingHabit } = state.settings;
  const writing = state.habits.filter((h) => !h.archived && h.kind !== 'limit' && h.kind !== 'reduction' && h.kind !== 'abstain');
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, gap: 26, paddingBottom: 60, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      <Inset><InsetRow label="Tu nombre"><TextInput accessibilityLabel="Tu nombre" value={name} maxLength={60} placeholder="Escríbelo aquí" placeholderTextColor={c.ink3} onChangeText={(t) => store.setSettings({ name: t })} style={{ width: '100%', minHeight: 40, padding: 0, textAlign: 'right', color: c.ink2, ...typeface({ fontSize: 16.5 }) }} /></InsetRow></Inset>
      <Inset title="Amigos" note="Agrégalos con su ID, elige qué pueden ver de ti y compite con ellos."><InsetRow label="Tus amigos y tu ID" value={asks.length ? (asks.length === 1 ? '1 solicitud' : `${asks.length} solicitudes`) : friends.length ? String(friends.length) : 'Agregar'} onPress={() => router.push('/amigos')} /></Inset>
      <Inset title="Apariencia"><InsetRow wrap label="Colores"><Segment label="Colores" value={paletteOf(state.settings)} options={(Object.keys(paletteNames) as PaletteName[]).map((p) => [p, paletteNames[p]])} onPick={(v) => store.setSettings({ palette: v })} /></InsetRow><InsetRow wrap label="Modo"><Segment label="Modo" value={theme} options={[['dark', 'Oscuro'], ['light', 'Claro']]} onPick={(v) => store.setSettings({ theme: v })} /></InsetRow><InsetRow wrap label="Animaciones"><Segment label="Animaciones" value={motion} options={[['system', 'Normales'], ['reduced', 'Reducidas']]} onPick={(v) => store.setSettings({ motion: v })} /></InsetRow></Inset>
      {writing.length > 0 && <Inset title="Al escribir en tu diario se marca" note="Ese hábito se completa solo cada día que escribas una entrada."><InsetRow label="Ninguno" on={!writing.some((h) => h.id === writingHabit)} onPress={() => store.setSettings({ writingHabit: undefined })} />{writing.map((h) => <InsetRow key={h.id} label={h.name} on={h.id === writingHabit} onPress={() => store.setSettings({ writingHabit: h.id })} />)}</Inset>}
      <PlaceSwitch note />
      <Obsidian />
      <Account />
      <Inset title="Tus datos" note={`${online ? 'Tus registros se guardan en este dispositivo y en tu cuenta.' : 'Tus registros se guardan solo en este dispositivo.'} La copia no incluye las fotos, los audios ni los archivos.`}>
        <InsetRow label="Compartir una copia" onPress={() => { void Share.share({ message: JSON.stringify(state) }).catch(() => toast('No se pudo compartir la copia')); }} />
        {!online && sure && <InsetRow bad label="Sí, borrar todos los hábitos y registros" onPress={() => { const before = state; store.replace({ ...emptyState(), settings: state.settings }); setSure(false); toast('Datos borrados', () => store.replace(before)); }} />}
        {online ? null : sure ? <InsetRow label="Cancelar" onPress={() => setSure(false)} /> : <InsetRow bad label="Borrar datos de este dispositivo" onPress={() => setSure(true)} />}
      </Inset>
    </ScrollView>
  );
}
