import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AREA_IDS, areaNames, isBinary, kindInfo, ruleText, scheduleOn, targetOn, withSchedule, type AreaId, type Habit, type HabitKind, type Rule } from '@habitos/core';
import { randomUUID, store } from './storage';
import { Button, Chip, Field, Group, icons, s, success, Text, useUi } from './ui';

const num = (t: string) => Number(t.replace(',', '.'));
const DAYS = [['L', 'Lunes'], ['M', 'Martes'], ['M', 'Miércoles'], ['J', 'Jueves'], ['V', 'Viernes'], ['S', 'Sábado'], ['D', 'Domingo']] as const;

export function HabitForm({ habit }: { habit?: Habit }) {
  const { c, area: color, today, toast } = useUi();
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
        store.saveHabit(same ? { ...habit, ...base } : withSchedule({ ...habit, ...base }, plan, today));
      } else store.saveHabit({ ...base, id: randomUUID(), start: today, schedules: [{ ...plan, from: today }], pauses: [], archived: false, updatedAt: '' });
      success(); toast(habit ? 'Cambios guardados' : `${name.trim()} agregado`); router.back();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <ScrollView style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Field label="Nombre" value={name} onChangeText={setName} maxLength={80} placeholder={kindInfo[kind].example} />
      {!habit && <Group label="Tipo">{(Object.keys(kindInfo) as HabitKind[]).map((k) => <Chip key={k} label={kindInfo[k].label} on={k === kind} color={color(area)} onPress={() => pick(k)} />)}</Group>}
      {!binary && <View style={s.wrap}>
        <Field label={kind === 'limit' ? 'Máximo por día' : ramped ? 'Objetivo inicial' : 'Objetivo por día'} value={target} onChangeText={setTarget} keyboardType="decimal-pad" />
        <Field label="Unidad" value={unit} onChangeText={setUnit} maxLength={20} /><Field label="Suma rápida" value={step} onChangeText={setStep} keyboardType="decimal-pad" /></View>}
      {ramped && <View style={s.wrap}><Field label={kind === 'progressive' ? 'Aumento por semana' : 'Reducción por semana'} value={delta} onChangeText={setDelta} keyboardType="decimal-pad" /><Field label="Objetivo final" value={until} onChangeText={setUntil} keyboardType="decimal-pad" /></View>}
      <Group label="Frecuencia">{([['daily', 'Diaria'], ['weekdays', 'Días fijos'], ['perWeek', 'Por semana'], ['perMonth', 'Por mes']] as const).map(([k, l]) => <Chip key={k} label={l} on={k === freq} color={color(area)} onPress={() => setFreq(k)} />)}</Group>
      {freq === 'weekdays' && <View style={s.wrap}>{DAYS.map(([d, full], i) => <Chip key={full} label={full} on={days.includes(i)} color={color(area)} onPress={() => setDays((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]))}><Text>{d}</Text></Chip>)}</View>}
      {(freq === 'perWeek' || freq === 'perMonth') && <View style={s.row}><Button label="−" accessibilityLabel="Menos veces" disabled={times <= 1} onPress={() => setTimes(times - 1)} /><Text bold>{ruleText({ type: freq, times: Math.min(times, max) })}</Text><Button label="+" accessibilityLabel="Más veces" disabled={times >= max} onPress={() => setTimes(times + 1)} /></View>}
      {habit && <Text dim size={14}>Los cambios de frecuencia y objetivo valen desde hoy. Tu historial se conserva.</Text>}
      <Group label="Categoría">{AREA_IDS.map((a) => <Chip key={a} label={areaNames[a]} on={a === area} color={color(a)} onPress={() => setArea(a)}><View style={s.row}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color(a) }} /><Text size={15}>{areaNames[a]}</Text></View></Chip>)}</Group>
      <Group label="Icono">{Object.entries(icons).map(([k, I]) => <Chip key={k} label={`Icono ${k}`} on={k === icon} color={color(area)} onPress={() => setIcon(k)}><I size={20} color={k === icon ? color(area) : c.ink2} /></Chip>)}</Group>
      <Field label="¿Por qué te importa? (opcional)" value={why} onChangeText={setWhy} maxLength={500} multiline />
      {!!error && <Text accessibilityRole="alert" style={{ color: color('health') }}>{error}</Text>}
      <Button label={habit ? 'Guardar cambios' : 'Crear hábito'} color={color(area)} onPress={save} />
    </ScrollView>
  );
}
