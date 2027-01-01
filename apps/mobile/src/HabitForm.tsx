import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { addDays, isBinary, isEmoji, kindInfo, nextText, ownKinds, pickEmoji, stepFor, unitChoices, ruleText, scheduleOn, startPicks, startText, targetOn, withSchedule, withStart, type AreaId, type Habit, type HabitKind, type Rule } from '@habitos/core';
import { DateField } from './DateField';
import { randomUUID, store } from './storage';
import { Button, CategoryPick, Chip, Field, Group, icons, s, success, Text, useUi } from './ui';

const num = (t: string) => Number(t.replace(',', '.'));
const DAYS = [['L', 'Lunes'], ['M', 'Martes'], ['M', 'Miércoles'], ['J', 'Jueves'], ['V', 'Viernes'], ['S', 'Sábado'], ['D', 'Domingo']] as const;

export function HabitForm({ habit }: { habit?: Habit }) {
  const { c, state, today, toast } = useUi();
  const router = useRouter();
  const cur = habit && scheduleOn(habit, today);
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? 'check');
  const [name, setName] = useState(habit?.name ?? '');
  const [area, setArea] = useState<AreaId>(habit?.area ?? 'habits');
  const [category, setCategory] = useState(habit?.category), [kindName, setKindName] = useState(habit?.kindName), [naming, setNaming] = useState(false), [odd, setOdd] = useState(false);
  const [icon, setIcon] = useState(habit?.icon ?? 'check');
  const [unit, setUnit] = useState(habit?.unit ?? '');
  const [target, setTarget] = useState(habit && !isBinary(habit.kind) ? String(targetOn(habit, today)) : '');
  const [step, setStep] = useState(String(habit?.step ?? 1));
  const [auto, setAuto] = useState(!habit || isBinary(habit.kind));
  const [why, setWhy] = useState(habit?.motivation ?? '');
  const [freq, setFreq] = useState<Rule['type']>(cur?.rule.type ?? 'daily');
  const [days, setDays] = useState(cur?.rule.type === 'weekdays' ? cur.rule.days : [0, 1, 2, 3, 4]);
  const [times, setTimes] = useState(cur && 'times' in cur.rule ? cur.rule.times : 4);
  const [gap, setGap] = useState(cur?.rule.type === 'every' ? cur.rule.n : 3), [gapUnit, setGapUnit] = useState<'day' | 'week' | 'month'>(cur?.rule.type === 'every' ? cur.rule.unit : 'day');
  const [delta, setDelta] = useState(String(Math.abs(cur?.ramp?.delta ?? 5)));
  const [until, setUntil] = useState(String(cur?.ramp?.until ?? 60));
  const [start, setStart] = useState(habit?.start ?? today);
  const [error, setError] = useState('');
  const binary = isBinary(kind), ramped = kind === 'progressive' || kind === 'reduction', max = freq === 'perWeek' ? 7 : 31;

  /** Con una cantidad, un hábito de marcar pasa a medirse. Una meta que ya cuenta sus días lo impide. */
  const linked = habit && state.goals.find((g) => g.habitId === habit.id), canMeasure = binary && kind !== 'abstain', measured = canMeasure && !linked && target.trim() !== '', amounts = !binary || (canMeasure && !linked);
  function measure(t: string, u: string) { setTarget(t); setUnit(u); if (auto) setStep(String(stepFor(num(t), u.trim()))); }
  function pick(k: HabitKind) {
    const i = kindInfo[k];
    setKind(k); setUnit(i.unit); setTarget(isBinary(k) ? '' : String(i.target)); setStep(String(i.step)); setAuto(true);
    if (k === 'frequency') { setFreq('perWeek'); setTimes(4); } else if (kind === 'frequency') setFreq('daily');
    if (k === 'progressive') setUntil('60');
    if (k === 'reduction') setUntil('10');
  }
  /** Un tipo propio trae la forma de medir y las cantidades del último hábito que lo usó. */
  function pickOwn(h: Habit) {
    const s = scheduleOn(h, today);
    pick(h.kind); setKindName(h.kindName); setNaming(false); setUnit(h.unit); setTarget(isBinary(h.kind) ? '' : String(s.target)); setStep(String(h.step)); setAuto(false);
    if (s.ramp) { setDelta(String(Math.abs(s.ramp.delta))); setUntil(String(s.ramp.until)); }
  }
  function save() {
    const rule: Rule = freq === 'daily' ? { type: freq } : freq === 'weekdays' ? { type: freq, days: [...days].sort() } : freq === 'every' ? { type: freq, n: gap, unit: gapUnit } : { type: freq, times: Math.min(times, max) };
    const goal = binary && !measured ? 1 : num(target);
    if (amounts && !measured && binary && unit.trim()) { setError('Escribe cuánto, o quita la unidad.'); return; }
    if (!(goal > 0)) { setError('Escribe una cantidad mayor que cero.'); return; }
    if (ramped && (kind === 'progressive' ? num(until) <= goal : num(until) >= goal)) { setError(`El objetivo final debe ser ${kind === 'progressive' ? 'mayor' : 'menor'} que el inicial.`); return; }
    const ramp = ramped ? { delta: (kind === 'progressive' ? 1 : -1) * Math.abs(num(delta)), everyWeeks: 1, until: num(until) } : undefined;
    const plan = { rule, target: goal, ...(ramp && { ramp }) };
    const base = { name, area, category: category?.trim() || undefined, kindName: kindName?.trim() || undefined, icon, kind: measured ? 'quantity' as const : kind, unit: binary && !measured ? '' : unit.trim(), step: binary && !measured ? 1 : num(step), motivation: why };
    try {
      if (habit) {
        const same = cur && JSON.stringify([cur.rule, targetOn(habit, today), cur.ramp]) === JSON.stringify([rule, goal, ramp]);
        const moved = withStart({ ...habit, ...base }, start);
        store.saveHabit(same ? moved : withSchedule(moved, plan, today));
      } else store.saveHabit({ ...base, id: randomUUID(), start, schedules: [{ ...plan, from: start }], pauses: [], archived: false, updatedAt: '' });
      const when = startText({ start }, today);
      success(); toast(habit ? 'Cambios guardados' : `${name.trim()} agregado${when && `. ${when}`}`); router.back();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <ScrollView style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 60, width: '100%', maxWidth: 640, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Field label="Nombre" value={name} onChangeText={setName} maxLength={80} placeholder={kindInfo[kind].example} />
      {!habit && <Group label="Tipo">{(Object.keys(kindInfo) as HabitKind[]).map((k) => <Chip key={k} label={kindInfo[k].label} on={k === kind && (naming || !kindName)} color={c.ink} onPress={() => { pick(k); if (!naming) setKindName(undefined); }} />)}
        {ownKinds(state.habits).map((h) => <Chip key={h.id} label={h.kindName!} on={!naming && kindName === h.kindName} color={c.ink} onPress={() => pickOwn(h)} />)}
        <Chip label="+ Agregar" on={naming} color={c.ink} onPress={() => { setNaming(!naming); setKindName(undefined); }} /></Group>}
      {naming && <><View style={s.row}><Field label="Nombre del tipo" autoFocus maxLength={30} value={kindName ?? ''} placeholder="Reto" onChangeText={setKindName} /></View><Text dim size={14}>Se mide como {kindInfo[kind].label}. Si va mejor otra forma, tócala arriba.</Text></>}
      {!habit && <Text dim size={14} accessibilityLiveRegion="polite">{kindInfo[kind].about} Ejemplo: {kindInfo[kind].example.toLowerCase()}.</Text>}
      {amounts && <><Group label={binary ? 'Cantidad y unidad (opcional)' : 'Cantidad y unidad'}>
        <Field label={kind === 'limit' ? 'Máximo por día' : ramped ? 'Objetivo inicial' : 'Cuánto por día'} value={target} placeholder={binary ? '20' : undefined} onChangeText={(t) => measure(t, unit)} keyboardType="decimal-pad" />
        <Field label="Unidad" value={unit} placeholder="páginas" onChangeText={(t) => measure(target, t)} maxLength={20} /></Group>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ gap: 7, paddingHorizontal: 20, paddingVertical: 4 }}>{unitChoices(state.habits).map((u) => <Chip key={u} label={u} on={unit.trim() === u} color={c.ink} onPress={() => measure(target, unit.trim() === u ? '' : u)} />)}</ScrollView>
        {!binary || measured ? <View style={s.row}><Field label="Cuánto suma cada toque" value={step} onChangeText={(t) => { setStep(t); setAuto(false); }} keyboardType="decimal-pad" /></View> : <Text dim size={14}>Déjalo vacío si solo quieres marcarlo como hecho.</Text>}</>}
      {canMeasure && linked && <Text dim size={14}>Este hábito suma días a tu meta «{linked.name}». Para ponerle cantidad, primero quítalo de esa meta.</Text>}
      {ramped && <View style={s.wrap}><Field label={kind === 'progressive' ? 'Aumento por semana' : 'Reducción por semana'} value={delta} onChangeText={setDelta} keyboardType="decimal-pad" /><Field label="Objetivo final" value={until} onChangeText={setUntil} keyboardType="decimal-pad" /></View>}
      <Group label="Frecuencia">{([['daily', 'Diaria'], ['weekdays', 'Días fijos'], ['perWeek', 'Por semana'], ['perMonth', 'Por mes'], ['every', 'Cada cierto tiempo']] as const).map(([k, l]) => <Chip key={k} label={l} on={k === freq} color={c.ink} onPress={() => setFreq(k)} />)}</Group>
      {freq === 'weekdays' && <View style={s.wrap}>{DAYS.map(([d, full], i) => <Chip key={full} label={full} on={days.includes(i)} color={c.ink} onPress={() => setDays((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]))}><Text style={days.includes(i) && { color: c.onPill }}>{d}</Text></Chip>)}</View>}
      {(freq === 'perWeek' || freq === 'perMonth') && <View style={s.row}><Button label="−" accessibilityLabel="Menos veces" disabled={times <= 1} onPress={() => setTimes(times - 1)} /><Text bold>{ruleText({ type: freq, times: Math.min(times, max) })}</Text><Button label="+" accessibilityLabel="Más veces" disabled={times >= max} onPress={() => setTimes(times + 1)} /></View>}
      {freq === 'every' && <><View style={s.wrap}>{([['day', 'Días'], ['week', 'Semanas'], ['month', 'Meses']] as const).map(([k, l]) => <Chip key={k} label={l} on={k === gapUnit} color={c.ink} onPress={() => setGapUnit(k)} />)}</View>
        <View style={s.row}><Button label="−" accessibilityLabel="Más seguido" disabled={gap <= 1} onPress={() => setGap(gap - 1)} /><Text bold>{ruleText({ type: 'every', n: gap, unit: gapUnit })}</Text><Button label="+" accessibilityLabel="Menos seguido" disabled={gap >= 365} onPress={() => setGap(gap + 1)} /></View>
        <Text dim size={14}>{nextText({ type: 'every', n: gap, unit: gapUnit }, start, today)}. Se cuenta desde el día de inicio.</Text></>}
      {habit && <Text dim size={14}>Los cambios de frecuencia y objetivo valen desde hoy. Tu historial se conserva.</Text>}
      <Group label="¿Cuándo empieza?">{startPicks(today).map(([d, l]) => <Chip key={d} label={l} on={start === d} color={c.ink} onPress={() => setStart(d)} />)}</Group>
      <DateField label="Inicio" value={start} min={addDays(today, -3650)} onChange={(d) => d && setStart(d)} />
      <Text dim size={14}>{habit && start > habit.start ? 'Lo que registraste antes de esa fecha se conserva, pero ya no cuenta.' : 'Antes de esa fecha no aparece en tu día ni afecta tu racha.'}</Text>
      <CategoryPick area={area} category={category} onPick={(a, n) => { setArea(a); setCategory(n); }} />
      <Group label="Icono">{Object.entries(icons).map(([k, I]) => <Chip key={k} label={`Icono ${k}`} on={k === icon} color={c.ink} onPress={() => { setIcon(k); setOdd(false); }}><I size={20} color={k === icon ? c.onPill : c.ink2} /></Chip>)}
        <TextInput accessibilityLabel="Emoji de tu teclado" placeholder="☺" placeholderTextColor={c.ink2} value={isEmoji(icon) ? icon : ''} autoCorrect={false}
          onChangeText={(t) => { const x = pickEmoji(t, icon); setOdd(!x && t !== ''); if (x) setIcon(x); else if (!t) setIcon('check'); }}
          style={{ width: 44, height: 44, borderRadius: 22, padding: 0, textAlign: 'center', fontFamily: 'NotoEmoji_400Regular', fontSize: 20, color: isEmoji(icon) ? c.onPill : c.ink, backgroundColor: isEmoji(icon) ? c.pill : c.key, boxShadow: isEmoji(icon) ? undefined : c.lift }} /></Group>
      <Text dim size={14}>{odd ? 'Eso no es un emoji. Cambia al teclado de emojis y elige uno.' : 'En el último botón puedes poner cualquier emoji de tu teclado.'}</Text>
      <Field label="¿Por qué te importa? (opcional)" value={why} onChangeText={setWhy} maxLength={500} multiline />
      {!!error && <Text accessibilityRole="alert" style={{ color: c.bad }}>{error}</Text>}
      <Button label={habit ? 'Guardar cambios' : 'Crear hábito'} color={c.ink} onPress={save} />
    </ScrollView>
  );
}
