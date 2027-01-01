import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { addDays, AREA_IDS, areaNames, isBinary, kindInfo, ruleText, scheduleOn, startPicks, startText, targetOn, withSchedule, withStart, type AreaId, type Habit, type HabitKind, type Rule } from '@habitos/core';
import { DateField } from './DateField';
import { randomUUID, store } from './storage';
import { Button, Chip, Field, Group, icons, s, success, Text, useUi } from './ui';

const num = (t: string) => Number(t.replace(',', '.'));
const DAYS = [['L', 'Lunes'], ['M', 'Martes'], ['M', 'Miércoles'], ['J', 'Jueves'], ['V', 'Viernes'], ['S', 'Sábado'], ['D', 'Domingo']] as const;

export function HabitForm({ habit }: { habit?: Habit }) {
  const { c, today, toast } = useUi();
  const router = useRouter();
  const cur = habit && scheduleOn(habit, today);
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? 'check');
  const [name, setName] = useState(habit?.name ?? '');
  const [area, setArea] = useState<AreaId>(habit?.area ?? 'habits');
  const [icon, setIcon] = useState(habit?.icon ?? 'check');
  const [unit, setUnit] = useState(habit?.unit ?? '');
  const [target, setTarget] = useState(String(habit ? targetOn(habit, today) : 1));
  const [step, setStep] = useState(String(habit?.step ?? 1));
  const [why, setWhy] = useState(habit?.motivation ?? '');
  const [freq, setFreq] = useState<Rule['type']>(cur?.rule.type ?? 'daily');
  const [days, setDays] = useState(cur?.rule.type === 'weekdays' ? cur.rule.days : [0, 1, 2, 3, 4]);
  const [times, setTimes] = useState(cur && 'times' in cur.rule ? cur.rule.times : 4);
  const [delta, setDelta] = useState(String(Math.abs(cur?.ramp?.delta ?? 5)));
  const [until, setUntil] = useState(String(cur?.ramp?.until ?? 60));
  const [start, setStart] = useState(habit?.start ?? today);
  const [error, setError] = useState('');
  const binary = isBinary(kind), ramped = kind === 'progressive' || kind === 'reduction', max = freq === 'perWeek' ? 7 : 31;

  function pick(k: HabitKind) {
    const i = kindInfo[k];
    setKind(k); setUnit(i.unit); setTarget(String(i.target)); setStep(String(i.step));
    if (k === 'frequency') { setFreq('perWeek'); setTimes(4); } else if (kind === 'frequency') setFreq('daily');
    if (k === 'progressive') setUntil('60');
    if (k === 'reduction') setUntil('10');
  }
  function save() {
    const rule: Rule = freq === 'daily' ? { type: freq } : freq === 'weekdays' ? { type: freq, days: [...days].sort() } : { type: freq, times: Math.min(times, max) };
    const goal = binary ? 1 : num(target);
    if (ramped && (kind === 'progressive' ? num(until) <= goal : num(until) >= goal)) { setError(`El objetivo final debe ser ${kind === 'progressive' ? 'mayor' : 'menor'} que el inicial.`); return; }
    const ramp = ramped ? { delta: (kind === 'progressive' ? 1 : -1) * Math.abs(num(delta)), everyWeeks: 1, until: num(until) } : undefined;
    const plan = { rule, target: goal, ...(ramp && { ramp }) };
    const base = { name, area, icon, kind, unit: binary ? '' : unit.trim(), step: binary ? 1 : num(step), motivation: why };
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
      {!habit && <Group label="Tipo">{(Object.keys(kindInfo) as HabitKind[]).map((k) => <Chip key={k} label={kindInfo[k].label} on={k === kind} color={c.ink} onPress={() => pick(k)} />)}</Group>}
      {!habit && <Text dim size={14} accessibilityLiveRegion="polite">{kindInfo[kind].about} Ejemplo: {kindInfo[kind].example.toLowerCase()}.</Text>}
      {!binary && <View style={s.wrap}>
        <Field label={kind === 'limit' ? 'Máximo por día' : ramped ? 'Objetivo inicial' : 'Objetivo por día'} value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
        <Field label="Unidad" value={unit} onChangeText={setUnit} maxLength={20} /><Field label="Suma rápida" value={step} onChangeText={setStep} keyboardType="decimal-pad" /></View>}
      {ramped && <View style={s.wrap}><Field label={kind === 'progressive' ? 'Aumento por semana' : 'Reducción por semana'} value={delta} onChangeText={setDelta} keyboardType="decimal-pad" /><Field label="Objetivo final" value={until} onChangeText={setUntil} keyboardType="decimal-pad" /></View>}
      <Group label="Frecuencia">{([['daily', 'Diaria'], ['weekdays', 'Días fijos'], ['perWeek', 'Por semana'], ['perMonth', 'Por mes']] as const).map(([k, l]) => <Chip key={k} label={l} on={k === freq} color={c.ink} onPress={() => setFreq(k)} />)}</Group>
      {freq === 'weekdays' && <View style={s.wrap}>{DAYS.map(([d, full], i) => <Chip key={full} label={full} on={days.includes(i)} color={c.ink} onPress={() => setDays((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]))}><Text style={days.includes(i) && { color: c.onPill }}>{d}</Text></Chip>)}</View>}
      {(freq === 'perWeek' || freq === 'perMonth') && <View style={s.row}><Button label="−" accessibilityLabel="Menos veces" disabled={times <= 1} onPress={() => setTimes(times - 1)} /><Text bold>{ruleText({ type: freq, times: Math.min(times, max) })}</Text><Button label="+" accessibilityLabel="Más veces" disabled={times >= max} onPress={() => setTimes(times + 1)} /></View>}
      {habit && <Text dim size={14}>Los cambios de frecuencia y objetivo valen desde hoy. Tu historial se conserva.</Text>}
      <Group label="¿Cuándo empieza?">{startPicks(today).map(([d, l]) => <Chip key={d} label={l} on={start === d} color={c.ink} onPress={() => setStart(d)} />)}</Group>
      <DateField label="Inicio" value={start} min={addDays(today, -3650)} onChange={(d) => d && setStart(d)} />
      <Text dim size={14}>{habit && start > habit.start ? 'Lo que registraste antes de esa fecha se conserva, pero ya no cuenta.' : 'Antes de esa fecha no aparece en tu día ni afecta tu racha.'}</Text>
      <Group label="Categoría">{AREA_IDS.map((a) => <Chip key={a} label={areaNames[a]} on={a === area} color={c.ink} onPress={() => setArea(a)} />)}</Group>
      <Group label="Icono">{Object.entries(icons).map(([k, I]) => <Chip key={k} label={`Icono ${k}`} on={k === icon} color={c.ink} onPress={() => setIcon(k)}><I size={20} color={k === icon ? c.onPill : c.ink2} /></Chip>)}</Group>
      <Field label="¿Por qué te importa? (opcional)" value={why} onChangeText={setWhy} maxLength={500} multiline />
      {!!error && <Text accessibilityRole="alert" style={{ color: c.bad }}>{error}</Text>}
      <Button label={habit ? 'Guardar cambios' : 'Crear hábito'} color={c.ink} onPress={save} />
    </ScrollView>
  );
}
