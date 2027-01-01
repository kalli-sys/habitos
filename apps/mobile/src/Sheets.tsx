import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowDown, ArrowUp, Trash2, X } from 'lucide-react-native';
import { addDays, branchesOf, canTime, formatDay, goalUnitFor, homesFor, isDayKey, moveItem, type Goal, type MapNode, type Routine } from '@habitos/core';
import { Pages, ToTop, useToTop } from './Pages';
import { IconButton } from './Routines';
import { randomUUID, store } from './storage';
import { CategoryPick, Label, Button, Chip, Field, Group, Inset, InsetRow, s, Small, success, Text, useUi, typeface } from './ui';

const num = (t: string) => Number(t.replace(',', '.'));

function Form({ children }: { children: ReactNode }) {
  const { c } = useUi();
  const { box, toTop, onScroll } = useToTop(12);
  return <ToTop.Provider value={toTop}><ScrollView ref={box} onScroll={onScroll} scrollEventThrottle={16} style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 60, width: '100%', maxWidth: 640, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>{children}</ScrollView></ToTop.Provider>;
}
function Problem({ text }: { text: string }) {
  const { c } = useUi();
  return text ? <Text accessibilityRole="alert" style={{ color: c.bad }}>{text}</Text> : null;
}
/** Eliminar pide confirmar aquí mismo y después se puede deshacer. */
export function Remove({ ask, label, onRemove }: { ask: string; label: string; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  return sure ? <View style={{ gap: 10 }}><Text>{ask}</Text><Button danger label="Sí, eliminar" onPress={onRemove} /><Button label="Cancelar" onPress={() => setSure(false)} /></View> : <Button danger label={label} onPress={() => setSure(true)} />;
}
const Bin = ({ label, ...p }: { label: string; onPress: () => void; disabled?: boolean }) => { const { c } = useUi(); return <Pressable accessibilityRole="button" accessibilityLabel={label} {...p} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: p.disabled ? 0.35 : 1 }}><Trash2 size={18} color={c.ink2} /></Pressable>; };

export function GoalForm({ goal, seed }: { goal?: Goal; seed?: string }) {
  const { state, today, c, toast } = useUi();
  const router = useRouter();
  const year = Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0);
  const [g, setG] = useState<Goal>(() => goal ?? { id: randomUUID(), name: seed ?? '', area: 'goals', unit: '', target: 10, manual: 0, start: today, due: `${year}-12-31`, steps: [], archived: false, updatedAt: '' });
  const [target, setTarget] = useState(String(g.target)), [manual, setManual] = useState(String(g.manual)), [due, setDue] = useState(g.due ?? ''), [step, setStep] = useState(''), [error, setError] = useState('');
  const set = (p: Partial<Goal>) => setG((x) => ({ ...x, ...p }));
  const habit = state.habits.find((h) => h.id === g.habitId);
  const linkable = state.habits.filter((h) => !h.archived || h.id === g.habitId);
  function save() {
    if (due && !isDayKey(due)) { setError('Escribe la fecha límite como año-mes-día, por ejemplo 2027-12-31.'); return; }
    try { store.saveGoal({ ...g, target: num(target), manual: num(manual) || 0, due: due || undefined }); success(); toast(goal ? 'Meta guardada' : 'Meta creada'); router.back(); } catch (e) { setError((e as Error).message); }
  }
  return (
    <Form>
      <Field label="Nombre" value={g.name} maxLength={120} placeholder="Leer 30 libros" onChangeText={(name) => set({ name })} />
      <Group label="Avanza con un hábito"><Chip label="No, lo anoto yo" on={!habit} onPress={() => set({ habitId: undefined })} /><Pages items={linkable} label="hábitos" start={linkable.findIndex((h) => h === habit)}>{(shown) => <View style={s.wrap}>{shown.map((h) => <Chip key={h.id} label={`${h.name} (${goalUnitFor(h)})`} on={h === habit} onPress={() => set({ habitId: h.id, unit: goalUnitFor(h), area: h.area })} />)}</View>}</Pages></Group>
      <View style={s.wrap}><Field label="Objetivo" value={target} onChangeText={setTarget} keyboardType="decimal-pad" /><Field label="Unidad" value={g.unit} editable={!habit} maxLength={20} placeholder="libros" onChangeText={(unit) => set({ unit })} /><Field label={habit ? 'Avance anterior' : 'Llevas'} value={manual} onChangeText={setManual} keyboardType="decimal-pad" /></View>
      <Group label="Fecha límite">{([['Sin fecha', ''], ['En un mes', addDays(today, 30)], ['En tres meses', addDays(today, 90)], [`Fin de ${year}`, `${year}-12-31`]] as const).map(([l, d]) => <Chip key={l} label={l} on={due === d} onPress={() => setDue(d)} />)}</Group>
      <Field label={isDayKey(due) ? formatDay(due, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Otra fecha (año-mes-día)'} value={due} onChangeText={setDue} placeholder="2027-12-31" maxLength={10} />
      <Group label="Etapas"><View style={{ width: '100%', gap: 6 }}><Pages items={g.steps} label="etapas" follow gap={6}>{(shown) => shown.map((x) => <View key={x.id} style={s.row}><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: x.done }} accessibilityLabel={x.name} onPress={() => set({ steps: g.steps.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)) })} style={[s.row, { flex: 1, minHeight: 44 }]}><View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: x.done ? c.glow : c.ink3, backgroundColor: x.done ? c.glow : 'transparent' }} /><Text dim={x.done} style={{ flex: 1 }}>{x.name}</Text></Pressable><Bin label={`Quitar ${x.name}`} onPress={() => set({ steps: g.steps.filter((y) => y.id !== x.id) })} /></View>)}</Pages>
        <Field label="Nueva etapa" value={step} maxLength={120} onChangeText={setStep} /><Button label="Agregar etapa" disabled={!step.trim()} onPress={() => { set({ steps: [...g.steps, { id: randomUUID(), name: step.trim(), done: false }] }); setStep(''); }} /></View></Group>
      <View style={{ gap: 9 }}><Label>Categoría</Label><CategoryPick area={g.area} category={g.category} onPick={(area, category) => set({ area, category })} /></View>
      <Problem text={error} /><Button label={goal ? 'Guardar cambios' : 'Crear meta'} color={c.glow} onPress={save} />
      {goal && <Remove label="Eliminar meta" ask="¿Eliminar esta meta?" onRemove={() => { const before = store.getState(); store.removeGoal(goal.id); toast('Meta eliminada', () => store.replace(before)); router.back(); }} />}
    </Form>
  );
}

export function NodeForm({ node }: { node: MapNode }) {
  const { state, c, toast } = useUi();
  const router = useRouter();
  const [label, setLabel] = useState(node.label), [goalId, setGoalId] = useState(node.goalId ?? ''), [parent, setParent] = useState(node.parent ?? ''), [error, setError] = useState(''), [sure, setSure] = useState(false);
  const homes = node.parent ? homesFor(state.map, node.id) : [], near = node.parent ? branchesOf(state.map, node.parent) : [], place = near.findIndex((n) => n.id === node.id);
  const kids = state.map.filter((n) => n.parent === node.id).length;
  const [list, setList] = useState<'goal' | 'home' | ''>(''), live = state.map.find((n) => n.id === node.id) ?? node;
  const save = () => { try { store.saveNode({ ...live, label, goalId: goalId || undefined, ...(node.parent && parent !== node.parent && { parent, order: undefined }) }); router.back(); } catch (e) { setError((e as Error).message); } };
  const remove = () => { const before = store.getState(); router.back(); store.removeNode(node.id); toast(`${node.label} quitada del mapa`, () => store.replace(before)); };
  /** Abre las opciones debajo de su renglón. */
  const opens = (id: 'goal' | 'home', name: string, value: string) => <InsetRow label={name} onPress={() => setList(list === id ? '' : id)} value={value} />;
  const options = (items: { id: string; name: string }[], chosen: string, pick: (id: string) => void) => <View style={{ paddingBottom: 6 }}><Pages items={items} label="opciones" gap={0} start={Math.max(0, items.findIndex((x) => x.id === chosen))}>{(shown) => shown.map((x) => <InsetRow key={x.id} label={x.name} on={x.id === chosen} onPress={() => { pick(x.id); setList(''); }} />)}</Pages></View>;
  return (
    <Form>
      <TextInput accessibilityLabel="Nombre" value={label} onChangeText={setLabel} maxLength={60} selectTextOnFocus style={{ ...typeface({ fontSize: 32, fontWeight: '300', letterSpacing: -0.9 }), color: c.ink, minHeight: 58, borderBottomWidth: 1, borderColor: c.line }} />
      <Inset well>
        {opens('goal', 'Meta', state.goals.find((g) => g.id === goalId)?.name ?? 'Ninguna')}
        {list === 'goal' && options([{ id: '', name: 'Ninguna' }, ...state.goals], goalId, setGoalId)}
        {homes.length > 0 && opens('home', 'Sale de', homes.find((n) => n.id === parent)?.label ?? '')}
        {list === 'home' && options(homes.map((n) => ({ id: n.id, name: n.label })), parent, setParent)}
        {near.length > 1 && <InsetRow label="Lugar"><View style={{ flexDirection: 'row', alignItems: 'center', marginRight: -10 }}><Small>{place + 1} de {near.length}</Small><IconButton icon={ArrowUp} label="Subir" disabled={place === 0} onPress={() => store.shiftNode(node.id, -1)} /><IconButton icon={ArrowDown} label="Bajar" disabled={place === near.length - 1} onPress={() => store.shiftNode(node.id, 1)} /></View></InsetRow>}
        {!goalId && <InsetRow label="Crear una meta con esta idea" onPress={() => router.replace({ pathname: '/meta', params: { seed: label } })} />}
      </Inset>
      <Problem text={error} />
      {sure ? <View style={{ gap: 10 }}><Text>{!node.parent ? '¿Eliminar todo el mapa?' : kids ? 'También se quitarán todas sus ramas.' : '¿Quitar esta idea?'}</Text><View style={s.row}><Button danger label="Sí, quitar" onPress={remove} style={{ flex: 1 }} /><Button label="Cancelar" onPress={() => setSure(false)} style={{ flex: 1 }} /></View></View>
        : <View style={s.row}><Pressable accessibilityRole="button" accessibilityLabel={node.parent ? 'Quitar del mapa' : 'Eliminar el mapa'} onPress={() => setSure(true)} style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: c.key, boxShadow: c.lift }}><Trash2 size={19} strokeWidth={1.7} color={c.bad} /></Pressable><Button label="Guardar" color={c.glow} onPress={save} style={{ flex: 1, minHeight: 54, borderRadius: 27 }} /></View>}
    </Form>
  );
}

export function AreasForm() {
  const { state, c, toast } = useUi();
  const router = useRouter();
  const [list, setList] = useState(state.areas), [error, setError] = useState('');
  return (
    <Form>
      {list.map((a, i) => <View key={a.id} style={[s.row, { alignItems: 'flex-end' }]}><Field label={`Área ${i + 1}`} value={a.name} maxLength={24} onChangeText={(name) => setList(list.map((x) => (x.id === a.id ? { ...x, name } : x)))} /><Bin label={`Quitar ${a.name}`} disabled={list.length <= 3} onPress={() => setList(list.filter((x) => x.id !== a.id))} /></View>)}
      {list.length < 12 && <Button label="Agregar área" onPress={() => setList([...list, { id: randomUUID(), name: '' }])} />}
      <Problem text={error} /><Button label="Guardar áreas" color={c.glow} onPress={() => { try { store.setAreas(list); toast('Áreas guardadas'); router.back(); } catch (e) { setError((e as Error).message); } }} />
    </Form>
  );
}

export function RoutineForm({ routine }: { routine?: Routine }) {
  const { state, c, toast } = useUi();
  const router = useRouter();
  const [name, setName] = useState(routine?.name ?? ''), [at, setAt] = useState(routine?.at ?? ''), [error, setError] = useState('');
  const [items, setItems] = useState(() => (routine?.items ?? []).map((i) => ({ habitId: i.habitId, minutes: i.minutes ? String(i.minutes) : '' })));
  const free = state.habits.filter((h) => !h.archived && !items.some((i) => i.habitId === h.id));
  function save() {
    // Acepta «7:30» además de «07:30».
    const hour = at.trim() && at.trim().padStart(5, '0');
    try {
      store.saveRoutine({ id: routine?.id ?? randomUUID(), name, at: hour || undefined, items: items.map((i) => ({ habitId: i.habitId, ...(i.minutes && { minutes: Number(i.minutes) }) })), updatedAt: '' });
      success(); toast(routine ? 'Rutina guardada' : 'Rutina creada'); router.back();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Form>
      <Field label="Nombre" value={name} maxLength={60} placeholder="Rutina de mañana" onChangeText={setName} />
      <Field label="Horario de 24 horas (opcional)" value={at} maxLength={5} placeholder="07:30" keyboardType="numbers-and-punctuation" onChangeText={setAt} />
      {items.length > 0 && <Group label="Orden y temporizador en minutos"><View style={{ width: '100%', gap: 10 }}><Pages items={items} label="la rutina" follow gap={10}>{(shown, from) => shown.map((i, k) => { const n = from + k, h = state.habits.find((x) => x.id === i.habitId); return h && <View key={i.habitId} style={{ borderBottomWidth: 1, borderBottomColor: c.line, paddingBottom: 8 }}><Text bold>{n + 1}. {h.name}</Text>
        <View style={[s.row, { gap: 2 }]}><View style={{ flex: 1 }}>{canTime(h) && <TextInput accessibilityLabel={`Minutos para ${h.name}`} placeholder="Sin tiempo" placeholderTextColor={c.ink3} keyboardType="number-pad" value={i.minutes} onChangeText={(t) => setItems(items.map((x) => (x === i ? { ...x, minutes: t.replace(/\D/g, '').slice(0, 3) } : x)))} style={{ maxWidth: 120, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, color: c.ink, paddingHorizontal: 12, fontSize: 16, fontFamily: typeface().fontFamily }} />}</View>
          <IconButton icon={ArrowUp} label={`Subir ${h.name}`} disabled={!n} onPress={() => setItems(moveItem(items, n, n - 1))} /><IconButton icon={ArrowDown} label={`Bajar ${h.name}`} disabled={n === items.length - 1} onPress={() => setItems(moveItem(items, n, n + 1))} /><IconButton icon={X} label={`Quitar ${h.name}`} onPress={() => setItems(items.filter((x) => x !== i))} /></View></View>; })}</Pages></View></Group>}
      {free.length > 0 && <Group label="Agregar hábitos"><Pages items={free} label="hábitos por agregar">{(shown) => <View style={s.wrap}>{shown.map((h) => <Chip key={h.id} label={h.name} on={false} onPress={() => setItems([...items, { habitId: h.id, minutes: '' }])} />)}</View>}</Pages></Group>}
      <Problem text={error} /><Button label={routine ? 'Guardar cambios' : 'Crear rutina'} color={c.glow} onPress={save} />
      {routine && <Remove label="Eliminar rutina" ask="¿Eliminar la rutina? Tus hábitos y registros se conservan." onRemove={() => { const before = store.getState(); store.removeRoutine(routine.id); toast('Rutina eliminada', () => store.replace(before)); router.back(); }} />}
    </Form>
  );
}
