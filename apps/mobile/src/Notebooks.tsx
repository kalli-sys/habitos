import { useState } from 'react';
import { Pressable, Text as RNText, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { PAGE_ICONS, PAPERS, paperNames, TEMPLATES, type Notebook } from '@habitos/core';
import { Sheet, SheetRow, useCloseSheet } from './Sheet';
import { randomUUID, store } from './storage';
import { Chip, Field, Group, Inset, Pad, Text, useUi } from './ui';

/** Crear o cambiar un cuaderno. */
export function NotebookSheet({ notebook, onSaved, onClose }: { notebook: Notebook | null; onSaved?: (id: string) => void; onClose: () => void }) {
  return <Sheet title={notebook ? 'Cambiar cuaderno' : 'Nuevo cuaderno'} onClose={onClose}><Form notebook={notebook} onSaved={onSaved} /></Sheet>;
}
function Form({ notebook, onSaved }: { notebook: Notebook | null; onSaved?: (id: string) => void }) {
  const { c, toast, area } = useUi(), close = useCloseSheet();
  const [n, setN] = useState<Notebook>(() => notebook ?? { id: randomUUID(), name: '', icon: '📝', updatedAt: '' }), [error, setError] = useState(''), [icons, setIcons] = useState(false);
  const set = (p: Partial<Notebook>) => { setN({ ...n, ...p }); setError(''); };
  function save() { try { store.saveNotebook(n); onSaved?.(n.id); close(); } catch (x) { setError((x as Error).message); } }
  function drop() {
    const had = new Set(store.getState().entries.filter((e) => e.notebook === n.id).map((e) => e.id)); store.removeNotebook(n.id);
    toast('Cuaderno eliminado. Sus entradas siguen en tu diario.', () => { store.saveNotebook(notebook!); store.getState().entries.filter((e) => had.has(e.id)).forEach((e) => store.saveEntry({ ...e, notebook: n.id })); });
  }
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}><Pressable accessibilityRole="button" accessibilityLabel="Cambiar icono" accessibilityState={{ expanded: icons }} onPress={() => setIcons(!icons)} style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: `${c.ink}12` }}><RNText style={{ fontSize: 25 }}>{n.icon}</RNText></Pressable><Field label="Nombre" value={n.name} maxLength={40} placeholder="Viajes" onChangeText={(name) => set({ name })} /></View>
      {icons && <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{PAGE_ICONS.map((x) => <Pressable key={x} accessibilityRole="button" accessibilityLabel={x} accessibilityState={{ selected: x === n.icon }} onPress={() => { set({ icon: x }); setIcons(false); }} style={{ width: `${100 / 7}%`, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: x === n.icon ? `${c.ink}1C` : 'transparent' }}><RNText style={{ fontSize: 27 }}>{x}</RNText></Pressable>)}</View>}
      <Group label="Sus entradas empiezan con"><Chip label="En blanco" on={!n.template} onPress={() => set({ template: undefined })} />{TEMPLATES.map((t) => <Chip key={t.name} label={t.name} on={n.template === t.name} onPress={() => set({ template: t.name })} />)}</Group>
      <Group label="Papel para escribir a mano">{PAPERS.map((p) => <Chip key={p} label={paperNames[p]} on={(n.paper ?? 'dots') === p} onPress={() => set({ paper: p })} />)}</Group>
      {error !== '' && <Text accessibilityRole="alert" style={{ color: area('health') }}>{error}</Text>}
      <Pad lit label="Guardar" onPress={save} />
      {notebook && <Inset><SheetRow bad icon={Trash2} label="Eliminar cuaderno" run={drop} /></Inset>}
    </>
  );
}
