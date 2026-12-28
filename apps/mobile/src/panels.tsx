import { useState, type ReactNode } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Angry, Frown, Laugh, Meh, Smile, Check, ChevronDown, Flame, Plus, X } from 'lucide-react-native';
import { shownWidgets,
  activeDayStreak, addDays, amountText, consistency, dayProgress, monthStart, formatDay, formatNumber, goalProgress, hoursText, inGlasses, isBinary, isMet, parseQuick, progressOn, ruleText, scheduleOn, stepText, streakOf, targetOn, timeText, valueOn, weekStart, widgetHabit,
  type Habit, type QuickItem,
  shownEntries, } from '@habitos/core';
import { TimeField } from './TimeField';
import { DotChart, Gauge, PctRing, Ticks, YearMap } from './marks';
import { RoutinesCard } from './Routines';
import { Empty, WIDE } from './screens';
import { store } from './storage';
import { JournalCard } from './Journal';
import { VisionCard } from './Vision';
import { Bar, Big, Card, icons, Small, Pad, Panel, s, success, tap, Text, Tile, Title, typeface, useUi, fade, Label } from './ui';
import { Pages } from './Pages';

const units: Record<string, string> = { días: 'día', semanas: 'semana', meses: 'mes' };
export const streakText = (n: number, unit: string) => `${n} ${n === 1 ? units[unit] : unit}`;
export const MOODS = ['Muy mal', 'Mal', 'Neutral', 'Bien', 'Excelente'];
export const ENERGY = ['Vacía', 'Baja', 'Estable', 'Alta', 'Plena'];

/** Registra en `day`, que por omisión es hoy. */
export function useLogging(day?: string) {
  const { idx, today: now, toast } = useUi(), today = day ?? now;
  const router = useRouter();
  return (h: Habit, amount = h.step) => {
    const before = valueOn(h, idx, today), met = isMet(h, idx, today);
    const undo = () => store.setDay(h.id, today, before ?? null);
    if (isBinary(h.kind)) {
      store.toggle(h, today, !met);
      if (met) tap(); else success();
      toast(met ? `${h.name}: registro quitado` : `${h.name} completado`, undo);
    } else if (h.kind === 'limit' || h.kind === 'reduction') router.push({ pathname: '/habito/[id]', params: { id: h.id } });
    else {
      const next = (before ?? 0) + amount;
      if (amount > 0) store.addLog(h.id, today, amount); else store.setDay(h.id, today, next > 0 ? next : null);
      if (!met && next >= targetOn(h, today)) success(); else tap();
      toast(`${h.name}: ${amount > 0 ? '+' : ''}${formatNumber(amount)} ${h.unit}`, undo);
    }
  };
}

/** Fila de hábito: icono, avance y racha; el botón de la derecha dice cuánto suma y el nombre abre el detalle. */
export function HabitRow({ h, note, side, day }: { h: Habit; note?: string; /** Sustituye la racha. */ side?: ReactNode; /** Día que se marca. */ day?: string }) {
  const { idx, today: now, c } = useUi(), today = day ?? now;
  const router = useRouter();
  const log = useLogging(day), roomy = useWindowDimensions().width >= 360;
  const met = isMet(h, idx, today), binary = isBinary(h.kind), ceiling = h.kind === 'limit' || h.kind === 'reduction';
  const detail = note ?? (binary ? ruleText(scheduleOn(h, today).rule) : amountText(h, valueOn(h, idx, today) ?? 0, targetOn(h, today)));
  const open = () => router.push({ pathname: '/habito/[id]', params: { id: h.id } });
  return (
    <View style={[s.row, { minHeight: 78, gap: 10 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${h.name}, ${detail}. Ver detalle`} onPress={open} style={{ flex: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Tile h={h} />
        <View style={{ flex: 1, gap: 3 }}><Text bold dim={met && !note} style={{ fontSize: 17 }}>{h.name}</Text>
          <Small>{detail}</Small></View></Pressable>
      {side ?? (!note && roomy && <Ticks h={h} />)}
      {!note && <Pressable onPress={() => (met && !binary ? open() : log(h))} accessibilityRole={binary ? 'checkbox' : 'button'} accessibilityState={binary ? { checked: met } : undefined}
        accessibilityLabel={binary ? `${h.name} completado` : met ? `${h.name} completado. Cambiar cantidad` : ceiling ? `Registrar ${h.name}` : `Sumar ${formatNumber(h.step)} ${h.unit} a ${h.name}`}
        style={({ pressed }) => [{ minWidth: binary || met ? 44 : 58, height: 44, borderRadius: 22, paddingHorizontal: binary || met ? 0 : 12, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.93 : 1 }], backgroundColor: met ? c.lime : binary ? 'transparent' : c.key, borderWidth: binary && !met ? 1.5 : 0, borderColor: c.ink3, boxShadow: met || !binary ? c.lift : undefined }]}>
        {met ? <Check size={20} strokeWidth={2.4} color={c.onLime} /> : binary ? null : ceiling ? <Plus size={18} strokeWidth={2} color={c.ink} /> : <Text bold>{stepText(h)}</Text>}</Pressable>}
    </View>
  );
}

/** Primero lo pendiente y después lo hecho, siempre a la vista. */
export function DayList({ due, day }: { due: Habit[]; day?: string }) {
  const { idx, today, c } = useUi(), on = day ?? today;
  const list = [...due.filter((h) => !isMet(h, idx, on)), ...due.filter((h) => isMet(h, idx, on))];
  return <View style={{ marginVertical: -8 }}><Pages items={list} label="hábitos del día" filter={on} gap={0}>{(shown) => shown.map((h, i) => <View key={h.id} style={{ borderTopWidth: i ? 1 : 0, borderColor: c.line }}><HabitRow h={h} day={day} /></View>)}</Pages>{!list.length && <Text dim>Día de descanso.</Text>}</View>;
}
/** Los últimos siete días. Elegir uno muestra sus hábitos para revisarlos o marcarlos. */
export function DayStrip({ day, onPick }: { day: string; onPick: (d: string) => void }) {
  const { state, idx, today, c } = useUi();
  return (
    <View style={{ flexDirection: 'row', width: '100%', maxWidth: 560 }}>{Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => { const { pct } = dayProgress(state.habits, idx, d, today), on = d === day; return (
      <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${d === today ? 'Hoy, ' : ''}${formatDay(d)}, ${pct} por ciento`} onPress={() => { tap(); onPick(d); }}
        style={{ flex: 1, alignItems: 'center', gap: 8, paddingVertical: 4 }}>
        <Small size={13} maxFontSizeMultiplier={1.3} style={on && { color: c.ink }}>{d === today ? 'Hoy' : capital(formatDay(d, { weekday: 'short' }).replace('.', ''))}</Small>
        <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.pill : 'transparent' }}>{on ? <Text bold size={16} maxFontSizeMultiplier={1.2} style={{ color: c.onPill }}>{Number(d.slice(8))}</Text>
          : <PctRing size={42} width={3.6} value={pct / 100}><Text size={16} dim bold maxFontSizeMultiplier={1.2}>{Number(d.slice(8))}</Text></PctRing>}</View></Pressable>); })}</View>
  );
}
export const capital = (t: string) => t.charAt(0).toLocaleUpperCase('es') + t.slice(1);
export function Fold({ label, count, children }: { label: string; count?: number; children: ReactNode }) {
  const { c } = useUi();
  const [open, setOpen] = useState(false);
  return <View><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={count === undefined ? label : `${label}, ${count}`} onPress={() => setOpen(!open)} style={[s.row, { minHeight: 48 }]}><Text dim size={15}>{label}</Text>{count !== undefined && <Small>{count}</Small>}<View style={{ flex: 1 }} /><ChevronDown size={18} color={c.ink2} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} /></Pressable>{open && children}</View>;
}

function Hero({ day, onPick }: { day: string; onPick: (d: string) => void }) {
  const { state, idx, today, c } = useUi(), log = useLogging(day), wide = useWindowDimensions().width >= WIDE;
  const live = state.habits.filter((h) => !h.archived), { due, done, pct } = dayProgress(live, idx, day, today), wait = due.find((h) => !isMet(h, idx, day)), run = activeDayStreak(live, idx, today);
  const month = live.map((h) => consistency(h, idx, monthStart(today), today, today)).reduce((a, r) => ({ done: a.done + r.done, due: a.due + r.due }), { done: 0, due: 0 });
  const I = wait ? icons[wait.icon] ?? Check : Check, ceiling = wait && (wait.kind === 'limit' || wait.kind === 'reduction');
  if (!live.length) return null;
  const facts: [string, string][] = [['Avance', `${pct}%`], ...(month.due ? [['Este mes', `${Math.round((month.done / month.due) * 100)}%`] as [string, string]] : []), ['Mejor racha', String(run.best)]];
  const streak = run.current > 1 && <View style={wide ? { flexDirection: 'row', alignItems: 'center', gap: 8 } : { alignItems: 'flex-end', gap: 5, paddingBottom: 6 }}><View style={{ backgroundColor: c.lime, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 4 }}><Small style={{ color: c.onLime }}>{run.current} días</Small></View><Text dim size={14}>seguidos</Text></View>;
  return (
    <Card style={{ gap: 18 }}>
      <View style={wide ? { flexDirection: 'row', gap: 32 } : { gap: 14 }}>
        <View style={wide ? { width: 200, gap: 10 } : undefined}><Title size={17.5}>{day === today ? 'Hoy' : capital(formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</Title>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}><View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 10 }}><Big size={80}>{done}</Big><Text dim style={{ flexShrink: 1 }}>de {due.length} {due.length === 1 ? 'hábito' : 'hábitos'}</Text></View>{!wide && streak}</View>{wide && streak}
          {wide && <View style={{ marginTop: 6 }}>{facts.map(([a, b]) => <View key={a} style={[s.row, { minHeight: 36, borderTopWidth: 1, borderColor: c.line }]}><Text dim size={15} style={{ flex: 1 }}>{a}</Text><Small style={{ color: c.ink }}>{b}</Small></View>)}</View>}</View>
        <View style={wide ? { flex: 1, justifyContent: 'flex-end' } : undefined}><DotChart habits={live} day={day} onPick={onPick} wide={wide} /></View></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, margin: wide ? 0 : -6, marginTop: 0, padding: 10, borderRadius: 20, backgroundColor: c.sunk, boxShadow: c.well }}>
        <View style={[{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#17181C', boxShadow: c.lift }, fade('#33353C', '#0E0F12')]}><I size={18} strokeWidth={1.8} color={c.lime} /></View>
        <View style={{ flex: 1, gap: 2 }}><Text bold size={16}>{wait ? `Sigue: ${wait.name}` : due.length ? (day === today ? 'Completaste tu día' : 'Día completo') : 'Día de descanso'}</Text>{wait && <Small size={12.5} style={{ color: c.ink2 }}>{isBinary(wait.kind) ? ruleText(scheduleOn(wait, day).rule) : amountText(wait, valueOn(wait, idx, day) ?? 0, targetOn(wait, day))}</Small>}</View>
        {wait && <Pad lit label={isBinary(wait.kind) ? 'Completar' : ceiling ? 'Registrar' : stepText(wait)} name={isBinary(wait.kind) ? `Completar ${wait.name}` : ceiling ? `Registrar ${wait.name}` : `Sumar ${formatNumber(wait.step)} ${wait.unit}`} onPress={() => log(wait)} style={{ paddingHorizontal: 18 }} />}</View>
    </Card>
  );
}

/** Texto libre que se convierte en registros, siempre con confirmación. */
export function QuickForm({ onSaved }: { onSaved?: () => void }) {
  const { state, today, c, toast } = useUi();
  const [text, setText] = useState(''), [items, setItems] = useState<QuickItem[] | null>(null), [open, setOpen] = useState(false);
  const good = items?.filter((i) => i.type !== 'unknown') ?? [];
  const show = (i: QuickItem): [string, string] => {
    const when = i.type === 'unknown' || i.day === today ? '' : ` · ${formatDay(i.day, { weekday: 'long', day: 'numeric' })}`;
    if (i.type === 'habit') return [i.habit.name, `${isBinary(i.habit.kind) ? 'completado' : `+${formatNumber(i.value)} ${i.habit.unit}`}${when}`];
    if (i.type === 'sleep') return ['Sueño', `${hoursText(i.hours)}${i.from ? `, de ${timeText(i.from)} a ${timeText(i.to!)}` : ''}${when}`];
    return i.type === 'mood' ? ['Ánimo', `${MOODS[i.mood - 1]}${when}`] : [i.text, 'no lo reconocí'];
  };
  function save() {
    const before = store.getState();
    for (const i of good) {
      if (i.type === 'habit') { if (isBinary(i.habit.kind)) store.toggle(i.habit, i.day, true); else store.addLog(i.habit.id, i.day, i.value); }
      else if (i.type === 'sleep') { if (i.from && i.to) store.setSleepTimes(i.day, i.from, i.to); else store.setSleep(i.day, i.hours); }
      else if (i.type === 'mood') store.setCheckin(i.day, { mood: i.mood });
    }
    success(); setItems(null); setText(''); setOpen(false); onSaved?.();
    toast(`${good.length} ${good.length === 1 ? 'registro guardado' : 'registros guardados'}`, () => store.replace(before));
  }
  return (
    <View style={{ gap: 12 }}>
      {items ? <><Pages items={items} label="registros">{(shown, from) => shown.map((i, k) => { const n = from + k; const [a, b] = show(i); return <View key={n} style={[s.row, { minHeight: 46 }]}><Text bold dim={i.type === 'unknown'} style={{ flex: 1 }}>{a}</Text><Small style={{ color: c.label }}>{b}</Small>
        <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${a}`} hitSlop={10} onPress={() => { const l = items.filter((_, x) => x !== n); setItems(l.length ? l : null); }}><X size={18} color={c.ink2} /></Pressable></View>; })}</Pages>
        <View style={s.row}><Pad lit label={`Guardar ${good.length || ''}`.trim()} disabled={!good.length} onPress={save} style={{ paddingHorizontal: 20 }} /><Pad label="Corregir" onPress={() => setItems(null)} style={{ paddingHorizontal: 20 }} /></View></>
      : <><Area value={text} onChange={setText} label="Cuéntame tu día" onFocus={() => setOpen(true)} small={!open} placeholder={open ? 'leí 20 páginas\ntomé dos vasos de agua' : 'Escribe lo que hiciste hoy'} />
        {open && <Pad lit label="Ordenar" disabled={!text.trim()} onPress={() => setItems(parseQuick(text, state.habits, today))} style={{ alignSelf: 'flex-end', paddingHorizontal: 20 }} />}</>}
    </View>
  );
}

function Area({ value, onChange, label, placeholder, small, onFocus }: { small?: boolean; onFocus?: () => void; value: string; onChange: (t: string) => void; label: string; placeholder: string }) {
  const { c } = useUi();
  return <TextInput multiline onFocus={onFocus} accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={c.ink3} value={value} maxLength={2000} onChangeText={onChange}
    style={{ height: small ? 50 : undefined, minHeight: small ? 50 : 78, textAlignVertical: 'top', borderRadius: 14, backgroundColor: c.sunk, boxShadow: c.well, color: c.ink, padding: 14, fontSize: 16.5, fontFamily: typeface().fontFamily }} />;
}

/** Cada vaso se toca para llenarlo; tocar el último lleno lo vacía. */
export function Water({ h }: { h: Habit }) {
  const { idx, today, c } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), glasses = inGlasses(h), n = Math.max(1, Math.round(t / h.step)), full = Math.floor(v / h.step + 0.001), left = Math.max(0, n - full);
  const fill = (i: number) => { tap(); store.setDay(h.id, today, full === i + 1 ? (i ? i * h.step : null) : (i + 1) * h.step); };
  return (
    <Panel title="Agua">
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}><Big>{glasses ? formatNumber(v / 250) : formatNumber(v)}</Big><Text dim style={{ flex: 1 }}>de {glasses ? `${n} vasos` : `${formatNumber(t)} ${h.unit}`}</Text><Text dim>{!left ? 'Listo por hoy' : glasses ? (left === 1 ? 'Te falta 1' : `Te faltan ${left}`) : ''}</Text></View>
      {n <= 12 ? <View style={{ flexDirection: 'row', gap: 6 }}>{Array.from({ length: n }, (_, i) => <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: i < full }} accessibilityLabel={glasses ? `Vaso ${i + 1}` : `${formatNumber((i + 1) * h.step)} ${h.unit}`} onPress={() => fill(i)}
        style={[{ flex: 1, height: 64, borderRadius: 9, backgroundColor: i < full ? c.glow : c.track }, i < full && fade(...(c.keys as [string, string]))]} />)}</View>
        : <><Bar value={v / t} /><View style={s.row}><Pad label="−" name={`Restar ${h.step} ${h.unit}`} disabled={!v} onPress={() => log(h, -h.step)} /><Pad lit label="+" name={`Sumar ${h.step} ${h.unit}`} onPress={() => log(h)} /></View></>}
    </Panel>
  );
}

export function Sleep() {
  const { state, today, c } = useUi();
  const [day, setDay] = useState(today), [half, setHalf] = useState<{ from?: string; to?: string }>({});
  const by = new Map(state.sleep.map((x) => [x.day, x])), night = by.get(day), days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const known = days.flatMap((d) => by.get(d)?.hours ?? []), avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0, max = Math.max(9, ...known);
  const at = { from: night?.from ?? half.from, to: night?.to ?? half.to };
  // Se guarda cuando están las dos horas; mientras falta una, la otra espera aquí.
  const set = (p: { from?: string; to?: string }) => { const n = { ...at, ...p }; if (n.from && n.to) { store.setSleepTimes(day, n.from, n.to); setHalf({}); } else setHalf(n); };
  return (
    <Panel title="Sueño" meta={avg ? `promedio ${hoursText(avg)}` : undefined}>
      <Gauge value={night?.hours ?? 0}><Big size={42}>{night ? hoursText(night.hours).split(' ').map((x, i) => (i % 2 ? <Big key={i} size={18} style={{ color: c.ink3, letterSpacing: 0 }}> {x} </Big> : x)) : '–'}</Big><Small>{day === today ? 'anoche' : `noche del ${formatDay(addDays(day, -1), { weekday: 'long' })}`}</Small></Gauge>
      <View style={{ flexDirection: 'row', gap: 10 }}><TimeField label="Me dormí" value={at.from} usual="23:00" onChange={(from) => set({ from })} /><TimeField label="Desperté" value={at.to} usual="07:00" onChange={(to) => set({ to })} /></View>
      <View style={{ flexDirection: 'row', gap: 9 }}>{days.map((d) => { const on = d === day, x = by.get(d)?.hours; return <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${formatDay(d)}: ${x === undefined ? 'sin registro' : hoursText(x)}`} onPress={() => { tap(); setDay(d); setHalf({}); }} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
        <View style={{ height: 80, width: '100%', maxWidth: 40, justifyContent: 'flex-end' }}><View style={{ gap: 3 }}>{Array.from({ length: Math.max(x ? 1 : 0, Math.round(((x ?? 0) / max) * 11)) }, (_, k) => <View key={k} style={{ height: 4, backgroundColor: on ? c.glow : `${c.ink}58` }} />)}</View></View>
        <Small size={11.5} style={on && { color: c.ink }}>{formatDay(d, { weekday: 'narrow' })}</Small></Pressable>; })}</View>
    </Panel>
  );
}

export function Move({ h }: { h: Habit }) {
  const { idx, today, c } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), I = icons[h.icon] ?? Check;
  return (
    <Panel title={h.name}>
      <View style={[s.row, { gap: 20 }]}><PctRing size={92} width={3} value={v / t}><I size={24} strokeWidth={1.5} color={c.ink} /></PctRing>
        <View style={{ flex: 1, gap: 10 }}><View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}><Big size={42}>{formatNumber(v)}</Big><Text dim>de {formatNumber(t)} {h.unit}</Text></View>
          <View style={{ flexDirection: 'row', gap: 6 }}>{[-h.step, h.step, h.step * 2].map((n) => <Pad key={n} style={{ flex: 1, minWidth: 38, paddingHorizontal: 4 }} label={`${n > 0 ? '+' : '−'}${formatNumber(Math.abs(n))}`} name={`${n > 0 ? 'Sumar' : 'Restar'} ${formatNumber(Math.abs(n))} ${h.unit}`} disabled={n < 0 && !v} onPress={() => log(h, n)} />)}</View></View></View>
    </Panel>
  );
}

function Reading({ h }: { h: Habit }) {
  const { idx, today, c } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today);
  let week = 0; for (let d = weekStart(today); d <= today; d = addDays(d, 1)) week += valueOn(h, idx, d) ?? 0;
  return (
    <Panel title={h.name} meta="hoy">
      <Big>{formatNumber(v)}<Big size={18} style={{ color: c.ink3, letterSpacing: 0 }}> / {formatNumber(t)} {h.unit}</Big></Big><Bar value={v / t} />
      <Small>{v >= t ? 'objetivo cumplido' : `faltan ${formatNumber(t - v)}`} · {formatNumber(week)} esta semana</Small>
      <View style={{ flexDirection: 'row', gap: 6 }}>{[...new Set([-h.step, -1, 1, h.step])].map((n) => <Pad key={n} style={{ flex: 1 }} lit={n > 0} label={`${n > 0 ? '+' : '−'}${formatNumber(Math.abs(n))}`} disabled={n < 0 && !v} onPress={() => log(h, n)} />)}</View>
    </Panel>
  );
}

const faces = [Angry, Frown, Meh, Smile, Laugh];
export function MoodPicker() {
  const { state, today, c } = useUi();
  const mood = state.checkins.find((x) => x.day === today)?.mood;
  return <View style={{ flexDirection: 'row', gap: 4 }}>{MOODS.map((n, i) => { const I = faces[i]!, on = mood === i + 1; return (
    <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Ánimo: ${n}`} accessibilityState={{ selected: on }} onPress={() => { tap(); store.setCheckin(today, { mood: on ? undefined : i + 1 }); }} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.pill : 'transparent' }}><I size={30} strokeWidth={1.4} color={on ? c.onPill : c.ink2} /></View>
      <Text size={13} numberOfLines={1} adjustsFontSizeToFit style={{ color: on ? c.ink : c.ink2 }}>{n}</Text></Pressable>); })}</View>;
}
export function CheckIn({ energy = true }: { energy?: boolean }) {
  const { state, today, c } = useUi();
  const e = state.checkins.find((x) => x.day === today)?.energy;
  return <Panel title="¿Cómo te sientes?"><MoodPicker />{energy && <View style={{ gap: 8, marginTop: 8 }}><Label>Energía</Label><View style={{ flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: c.sunk, boxShadow: c.well }}>{ENERGY.map((n, i) => { const on = e === i + 1; return (
    <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Energía: ${n}`} accessibilityState={{ selected: on }} onPress={() => { tap(); store.setCheckin(today, { energy: on ? undefined : i + 1 }); }} style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.pill : 'transparent' }}>
      <Text size={13} numberOfLines={1} adjustsFontSizeToFit style={{ color: on ? c.onPill : c.ink2 }}>{n}</Text></Pressable>); })}</View></View>}</Panel>;
}

const MARKS = [3, 7, 14, 21, 30, 60, 100, 180, 365, 730, 1095];
function Streaks({ habits }: { habits: Habit[] }) {
  const { idx, today } = useUi();
  const list = habits.map((h) => ({ h, st: streakOf(h, idx, today) })).filter((x) => x.st.best > 0).sort((a, b) => b.st.current - a.st.current).slice(0, 4);
  return (
    <Panel title="Rachas" meta="seguidos">{list.length ? list.map(({ h, st }) => { const next = MARKS.find((m) => m > st.current) ?? st.current + 365; return (
      <View key={h.id} style={[s.row, { gap: 14 }]}><View style={{ width: 54, alignItems: 'center' }}><Big size={34}>{st.current}</Big><Small size={10.5}>{streakText(st.current, st.unit).split(' ')[1]}</Small></View>
        <View style={{ flex: 1, gap: 5 }}><Text bold>{h.name}</Text><Small>{next - st.current} para llegar a {next} · mejor {st.best}</Small><Bar value={st.current / next} /></View></View>); }) : <Text dim>Tu primera racha empieza con el siguiente registro.</Text>}</Panel>
  );
}

export function OneLine() {
  const { state, today, c } = useUi();
  const text = state.entries.find((l) => l.line && l.day === today)?.text ?? '', past = shownEntries(state).filter((l) => l.line && l.day < today).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 3);
  return <Panel title="Una línea al día" meta={text ? 'guardada' : undefined}><Area value={text} onChange={(t) => store.setLine(today, t)} label="¿Qué vale la pena recordar de hoy?" placeholder="¿Qué vale la pena recordar de hoy?" />
    {past.map((l) => <Text key={l.id} dim size={15}><Small style={{ color: c.label }}>{formatDay(l.day, { weekday: 'short', day: 'numeric' })}</Small> {l.text}</Text>)}</Panel>;
}

const ranked = ({ state, idx, today }: ReturnType<typeof useUi>) => state.goals.map((g) => ({ g, p: goalProgress(g, state.habits, idx, today) }));

function GoalsCard() {
  const list = ranked(useUi()).sort((a, b) => Number(a.p.done) - Number(b.p.done) || b.p.pct - a.p.pct).slice(0, 3);
  return <Panel title="Metas">{list.map(({ g, p }) => <View key={g.id} style={{ gap: 6 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Text bold size={15} style={{ flex: 1 }}>{g.name}</Text><Small>{p.pct}%</Small></View><Bar value={p.pct / 100} /></View>)}{!list.length && <Text dim>Elige hacia dónde vas en la pestaña Metas. Tus hábitos harán avanzar la meta.</Text>}</Panel>;
}
function Countdown() {
  const { c, ...ui } = useUi();
  const next = ranked({ c, ...ui }).filter((x) => !x.p.done && (x.p.daysLeft ?? -1) >= 0).sort((a, b) => a.p.daysLeft! - b.p.daysLeft!)[0];
  return <Panel title="Cuenta regresiva">{next ? <><Big>{next.p.daysLeft}<Big size={18} style={{ color: c.ink3, letterSpacing: 0 }}> {next.p.daysLeft === 1 ? 'día' : 'días'}</Big></Big><Text bold>{next.g.name}</Text><Small>{next.p.pct}% · {formatDay(next.g.due!, { day: 'numeric', month: 'long', year: 'numeric' })}</Small></> : <Text dim>Aquí verás los días que faltan para tu próxima meta con fecha.</Text>}</Panel>;
}

export function Home() {
  const router = useRouter();
  const { state, idx, today } = useUi();
  const wide = useWindowDimensions().width >= WIDE + 180;
  const active = state.habits.filter((h) => !h.archived), [day, setDay] = useState(today), { due, done } = dayProgress(active, idx, day, today);
  const fed = (id: string, W: (p: { h: Habit }) => ReactNode) => { const h = widgetHabit(id, state.habits); return h ? <W h={h} /> : null; };
  const part = (id: string): ReactNode => {
    switch (id) {
      case 'hero': return <Hero day={day} onPick={setDay} />;
      case 'quick': return <Panel title="Cuéntame tu día"><QuickForm /></Panel>;
      case 'goals': return <GoalsCard />;
      case 'routines': return <RoutinesCard />;
      case 'vision': return <VisionCard />;
      case 'countdown': return <Countdown />;
      case 'habits': return active.length ? <Panel title={day === today ? 'Hábitos de hoy' : capital(formatDay(day))} meta={`${done} de ${due.length}`}><DayList due={due} day={day} /></Panel> : <Empty />;
      case 'streaks': return <Streaks habits={active} />;
      case 'water': return fed(id, Water);
      case 'move': case 'calm': return fed(id, Move);
      case 'reading': return fed(id, Reading);
      case 'sleep': return <Sleep />;
      case 'checkin': return <CheckIn />;
      case 'mood': return <CheckIn energy={false} />;
      case 'line': return <OneLine />;
      case 'journal': return <JournalCard />;
      case 'map': return active.length ? <Panel title="Mapa de constancia" meta="12 meses"><YearMap habits={active} /></Panel> : null;
      default: return null;
    }
  };
  const col = (ids: string[]) => ids.map((id) => { const x = part(id); return x && <View key={id}>{x}</View>; });
  const strip = active.length > 0 && state.widgets && !shownWidgets(state.widgets).some((w) => w.id === 'hero') && <DayStrip day={day} onPick={setDay} />;
  const editor = <Pad label="Editar vista" onPress={() => router.push('/vista')} style={{ alignSelf: 'center', paddingHorizontal: 22 }} />;
  if (state.widgets) {
    const basis = { s: '30%', m: '48%', l: '100%' } as const;
    return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{strip}{shownWidgets(state.widgets).map((w) => { const x = part(w.id); return x && <View key={w.id} style={{ flexGrow: 1, flexShrink: 1, flexBasis: wide ? basis[w.size] : '100%' }}>{x}</View>; })}{!shownWidgets(state.widgets).length && <Text dim>Tu inicio está vacío. Agrega lo que quieras ver.</Text>}<View style={{ width: '100%' }}>{editor}</View></View>;
  }
  const left = ['habits'], right = ['water', 'mood', 'goals'];
  return <>{active.length > 0 && part('hero')}{wide ? <View style={{ flexDirection: 'row', gap: 16 }}><View style={{ flex: 1.15, gap: 16 }}>{col(left)}</View><View style={{ flex: 1, gap: 16 }}>{col(right)}</View></View> : <View style={{ gap: 16 }}>{col([...left, ...right])}</View>}{editor}</>;
}
