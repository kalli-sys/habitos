import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { addDays, areaOf, formatDay, isBinary, isEmoji, kindInfo, nextText, ownKinds, pickEmoji, stepFor, unitChoices, ruleText, scheduleOn, startPicks, startText, targetOn, withSchedule, withStart, type AreaId, type Habit, type HabitKind, type Rule } from '@habitos/core';
import { DateField } from './DateField';
import { randomUUID, store } from './storage';
import { Button, CategoryPick, Chip, Field, Glyph, icons, s, Strip, success, Text, useUi } from './ui';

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
  const [error, setError] = useState(''), [open, setOpen] = useState('');
  const binary = isBinary(kind), ramped = kind === 'progressive' || kind === 'reduction', max = freq === 'perWeek' ? 7 : 31;

  /** Con una cantidad, un hábito de marcar pasa a medirse. Una meta que ya cuenta sus días lo impide. */
  const linked = habit && state.goals.find((g) => g.habitId === habit.id), canMeasure = binary && kind !== 'abstain', measured = canMeasure && !linked && target.trim() !== '', amounts = !binary || (canMeasure && !linked);
  function measure(t: string, u: string) { setTarget(t); setUnit(u); if (auto) setStep(String(stepFor(num(t), u.trim()))); }
  const rule: Rule = freq === 'daily' ? { type: freq } : freq === 'weekdays' ? { type: freq, days: [...days].sort() } : freq === 'every' ? { type: freq, n: gap, unit: gapUnit } : { type: freq, times: Math.min(times, max) };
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
    const goal = binary && !measured ? 1 : num(target);
    if (amounts && !measured && binary && unit.trim()) { setError('Escribe cuánto, o quita la unidad.'); setOpen('amount'); return; }
    if (!(goal > 0)) { setError('Escribe una cantidad mayor que cero.'); setOpen('amount'); return; }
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
  const short = (d: string) => formatDay(d, { day: 'numeric', month: 'short', ...(d.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });
  /** Un renglón dice lo elegido; al tocarlo se abre para cambiarlo y se cierra el anterior. */
  const row = (id: string, label: string, value: string, body: ReactNode, first = false) => { const on = open === id, I = on ? ChevronUp : ChevronDown; return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderColor: c.line }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityState={{ expanded: on }} onPress={() => setOpen(on ? '' : id)} style={{ minHeight: 54, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text>{label}</Text><Text dim numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>{value}</Text><I size={18} color={c.ink3} /></Pressable>
      {on && <View style={{ gap: 11, paddingHorizontal: 16, paddingBottom: 16 }}>{body}</View>}
    </View>); };
  const emoji = isEmoji(icon), hint = (text: string) => <Text dim size={14}>{text}</Text>, kinds = Object.keys(kindInfo) as HabitKind[], own = ownKinds(state.habits), units = unitChoices(state.habits);
  return (
    <ScrollView style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60, width: '100%', maxWidth: 640, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cambiar icono" accessibilityState={{ expanded: open === 'icon' }} onPress={() => setOpen(open === 'icon' ? '' : 'icon')} style={{ width: 68, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: open === 'icon' ? c.pill : c.key, boxShadow: open === 'icon' ? undefined : c.lift }}><Glyph name={icon} size={24} color={open === 'icon' ? c.onPill : c.ink} /></Pressable>
        <Field label="Nombre" value={name} onChangeText={setName} maxLength={80} placeholder={kindInfo[kind].example} /></View>
      {open === 'icon' && <><Strip edge={20}>
        <TextInput accessibilityLabel="Emoji de tu teclado" placeholder="☺" placeholderTextColor={c.ink2} value={emoji ? icon : ''} autoCorrect={false}
          onChangeText={(t) => { const x = pickEmoji(t, icon); setOdd(!x && t !== ''); if (x) setIcon(x); else if (!t) setIcon('check'); }}
          style={{ width: 44, height: 44, borderRadius: 22, padding: 0, textAlign: 'center', fontFamily: 'NotoEmoji_400Regular', fontSize: 20, color: emoji ? c.onPill : c.ink, backgroundColor: emoji ? c.pill : c.key, boxShadow: emoji ? undefined : c.lift }} />
        {Object.keys(icons).map((k) => <Chip key={k} label={`Icono ${k}`} on={k === icon} color={c.ink} onPress={() => { setIcon(k); setOdd(false); }}><Glyph name={k} color={k === icon ? c.onPill : c.ink2} /></Chip>)}</Strip>
        {hint(odd ? 'Eso no es un emoji. Cambia al teclado de emojis y elige uno.' : 'En la carita puedes poner cualquier emoji de tu teclado.')}</>}
      <View style={{ borderRadius: 20, backgroundColor: c.sunk, boxShadow: c.well, overflow: 'hidden' }}>
        {!habit && row('kind', 'Tipo', kindName?.trim() || kindInfo[kind].label, <>
          <Strip at={kindName && !naming ? own.findIndex((h) => h.kindName === kindName) + 1 : own.length + kinds.indexOf(kind) + 1}><Chip label="+ Agregar" on={naming} color={c.ink} onPress={() => { setNaming(!naming); setKindName(undefined); }} />
            {own.map((h) => <Chip key={h.id} label={h.kindName!} on={!naming && kindName === h.kindName} color={c.ink} onPress={() => pickOwn(h)} />)}
            {kinds.map((k) => <Chip key={k} label={kindInfo[k].label} on={k === kind && (naming || !kindName)} color={c.ink} onPress={() => { pick(k); if (!naming) setKindName(undefined); }} />)}</Strip>
          {naming && <View style={s.row}><Field label="Nombre del tipo" autoFocus maxLength={30} value={kindName ?? ''} placeholder="Reto" onChangeText={setKindName} /></View>}
          {hint(`${naming ? `Se mide como ${kindInfo[kind].label}; elige otra forma si va mejor. ` : ''}${kindInfo[kind].about} Ejemplo: ${kindInfo[kind].example.toLowerCase()}.`)}</>, true)}
        {(amounts || canMeasure) && row('amount', 'Cantidad', linked && canMeasure ? 'Suma días a tu meta' : target.trim() ? `${kind === 'limit' ? 'máximo ' : ''}${target} ${ramped ? `a ${until} ` : ''}${unit}`.trim() : 'Solo marcar', amounts ? <>
          <View style={{ flexDirection: 'row', gap: 8 }}><Field label={kind === 'limit' ? 'Máximo' : ramped ? 'Al inicio' : 'Por día'} value={target} placeholder={binary ? '20' : undefined} onChangeText={(t) => measure(t, unit)} keyboardType="decimal-pad" />
            <Field label="Unidad" value={unit} placeholder="páginas" onChangeText={(t) => measure(target, t)} maxLength={20} />
            {(!binary || measured) && <Field label="Por toque" value={step} onChangeText={(t) => { setStep(t); setAuto(false); }} keyboardType="decimal-pad" />}</View>
          <Strip at={units.indexOf(unit.trim())}>{units.map((u) => <Chip key={u} label={u} on={unit.trim() === u} color={c.ink} onPress={() => measure(target, unit.trim() === u ? '' : u)} />)}</Strip>
          {ramped && <View style={{ flexDirection: 'row', gap: 8 }}><Field label={kind === 'progressive' ? 'Sube por semana' : 'Baja por semana'} value={delta} onChangeText={setDelta} keyboardType="decimal-pad" /><Field label="Hasta llegar a" value={until} onChangeText={setUntil} keyboardType="decimal-pad" /></View>}
          {binary && !measured && hint('Déjalo vacío si solo quieres marcarlo como hecho.')}</> : hint(`Este hábito suma días a tu meta «${linked?.name}». Para ponerle cantidad, primero quítalo de esa meta.`), Boolean(habit))}
        {row('freq', 'Frecuencia', freq === 'weekdays' && !days.length ? 'Elige los días' : ruleText(rule), <>
          <Strip at={['daily', 'weekdays', 'perWeek', 'perMonth', 'every'].indexOf(freq)}>{([['daily', 'Diaria'], ['weekdays', 'Días fijos'], ['perWeek', 'Por semana'], ['perMonth', 'Por mes'], ['every', 'Cada…']] as const).map(([k, l]) => <Chip key={k} label={l} on={k === freq} color={c.ink} onPress={() => setFreq(k)} />)}</Strip>
          {freq === 'weekdays' && <View style={[s.wrap, { gap: 4 }]}>{DAYS.map(([d, full], i) => <Chip key={full} label={full} on={days.includes(i)} color={c.ink} onPress={() => setDays((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]))}><Text style={days.includes(i) && { color: c.onPill }}>{d}</Text></Chip>)}</View>}
          {(freq === 'perWeek' || freq === 'perMonth') && <View style={s.row}><Button label="−" accessibilityLabel="Menos veces" disabled={times <= 1} onPress={() => setTimes(times - 1)} /><Text bold>{ruleText(rule)}</Text><Button label="+" accessibilityLabel="Más veces" disabled={times >= max} onPress={() => setTimes(times + 1)} /></View>}
          {freq === 'every' && <><View style={s.row}><Button label="−" accessibilityLabel="Más seguido" disabled={gap <= 1} onPress={() => setGap(gap - 1)} /><Text bold>{ruleText(rule)}</Text><Button label="+" accessibilityLabel="Menos seguido" disabled={gap >= 365} onPress={() => setGap(gap + 1)} /></View>
            <View style={s.wrap}>{([['day', 'Días'], ['week', 'Semanas'], ['month', 'Meses']] as const).map(([k, l]) => <Chip key={k} label={l} on={k === gapUnit} color={c.ink} onPress={() => setGapUnit(k)} />)}</View>
            {hint(`${nextText(rule, start, today)}. Se cuenta desde el día de inicio.`)}</>}
          {habit && hint('Los cambios de frecuencia y cantidad valen desde hoy. Tu historial se conserva.')}</>, Boolean(habit) && kind === 'abstain')}
        {row('start', 'Empieza', start === today ? 'Hoy' : short(start), <>
          <Strip>{startPicks(today).map(([d, l]) => <Chip key={d} label={l} on={start === d} color={c.ink} onPress={() => setStart(d)} />)}</Strip>
          <DateField label="Inicio" value={start} min={addDays(today, -3650)} onChange={(d) => d && setStart(d)} />
          {hint(habit && start > habit.start ? 'Lo que registraste antes de esa fecha se conserva, pero ya no cuenta.' : 'Antes de esa fecha no aparece en tu día ni afecta tu racha.')}</>)}
        {row('area', 'Categoría', areaOf({ area, category: category?.trim() }), <CategoryPick area={area} category={category} onPick={(a, n) => { setArea(a); setCategory(n); }} />)}
        {row('why', 'Motivo', why.trim() || 'Opcional', <View style={s.row}><Field label="¿Por qué te importa?" value={why} onChangeText={setWhy} maxLength={500} multiline /></View>)}
      </View>
      {!!error && <Text accessibilityRole="alert" style={{ color: c.bad }}>{error}</Text>}
      <Button label={habit ? 'Guardar cambios' : 'Crear hábito'} color={c.ink} onPress={save} />
    </ScrollView>
  );
}
