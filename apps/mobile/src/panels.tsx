import { useState, type ReactNode } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Angry, Frown, Laugh, Meh, Smile, Check, ChevronDown, Flame, Plus, X } from 'lucide-react-native';
import {
  activeDayStreak, addDays, amountText, dayProgress, formatDay, formatNumber, goalProgress, inGlasses, isBinary, isMet, parseQuick, progressOn, ruleText, scheduleOn, stepText, streakOf, targetOn, valueOn, weekStart, widgetHabit,
  type Habit, type QuickItem,
} from '@habitos/core';
import { PctRing, YearMap } from './marks';
import { RoutinesCard } from './Routines';
import { Empty, WIDE } from './screens';
import { store } from './storage';
import { JournalCard } from './Journal';
import { VisionCard } from './Vision';
import { Bar, Big, Card, Small, Pad, Panel, s, success, tap, Text, Tile, Title, useUi } from './ui';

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
  const { idx, today: now, c, area, state } = useUi(), today = day ?? now;
  const router = useRouter();
  const log = useLogging(day);
  const met = isMet(h, idx, today), binary = isBinary(h.kind), ceiling = h.kind === 'limit' || h.kind === 'reduction', st = streakOf(h, idx, now);
  const detail = note ?? (binary ? ruleText(scheduleOn(h, today).rule) : amountText(h, valueOn(h, idx, today) ?? 0, targetOn(h, today)));
  const flame = state.settings.theme === 'dark' ? c.pill : '#7A6200', open = () => router.push({ pathname: '/habito/[id]', params: { id: h.id } });
  return (
    <View style={[s.row, { minHeight: 72, gap: 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${h.name}, ${detail}. Ver detalle`} onPress={open} style={{ flex: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 13 }}>
        <Tile h={h} />
        <View style={{ flex: 1, gap: 3 }}><Text bold dim={met && !note} style={{ fontSize: 17 }}>{h.name}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}><Small>{detail}</Small>{!note && !side && st.current > 1 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Flame size={14} color={flame} /><Small style={{ color: flame, fontWeight: '600' }}>{streakText(st.current, st.unit)}</Small></View>}</View>
          {!note && !binary && !ceiling && !met && <View style={{ marginTop: 3, maxWidth: 260 }}><Bar value={progressOn(h, idx, today)} color={area(h.area)} height={5} /></View>}</View></Pressable>
      {side}
      {!note && <Pressable onPress={() => (met && !binary ? open() : log(h))} accessibilityRole={binary ? 'checkbox' : 'button'} accessibilityState={binary ? { checked: met } : undefined}
        accessibilityLabel={binary ? `${h.name} completado` : met ? `${h.name} completado. Cambiar cantidad` : ceiling ? `Registrar ${h.name}` : `Sumar ${formatNumber(h.step)} ${h.unit} a ${h.name}`}
        style={({ pressed }) => [{ minWidth: binary || met ? 48 : 62, height: 48, borderRadius: 24, paddingHorizontal: binary || met ? 0 : 12, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.93 : 1 }], backgroundColor: met ? c.glow : binary ? 'transparent' : c.raised, borderWidth: binary && !met ? 2 : 0, borderColor: c.ink3 }]}>
        {met ? <Check size={22} strokeWidth={3} color={c.onAccent} /> : binary ? null : ceiling ? <Plus size={20} strokeWidth={2.6} color={c.ink} /> : <Text bold>{stepText(h)}</Text>}</Pressable>}
    </View>
  );
}

/** Primero lo pendiente y después lo hecho, siempre a la vista. */
export function DayList({ due, day }: { due: Habit[]; day?: string }) {
  const { idx, today } = useUi(), on = day ?? today;
  const list = [...due.filter((h) => !isMet(h, idx, on)), ...due.filter((h) => isMet(h, idx, on))];
  return <View>{list.map((h) => <HabitRow key={h.id} h={h} day={day} />)}{!list.length && <Text dim>Día de descanso.</Text>}</View>;
}
/** Los últimos siete días. Elegir uno muestra sus hábitos para revisarlos o marcarlos. */
export function DayStrip({ day, onPick }: { day: string; onPick: (d: string) => void }) {
  const { state, idx, today, c } = useUi();
  return (
    <View style={{ flexDirection: 'row', width: '100%', maxWidth: 560 }}>{Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => { const { pct } = dayProgress(state.habits, idx, d, today), on = d === day; return (
      <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${d === today ? 'Hoy, ' : ''}${formatDay(d)}, ${pct} por ciento`} onPress={() => { tap(); onPick(d); }}
        style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 18, borderWidth: 1.5, borderColor: on ? (state.settings.theme === 'dark' ? c.pill : c.glow) : 'transparent', backgroundColor: on ? c.card : 'transparent' }}>
        <Small size={13} maxFontSizeMultiplier={1.3} style={on && { color: c.ink, fontWeight: '600' }}>{d === today ? 'Hoy' : capital(formatDay(d, { weekday: 'short' }).replace('.', ''))}</Small>
        <PctRing size={38} value={pct / 100}><Text bold size={15} maxFontSizeMultiplier={1.2}>{Number(d.slice(8))}</Text></PctRing></Pressable>); })}</View>
  );
}
export const capital = (t: string) => t.charAt(0).toLocaleUpperCase('es') + t.slice(1);
export function Fold({ label, count, children }: { label: string; count?: number; children: ReactNode }) {
  const { c } = useUi();
  const [open, setOpen] = useState(false);
  return <View><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={count === undefined ? label : `${label}, ${count}`} onPress={() => setOpen(!open)} style={[s.row, { minHeight: 48 }]}><Text dim size={15}>{label}</Text>{count !== undefined && <Small>{count}</Small>}<View style={{ flex: 1 }} /><ChevronDown size={18} color={c.ink2} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} /></Pressable>{open && children}</View>;
}

function Hero({ day }: { day: string }) {
  const { state, idx, today, c } = useUi();
  const { due, done, pct } = dayProgress(state.habits, idx, day, today), wait = due.find((h) => !isMet(h, idx, day)), run = activeDayStreak(state.habits.filter((h) => !h.archived), idx, today).current;
  const dark = state.settings.theme === 'dark', near = day === today ? 'hoy' : formatDay(day, { weekday: 'long' });
  return (
    <Card style={{ backgroundColor: dark ? '#3D4469' : '#DDE1FF', borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', gap: 20 }}>
      <PctRing size={104} value={pct / 100} color={dark ? c.pill : c.glow} track={dark ? '#6A7096' : '#AEB6E8'}><Big size={32}>{pct}%</Big></PctRing>
      <View style={{ flex: 1, gap: 4 }}><Title size={21}>{!due.length ? (state.habits.length ? 'Día de descanso' : 'Tu día empieza aquí') : wait ? `${done} de ${due.length} hábitos ${near}` : day === today ? 'Completaste tu día' : 'Día completo'}</Title>
        <Text>{wait ? `Sigue: ${wait.name.toLocaleLowerCase('es')}` : state.habits.length ? 'Disfruta lo que sigue.' : 'Agrega tu primer hábito.'}</Text>
        {run > 1 && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}><Flame size={16} color={dark ? c.pill : c.ink} /><Text bold style={{ color: dark ? c.pill : c.ink }}>{run} días seguidos</Text></View>}</View>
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
    if (i.type === 'sleep') return ['Sueño', `${formatNumber(i.hours)} h${when}`];
    return i.type === 'mood' ? ['Ánimo', `${MOODS[i.mood - 1]}${when}`] : [i.text, 'no lo reconocí'];
  };
  function save() {
    const before = store.getState();
    for (const i of good) {
      if (i.type === 'habit') { if (isBinary(i.habit.kind)) store.toggle(i.habit, i.day, true); else store.addLog(i.habit.id, i.day, i.value); }
      else if (i.type === 'sleep') store.setSleep(i.day, i.hours);
      else if (i.type === 'mood') store.setCheckin(i.day, { mood: i.mood });
    }
    success(); setItems(null); setText(''); setOpen(false); onSaved?.();
    toast(`${good.length} ${good.length === 1 ? 'registro guardado' : 'registros guardados'}`, () => store.replace(before));
  }
  return (
    <View style={{ gap: 12 }}>
      {items ? <>{items.map((i, n) => { const [a, b] = show(i); return <View key={n} style={[s.row, { minHeight: 46 }]}><Text bold dim={i.type === 'unknown'} style={{ flex: 1 }}>{a}</Text><Small style={{ color: c.label }}>{b}</Small>
        <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${a}`} hitSlop={10} onPress={() => { const l = items.filter((_, x) => x !== n); setItems(l.length ? l : null); }}><X size={18} color={c.ink2} /></Pressable></View>; })}
        <View style={s.row}><Pad lit label={`Guardar ${good.length || ''}`.trim()} disabled={!good.length} onPress={save} style={{ paddingHorizontal: 20 }} /><Pad label="Corregir" onPress={() => setItems(null)} style={{ paddingHorizontal: 20 }} /></View></>
      : <><Area value={text} onChange={setText} label="Cuéntame tu día" onFocus={() => setOpen(true)} small={!open} placeholder={open ? 'leí 20 páginas\ntomé dos vasos de agua' : 'Escribe lo que hiciste hoy'} />
        {open && <Pad lit label="Ordenar" disabled={!text.trim()} onPress={() => setItems(parseQuick(text, state.habits, today))} style={{ alignSelf: 'flex-end', paddingHorizontal: 20 }} />}</>}
    </View>
  );
}

function Area({ value, onChange, label, placeholder, small, onFocus }: { small?: boolean; onFocus?: () => void; value: string; onChange: (t: string) => void; label: string; placeholder: string }) {
  const { c } = useUi();
  return <TextInput multiline onFocus={onFocus} accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={c.ink3} value={value} maxLength={2000} onChangeText={onChange}
    style={{ height: small ? 50 : undefined, minHeight: small ? 50 : 78, textAlignVertical: 'top', borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, color: c.ink, padding: 14, fontSize: 16 }} />;
}

/** Cada vaso se toca para llenarlo; tocar el último lleno lo vacía. */
export function Water({ h }: { h: Habit }) {
  const { idx, today, c } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), glasses = inGlasses(h), n = Math.max(1, Math.round(t / h.step)), full = Math.floor(v / h.step + 0.001), left = Math.max(0, n - full);
  const fill = (i: number) => { tap(); store.setDay(h.id, today, full === i + 1 ? (i ? i * h.step : null) : (i + 1) * h.step); };
  return (
    <Panel title="Agua">
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}><Big>{glasses ? formatNumber(v / 250) : formatNumber(v)}</Big><Text dim style={{ flex: 1 }}>de {glasses ? `${n} vasos` : `${formatNumber(t)} ${h.unit}`}</Text><Text bold>{!left ? 'Listo por hoy' : glasses ? (left === 1 ? 'Te falta 1' : `Te faltan ${left}`) : ''}</Text></View>
      {n <= 12 ? <View style={{ flexDirection: 'row', gap: 6 }}>{Array.from({ length: n }, (_, i) => <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: i < full }} accessibilityLabel={glasses ? `Vaso ${i + 1}` : `${formatNumber((i + 1) * h.step)} ${h.unit}`} onPress={() => fill(i)}
        style={{ flex: 1, height: 54, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, backgroundColor: i < full ? c.glow : c.track }} />)}</View>
        : <><Bar value={v / t} /><View style={s.row}><Pad label="−" name={`Restar ${h.step} ${h.unit}`} disabled={!v} onPress={() => log(h, -h.step)} /><Pad lit label="+" name={`Sumar ${h.step} ${h.unit}`} onPress={() => log(h)} /></View></>}
    </Panel>
  );
}

export function Sleep() {
  const { state, today, c } = useUi();
  const by = new Map(state.sleep.map((x) => [x.day, x.hours])), days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const known = days.flatMap((d) => by.get(d) ?? []), avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0, v = by.get(today), max = Math.max(9, ...known);
  const set = (n: number) => { tap(); store.setSleep(today, n); };
  return (
    <Panel title="Sueño" meta={avg ? `promedio ${formatNumber(avg)} h` : 'última noche'}>
      <View style={[s.row, { justifyContent: 'space-between' }]}><Big>{v === undefined ? '–' : formatNumber(v)}<Big size={22} style={{ color: c.ink2 }}> h</Big></Big>
        <View style={s.row}><Pad label="−" name="Media hora menos" disabled={!v} onPress={() => set((v ?? 0) - 0.5)} /><Pad lit label="+" name="Media hora más" onPress={() => set(v === undefined ? Math.round((avg || 7.5) * 2) / 2 : v + 0.5)} /></View></View>
      <View style={{ flexDirection: 'row', gap: 9 }}>{days.map((d) => <View key={d} accessible accessibilityLabel={`${formatDay(d, { weekday: 'long' })}: ${by.has(d) ? `${formatNumber(by.get(d)!)} horas` : 'sin registro'}`} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
        <View style={{ height: 80, width: '100%', maxWidth: 40, justifyContent: 'flex-end' }}><View style={{ height: Math.max(3, ((by.get(d) ?? 0) / max) * 80), borderRadius: 7, backgroundColor: d === today ? c.glow2 : `${c.pill}78` }} /></View>
        <Small size={11}>{formatDay(d, { weekday: 'narrow' })}</Small></View>)}</View>
    </Panel>
  );
}

export function Move({ h }: { h: Habit }) {
  const { idx, today } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), a = h.step, b = h.step * 2;
  return (
    <Panel title={h.name} meta={`meta ${formatNumber(t)} ${h.unit}`}>
      <View style={[s.row, { gap: 16 }]}><PctRing value={v / t}><Big size={34}>{formatNumber(v)}</Big><Small size={11}>{h.unit}</Small></PctRing>
        <View style={{ flex: 1, gap: 8 }}><Pad lit label={`+${formatNumber(b)}`} onPress={() => log(h, b)} /><Pad label={`+${formatNumber(a)}`} onPress={() => log(h, a)} />
          <View style={{ flexDirection: 'row', gap: 8 }}><Pad style={{ flex: 1 }} label={`−${formatNumber(b)}`} disabled={!v} onPress={() => log(h, -b)} /><Pad style={{ flex: 1 }} label={`−${formatNumber(a)}`} disabled={!v} onPress={() => log(h, -a)} /></View></View></View>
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
      <Big>{formatNumber(v)}<Big size={22} style={{ color: c.ink2 }}> / {formatNumber(t)} {h.unit}</Big></Big><Bar value={v / t} />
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
      <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.pill : c.raised }}><I size={26} strokeWidth={1.8} color={on ? c.onPill : c.ink2} /></View>
      <Small size={12.5} numberOfLines={1} adjustsFontSizeToFit style={on && { color: c.ink, fontWeight: '600' }}>{n}</Small></Pressable>); })}</View>;
}
export function CheckIn({ energy = true }: { energy?: boolean }) {
  const { state, today, c } = useUi();
  const e = state.checkins.find((x) => x.day === today)?.energy;
  return <Panel title="¿Cómo te sientes?"><MoodPicker />{energy && <View style={{ gap: 8, marginTop: 8 }}><Small>Energía</Small><View style={{ flexDirection: 'row', gap: 6 }}>{ENERGY.map((n, i) => { const on = e === i + 1; return (
    <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Energía: ${n}`} accessibilityState={{ selected: on }} onPress={() => { tap(); store.setCheckin(today, { energy: on ? undefined : i + 1 }); }} style={{ flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.glow : c.raised }}>
      <Text size={13} numberOfLines={1} adjustsFontSizeToFit style={{ color: on ? c.onAccent : c.ink2 }}>{n}</Text></Pressable>); })}</View></View>}</Panel>;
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
  const text = state.entries.find((l) => l.line && l.day === today)?.text ?? '', past = state.entries.filter((l) => l.line && l.day < today).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 3);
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
  return <Panel title="Cuenta regresiva">{next ? <><Big>{next.p.daysLeft}<Big size={22} style={{ color: c.ink2 }}> {next.p.daysLeft === 1 ? 'día' : 'días'}</Big></Big><Text bold>{next.g.name}</Text><Small>{next.p.pct}% · {formatDay(next.g.due!, { day: 'numeric', month: 'long', year: 'numeric' })}</Small></> : <Text dim>Aquí verás los días que faltan para tu próxima meta con fecha.</Text>}</Panel>;
}

export function Home() {
  const { state, idx, today } = useUi();
  const wide = useWindowDimensions().width >= WIDE + 180;
  const active = state.habits.filter((h) => !h.archived), [day, setDay] = useState(today), { due, done } = dayProgress(active, idx, day, today);
  const fed = (id: string, W: (p: { h: Habit }) => ReactNode) => { const h = widgetHabit(id, state.habits); return h ? <W h={h} /> : null; };
  const part = (id: string): ReactNode => {
    switch (id) {
      case 'hero': return <Hero day={day} />;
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
  const strip = active.length > 0 && <DayStrip day={day} onPick={setDay} />;
  if (state.widgets) {
    const basis = { s: '30%', m: '48%', l: '100%' } as const;
    return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{strip}{state.widgets.map((w) => { const x = part(w.id); return x && <View key={w.id} style={{ flexGrow: 1, flexShrink: 1, flexBasis: wide ? basis[w.size] : '100%' }}>{x}</View>; })}{!state.widgets.length && <Text dim>Tu inicio está vacío. Elige qué mostrar en Widgets.</Text>}</View>;
  }
  const left = ['hero', 'habits'], right = ['water', 'mood', 'goals'];
  return <>{strip}{wide ? <View style={{ flexDirection: 'row', gap: 16 }}><View style={{ flex: 1.15, gap: 16 }}>{col(left)}</View><View style={{ flex: 1, gap: 16 }}>{col(right)}</View></View> : <View style={{ gap: 16 }}>{col([...left, ...right])}</View>}</>;
}
