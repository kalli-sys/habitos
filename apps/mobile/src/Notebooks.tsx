import { useState, type ReactNode } from 'react';
import { Image, Pressable, Switch, Text as RNText, View } from 'react-native';
import { ImagePlus, KeyRound, Trash2, X } from 'lucide-react-native';
import { BOOK_COLORS, PAGE_ICONS, PAPERS, paperNames, TEMPLATES, type Notebook } from '@habitos/core';
import { Sheet, SheetRow, useCloseSheet } from './Sheet';
import { importPhotos, photoUri } from './photos';
import { PinCreate } from './Pin';
import { randomUUID, store } from './storage';
import { Chip, Field, Group, Inset, InsetRow, Pad, Small, Text, typeface, useUi } from './ui';

/** La portada del cuaderno: su foto o su color. */
export function BookCover({ n, children, height = 128 }: { n: Notebook; children?: ReactNode; height?: number }) {
  const uri = photoUri(n.cover), color = n.color ?? BOOK_COLORS[0]!.hex;
  return (
    <View style={{ minHeight: height, borderRadius: 22, borderTopLeftRadius: 14, borderBottomLeftRadius: 14, overflow: 'hidden', backgroundColor: color, flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingVertical: 14, paddingLeft: 26, paddingRight: 14 }}>
      {uri && <><Image source={{ uri }} resizeMode="cover" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 12 }} /><View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 12, backgroundColor: 'rgba(8,12,10,0.46)' }} /></>}
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 12, backgroundColor: color }}><View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.26)', borderRightWidth: 1, borderColor: 'rgba(0,0,0,0.25)' }} /></View>
      <View style={{ flex: 1, gap: 4 }}><RNText style={{ fontSize: 21 }}>{n.icon}</RNText><RNText style={typeface({ color: '#FBF8F0', fontSize: 23, fontWeight: '500', letterSpacing: -0.4 })}>{n.name || 'Nuevo cuaderno'}</RNText></View>{children}
    </View>
  );
}
/** Crear o cambiar un cuaderno. */
export function NotebookSheet({ notebook, onSaved, onClose }: { notebook: Notebook | null; onSaved?: (id: string) => void; onClose: () => void }) {
  const [pin, setPin] = useState(false);
  return <Sheet title={pin ? 'PIN' : notebook ? 'Cambiar cuaderno' : 'Nuevo cuaderno'} onClose={onClose}><Form notebook={notebook} onSaved={onSaved} onPin={setPin} /></Sheet>;
}
function Form({ notebook, onSaved, onPin }: { onPin: (on: boolean) => void; notebook: Notebook | null; onSaved?: (id: string) => void }) {
  const { c, toast, area, state } = useUi(), close = useCloseSheet();
  const [n, setN] = useState<Notebook>(() => notebook ?? { id: randomUUID(), name: '', icon: '📝', color: BOOK_COLORS[state.notebooks.length % BOOK_COLORS.length]!.hex, updatedAt: '' }), [error, setError] = useState(''), [icons, setIcons] = useState(false), [pin, setPin] = useState<'' | 'save' | 'change'>(''), ask = (p: typeof pin) => { setPin(p); onPin(p !== ''); };
  const set = (p: Partial<Notebook>) => { setN({ ...n, ...p }); setError(''); };
  function save() { try { store.saveNotebook(n); onSaved?.(n.id); close(); } catch (x) { setError((x as Error).message); ask(''); } }
  async function photo() { try { const [p] = await importPhotos(1); if (p) setN((o) => ({ ...o, cover: p.id })); } catch { setError('No se pudo agregar la foto.'); } }
  function drop() {
    const had = new Set(store.getState().entries.filter((e) => e.notebook === n.id).map((e) => e.id)); store.removeNotebook(n.id);
    toast(notebook?.hidden ? 'Cuaderno eliminado. Sus entradas ya no son privadas.' : 'Cuaderno eliminado. Sus entradas siguen en tu diario.', () => { store.saveNotebook(notebook!); store.getState().entries.filter((e) => had.has(e.id)).forEach((e) => store.saveEntry({ ...e, notebook: n.id })); });
  }
  if (pin) return <PinCreate onDone={() => { if (pin === 'save') save(); else { ask(''); toast('PIN cambiado'); } }} />;
  return (
    <>
      <BookCover n={n} height={104} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}><Pressable accessibilityRole="button" accessibilityLabel="Cambiar icono" accessibilityState={{ expanded: icons }} onPress={() => setIcons(!icons)} style={{ width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: `${c.ink}12` }}><RNText style={{ fontSize: 25 }}>{n.icon}</RNText></Pressable><Field label="Nombre" value={n.name} maxLength={40} placeholder="Viajes" onChangeText={(name) => set({ name })} /></View>
      {icons && <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{PAGE_ICONS.map((x) => <Pressable key={x} accessibilityRole="button" accessibilityLabel={x} accessibilityState={{ selected: x === n.icon }} onPress={() => { set({ icon: x }); setIcons(false); }} style={{ width: `${100 / 7}%`, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: x === n.icon ? `${c.ink}1C` : 'transparent' }}><RNText style={{ fontSize: 27 }}>{x}</RNText></Pressable>)}</View>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>{BOOK_COLORS.map((k) => { const on = (n.color ?? BOOK_COLORS[0]!.hex) === k.hex; return <Pressable key={k.hex} accessibilityRole="button" accessibilityLabel={k.name} accessibilityState={{ selected: on }} onPress={() => set({ color: k.hex })} style={{ width: 42, height: 44, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 37, height: 37, borderRadius: 19, borderWidth: on ? 1.5 : 0, borderColor: c.ink, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: k.hex }} /></View></Pressable>; })}</View>
      <Inset>{n.cover ? <InsetRow icon={X} label="Quitar foto de portada" onPress={() => set({ cover: undefined })} /> : <InsetRow icon={ImagePlus} label="Foto de portada" onPress={() => void photo()} />}</Inset>
      <Group label="Sus entradas empiezan con"><Chip label="En blanco" on={!n.template} onPress={() => set({ template: undefined })} />{TEMPLATES.map((t) => <Chip key={t.name} label={t.name} on={n.template === t.name} onPress={() => set({ template: t.name })} />)}</Group>
      <Group label="Papel para escribir a mano">{PAPERS.map((p) => <Chip key={p} label={paperNames[p]} on={!state.papers.some((x) => x.id === n.own) && (n.paper ?? 'dots') === p} onPress={() => set({ paper: p, own: undefined })} />)}{state.papers.map((p) => <Chip key={p.id} label={p.name} on={n.own === p.id} onPress={() => set({ own: p.id })} />)}</Group>
      <Inset><View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 }}><View style={{ flex: 1, gap: 2 }}><Text>Privado</Text><Small>Pide un PIN, y sus entradas solo se ven aquí dentro. No pasan a Obsidian.</Small></View><Switch accessibilityLabel="Privado" value={Boolean(n.hidden)} onValueChange={(v) => set({ hidden: v || undefined })} trackColor={{ true: c.glow, false: c.track }} thumbColor="#fff" ios_backgroundColor={c.track} /></View>{n.hidden && state.settings.lock && <InsetRow icon={KeyRound} label="Cambiar PIN" onPress={() => ask('change')} />}</Inset>
      {error !== '' && <Text accessibilityRole="alert" style={{ color: area('health') }}>{error}</Text>}
      <Pad lit label="Guardar" onPress={() => { if (n.hidden && !state.settings.lock && n.name.trim()) ask('save'); else save(); }} />
      {notebook && <Inset><SheetRow bad icon={Trash2} label="Eliminar cuaderno" run={drop} /></Inset>}
    </>
  );
}
