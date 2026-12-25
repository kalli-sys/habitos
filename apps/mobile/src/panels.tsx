import { useState, type ReactNode } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Activity, BookOpen, Check, ChevronDown, Droplet, Flame, Footprints, Hourglass, Moon, PenLine, Plus, Repeat2, Sparkles, Target, X } from 'lucide-react-native';
import {
  addDays, formatDay, formatNumber, goalProgress, habitsFor, isBinary, isMet, parseQuick, progressOn, ruleText, scheduleOn, streakOf, targetOn, valueOn, weekStart, widgetHabit,
  type Habit, type QuickItem,
} from '@habitos/core';
import { Glass, PctRing, YearMap } from './marks';
import { RoutinesCard } from './Routines';
import { Empty, WIDE } from './screens';
import { store } from './storage';
import { JournalCard } from './Journal';
import { VisionCard } from './Vision';
import { Bar, Big, Card, Mono, Pad, Panel, s, success, tap, Text, useUi } from './ui';

const units: Record<string, string> = { días: 'día', semanas: 'semana', meses: 'mes' };
export const streakText = (n: number, unit: string) => `${n} ${n === 1 ? units[unit] : unit}`;
export const MOODS = ['Muy mal', 'Mal', 'Neutral', 'Bien', 'Excelente'];
export const ENERGY = ['Vacía', 'Baja', 'Estable', 'Alta', 'Plena'];

function useLogging() {
  const { idx, today, toast } = useUi();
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

/** Fila de hábito: el círculo registra y el nombre abre el detalle. */
export function HabitRow({ h, note, side }: { h: Habit; note?: string; /** Sustituye la racha. */ side?: ReactNode }) {
  const { idx, today, c } = useUi();
  const router = useRouter();
  const log = useLogging();
  const met = isMet(h, idx, today), binary = isBinary(h.kind), ceiling = h.kind === 'limit' || h.kind === 'reduction', st = streakOf(h, idx, today);
  const detail = note ?? (binary ? ruleText(scheduleOn(h, today).rule) : `${formatNumber(valueOn(h, idx, today) ?? 0)}/${formatNumber(targetOn(h, today))} ${h.unit}`);
  return (
    <View style={[s.row, { minHeight: 60, paddingVertical: 4 }]}>
      {!note && <Pressable onPress={() => log(h)} accessibilityRole={binary ? 'checkbox' : 'button'} accessibilityState={binary ? { checked: met } : undefined}
        accessibilityLabel={binary ? `${h.name} completado` : ceiling ? `Registrar ${h.name}` : `Sumar ${h.step} ${h.unit} a ${h.name}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        {met ? <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.glow, alignItems: 'center', justifyContent: 'center' }}><Check size={17} strokeWidth={3} color={c.onAccent} /></View>
          : <PctRing size={36} value={progressOn(h, idx, today)} track={c.ink3}>{!binary && <Plus size={15} strokeWidth={2.6} color={c.ink2} />}</PctRing>}
      </Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={`${h.name}, ${detail}. Ver detalle`} onPress={() => router.push({ pathname: '/habito/[id]', params: { id: h.id } })} style={{ flex: 1, minHeight: 52, justifyContent: 'center' }}>
        <Text bold>{h.name}</Text><Mono>{detail}</Mono></Pressable>
      {side}
      {!note && !side && <Mono style={{ width: 30, textAlign: 'right' }}>{st.current > 0 ? `${st.current}${{ días: 'd', semanas: 's', meses: 'm' }[st.unit]}` : ''}</Mono>}
    </View>
  );
}

/** Los pendientes a la vista; lo ya hecho queda guardado hasta que se abra. */
export function DayList({ due }: { due: Habit[] }) {
  const { idx, today } = useUi();
  const wait = due.filter((h) => !isMet(h, idx, today)), done = due.filter((h) => isMet(h, idx, today));
  return <View>{wait.map((h) => <HabitRow key={h.id} h={h} />)}{!wait.length && <Text dim>{due.length ? 'Completaste todo lo de hoy.' : 'Hoy es día de descanso.'}</Text>}{done.length > 0 && <Fold label="Completados" count={done.length}>{done.map((h) => <HabitRow key={h.id} h={h} />)}</Fold>}</View>;
}
export function Fold({ label, count, children }: { label: string; count?: number; children: ReactNode }) {
  const { c } = useUi();
  const [open, setOpen] = useState(false);
  return <View><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={count === undefined ? label : `${label}, ${count}`} onPress={() => setOpen(!open)} style={[s.row, { minHeight: 48 }]}><Text dim size={15}>{label}</Text>{count !== undefined && <Mono>{count}</Mono>}<View style={{ flex: 1 }} /><ChevronDown size={18} color={c.ink2} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} /></Pressable>{open && children}</View>;
}

function Hero() {
  const { state, idx, today, c } = useUi();
  const due = habitsFor(state.habits.filter((h) => !h.archived), idx, today, today), wait = due.find((h) => !isMet(h, idx, today));
  const pct = due.length ? due.reduce((a, h) => a + progressOn(h, idx, today), 0) / due.length : 0;
  const hour = new Date().getHours();
  const hi = hour >= 5 && hour < 12 ? 'Buenos días' : hour >= 12 && hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const dark = state.settings.theme === 'dark';
  return (
    <Card style={{ backgroundColor: dark ? '#333A63' : '#DDE1FF', borderColor: 'transparent', gap: 18 }}>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <View><Mono style={{ color: c.ink }}>{formatDay(today, { weekday: 'long' })}</Mono>
          <Big accessibilityRole="header" size={66} style={{ color: dark ? '#D5DAFF' : '#3B479F' }}><Big size={66} style={{ color: dark ? c.pill : c.ink }}>{formatDay(today, { month: 'short' }).replace('.', '').toLocaleUpperCase('es')}</Big> {Number(today.slice(8))}</Big></View>
        <PctRing value={pct} color={dark ? c.pill : c.glow} track={dark ? '#555D92' : '#AEB6E8'}><Big size={32}>{Math.round(pct * 100)}%</Big><Mono size={11} style={{ color: c.ink }}>hoy</Mono></PctRing>
      </View>
      <Text><Text bold>{hi}{state.settings.name ? `, ${state.settings.name}` : ''}.</Text> {!due.length ? 'Agrega un hábito para empezar.' : wait ? `Sigue: ${wait.name.toLocaleLowerCase('es')}` : 'Completaste todo lo de hoy.'}</Text>
    </Card>
  );
}

function QuickLog() {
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
    success(); setItems(null); setText(''); setOpen(false);
    toast(`${good.length} ${good.length === 1 ? 'registro guardado' : 'registros guardados'}`, () => store.replace(before));
  }
  return (
    <Panel title="Cuéntame tu día" icon={Sparkles} meta={open ? 'una idea por línea' : undefined}>
      {items ? <>{items.map((i, n) => { const [a, b] = show(i); return <View key={n} style={[s.row, { minHeight: 46 }]}><Text bold dim={i.type === 'unknown'} style={{ flex: 1 }}>{a}</Text><Mono style={{ color: c.label }}>{b}</Mono>
        <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${a}`} hitSlop={10} onPress={() => { const l = items.filter((_, x) => x !== n); setItems(l.length ? l : null); }}><X size={18} color={c.ink2} /></Pressable></View>; })}
        <View style={s.row}><Pad lit label={`Guardar ${good.length || ''}`.trim()} disabled={!good.length} onPress={save} style={{ paddingHorizontal: 20 }} /><Pad label="Corregir" onPress={() => setItems(null)} style={{ paddingHorizontal: 20 }} /></View></>
      : <><Area value={text} onChange={setText} label="Cuéntame tu día" onFocus={() => setOpen(true)} small={!open} placeholder={open ? 'leí 20 páginas\ntomé dos vasos de agua' : 'Escribe lo que hiciste hoy'} />
        {open && <Pad lit label="Ordenar" disabled={!text.trim()} onPress={() => setItems(parseQuick(text, state.habits, today))} style={{ alignSelf: 'flex-end', paddingHorizontal: 20 }} />}</>}
    </Panel>
  );
}

function Area({ value, onChange, label, placeholder, small, onFocus }: { small?: boolean; onFocus?: () => void; value: string; onChange: (t: string) => void; label: string; placeholder: string }) {
  const { c } = useUi();
  return <TextInput multiline onFocus={onFocus} accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={c.ink3} value={value} maxLength={2000} onChangeText={onChange}
    style={{ height: small ? 50 : undefined, minHeight: small ? 50 : 78, textAlignVertical: 'top', borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, color: c.ink, padding: 14, fontSize: 16 }} />;
}

export function Water({ h }: { h: Habit }) {
  const { idx, today, c } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), glasses = h.unit === 'ml' && h.step === 250, n = Math.max(1, Math.round(t / h.step));
  return (
    <Panel title="Agua" icon={Droplet} meta={glasses ? `${formatNumber(v / 1000)} de ${formatNumber(t / 1000)} L` : undefined}>
      <View style={[s.row, { gap: 18 }]}><Glass value={v / t} /><View style={{ gap: 9, flex: 1 }}>
        <Big>{glasses ? formatNumber(v / 250) : formatNumber(v)}<Big size={22} style={{ color: c.ink2 }}> /{glasses ? n : `${formatNumber(t)} ${h.unit}`}</Big></Big>
        {n <= 14 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ width: 9, height: 12, borderRadius: 5, backgroundColor: v >= (i + 1) * h.step ? c.glow : c.track }} />)}</View>}
        <View style={s.row}><Pad label="−" name={`Restar ${h.step} ${h.unit}`} disabled={!v} onPress={() => log(h, -h.step)} /><Pad lit label="+" name={`Sumar ${h.step} ${h.unit}`} onPress={() => log(h)} /></View></View></View>
    </Panel>
  );
}

export function Sleep() {
  const { state, today, c } = useUi();
  const by = new Map(state.sleep.map((x) => [x.day, x.hours])), days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const known = days.flatMap((d) => by.get(d) ?? []), avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0, v = by.get(today), max = Math.max(9, ...known);
  const set = (n: number) => { tap(); store.setSleep(today, n); };
  return (
    <Panel title="Sueño" icon={Moon} meta={avg ? `promedio ${formatNumber(avg)} h` : 'última noche'}>
      <View style={[s.row, { justifyContent: 'space-between' }]}><Big>{v === undefined ? '–' : formatNumber(v)}<Big size={22} style={{ color: c.ink2 }}> h</Big></Big>
        <View style={s.row}><Pad label="−" name="Media hora menos" disabled={!v} onPress={() => set((v ?? 0) - 0.5)} /><Pad lit label="+" name="Media hora más" onPress={() => set(v === undefined ? Math.round((avg || 7.5) * 2) / 2 : v + 0.5)} /></View></View>
      <View style={{ flexDirection: 'row', gap: 9 }}>{days.map((d) => <View key={d} accessible accessibilityLabel={`${formatDay(d, { weekday: 'long' })}: ${by.has(d) ? `${formatNumber(by.get(d)!)} horas` : 'sin registro'}`} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
        <View style={{ height: 80, width: '100%', maxWidth: 40, justifyContent: 'flex-end' }}><View style={{ height: Math.max(3, ((by.get(d) ?? 0) / max) * 80), borderRadius: 7, backgroundColor: d === today ? c.glow2 : `${c.pill}78` }} /></View>
        <Mono size={11}>{formatDay(d, { weekday: 'narrow' })}</Mono></View>)}</View>
    </Panel>
  );
}

export function Move({ h }: { h: Habit }) {
  const { idx, today } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), a = h.step, b = h.step * 2;
  return (
    <Panel title={h.name} icon={Footprints} meta={`meta ${formatNumber(t)} ${h.unit}`}>
      <View style={[s.row, { gap: 16 }]}><PctRing value={v / t}><Big size={34}>{formatNumber(v)}</Big><Mono size={11}>{h.unit}</Mono></PctRing>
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
    <Panel title={h.name} icon={BookOpen} meta="hoy">
      <Big>{formatNumber(v)}<Big size={22} style={{ color: c.ink2 }}> / {formatNumber(t)} {h.unit}</Big></Big><Bar value={v / t} />
      <Mono>{v >= t ? 'objetivo cumplido' : `faltan ${formatNumber(t - v)}`} · {formatNumber(week)} esta semana</Mono>
      <View style={{ flexDirection: 'row', gap: 6 }}>{[...new Set([-h.step, -1, 1, h.step])].map((n) => <Pad key={n} style={{ flex: 1 }} lit={n > 0} label={`${n > 0 ? '+' : '−'}${formatNumber(Math.abs(n))}`} disabled={n < 0 && !v} onPress={() => log(h, n)} />)}</View>
    </Panel>
  );
}

export function CheckIn() {
  const { state, today, c } = useUi();
  const now = state.checkins.find((x) => x.day === today);
  const scale = (k: 'mood' | 'energy', title: string, names: string[]) => (
    <View style={{ gap: 7 }}><Mono>{title}</Mono><View style={{ flexDirection: 'row', gap: 6 }}>{names.map((n, i) => { const on = now?.[k] === i + 1; return (
      <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${title}: ${n}`} accessibilityState={{ selected: on }} onPress={() => { tap(); store.setCheckin(today, { [k]: on ? undefined : i + 1 }); }}
        style={{ flex: 1, minHeight: 58, borderRadius: 13, borderWidth: 1, borderColor: on ? c.glow : c.line, backgroundColor: on ? c.glow : c.raised, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 2, height: 15, alignItems: 'flex-end' }}>{[0, 1, 2, 3, 4].map((j) => <View key={j} style={{ width: 3.5, height: j <= i ? 3 + j * 2.8 : 2.4, borderRadius: 1.5, backgroundColor: on ? c.onAccent : c.ink3 }} />)}</View>
        <Text size={11} numberOfLines={1} adjustsFontSizeToFit style={{ color: on ? c.onAccent : c.ink2 }}>{n}</Text></Pressable>); })}</View></View>
  );
  return <Panel title="Cómo estás" icon={Activity}>{scale('mood', 'Ánimo', MOODS)}{scale('energy', 'Energía', ENERGY)}</Panel>;
}

const MARKS = [3, 7, 14, 21, 30, 60, 100, 180, 365, 730, 1095];
function Streaks({ habits }: { habits: Habit[] }) {
  const { idx, today } = useUi();
  const list = habits.map((h) => ({ h, st: streakOf(h, idx, today) })).filter((x) => x.st.best > 0).sort((a, b) => b.st.current - a.st.current).slice(0, 4);
  return (
    <Panel title="Rachas" icon={Flame} meta="seguidos">{list.length ? list.map(({ h, st }) => { const next = MARKS.find((m) => m > st.current) ?? st.current + 365; return (
      <View key={h.id} style={[s.row, { gap: 14 }]}><View style={{ width: 54, alignItems: 'center' }}><Big size={34}>{st.current}</Big><Mono size={10.5}>{streakText(st.current, st.unit).split(' ')[1]}</Mono></View>
        <View style={{ flex: 1, gap: 5 }}><Text bold>{h.name}</Text><Mono>{next - st.current} para llegar a {next} · mejor {st.best}</Mono><Bar value={st.current / next} /></View></View>); }) : <Text dim>Tu primera racha empieza con el siguiente registro.</Text>}</Panel>
  );
}

export function OneLine() {
  const { state, today, c } = useUi();
  const text = state.entries.find((l) => l.line && l.day === today)?.text ?? '', past = state.entries.filter((l) => l.line && l.day < today).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 3);
  return <Panel title="Una línea al día" icon={PenLine} meta={text ? 'guardada' : undefined}><Area value={text} onChange={(t) => store.setLine(today, t)} label="¿Qué vale la pena recordar de hoy?" placeholder="¿Qué vale la pena recordar de hoy?" />
    {past.map((l) => <Text key={l.id} dim size={15}><Mono style={{ color: c.label }}>{formatDay(l.day, { weekday: 'short', day: 'numeric' })}</Mono> {l.text}</Text>)}</Panel>;
}

const ranked = ({ state, idx, today }: ReturnType<typeof useUi>) => state.goals.map((g) => ({ g, p: goalProgress(g, state.habits, idx, today) }));

function GoalsCard() {
  const list = ranked(useUi()).sort((a, b) => Number(a.p.done) - Number(b.p.done) || b.p.pct - a.p.pct).slice(0, 3);
  return <Panel title="Metas" icon={Target}>{list.map(({ g, p }) => <View key={g.id} style={{ gap: 6 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Text bold size={15} style={{ flex: 1 }}>{g.name}</Text><Mono>{p.pct}%</Mono></View><Bar value={p.pct / 100} /></View>)}{!list.length && <Text dim>Elige hacia dónde vas en la pestaña Metas. Tus hábitos harán avanzar la meta.</Text>}</Panel>;
}
function Countdown() {
  const { c, ...ui } = useUi();
  const next = ranked({ c, ...ui }).filter((x) => !x.p.done && (x.p.daysLeft ?? -1) >= 0).sort((a, b) => a.p.daysLeft! - b.p.daysLeft!)[0];
  return <Panel title="Cuenta regresiva" icon={Hourglass}>{next ? <><Big>{next.p.daysLeft}<Big size={22} style={{ color: c.ink2 }}> {next.p.daysLeft === 1 ? 'día' : 'días'}</Big></Big><Text bold>{next.g.name}</Text><Mono>{next.p.pct}% · {formatDay(next.g.due!, { day: 'numeric', month: 'long', year: 'numeric' })}</Mono></> : <Text dim>Aquí verás los días que faltan para tu próxima meta con fecha.</Text>}</Panel>;
}

export function Home() {
  const { state, idx, today } = useUi();
  const wide = useWindowDimensions().width >= WIDE + 180;
  const active = state.habits.filter((h) => !h.archived), due = habitsFor(active, idx, today, today);
  const fed = (id: string, W: (p: { h: Habit }) => ReactNode) => { const h = widgetHabit(id, state.habits); return h ? <W h={h} /> : null; };
  const part = (id: string): ReactNode => {
    switch (id) {
      case 'hero': return <Hero />;
      case 'quick': return <QuickLog />;
      case 'goals': return <GoalsCard />;
      case 'routines': return <RoutinesCard />;
      case 'vision': return <VisionCard />;
      case 'countdown': return <Countdown />;
      case 'habits': return active.length ? <Panel title="Hábitos" icon={Repeat2} meta={`${due.filter((h) => isMet(h, idx, today)).length}/${due.length} hoy`}><DayList due={due} /></Panel> : <Empty />;
      case 'streaks': return <Streaks habits={active} />;
      case 'water': return fed(id, Water);
      case 'move': case 'calm': return fed(id, Move);
      case 'reading': return fed(id, Reading);
      case 'sleep': return <Sleep />;
      case 'checkin': return <CheckIn />;
      case 'line': return <OneLine />;
      case 'journal': return <JournalCard />;
      case 'map': return active.length ? <Panel title="Mapa de constancia" icon={Activity} meta="12 meses"><YearMap habits={active} /></Panel> : null;
      default: return null;
    }
  };
  const col = (ids: string[]) => ids.map((id) => { const x = part(id); return x && <View key={id}>{x}</View>; });
  if (state.widgets) {
    const basis = { s: '30%', m: '48%', l: '100%' } as const;
    return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{state.widgets.map((w) => { const x = part(w.id); return x && <View key={w.id} style={{ flexGrow: 1, flexShrink: 1, flexBasis: wide ? basis[w.size] : '100%' }}>{x}</View>; })}{!state.widgets.length && <Text dim>Tu inicio está vacío. Elige qué mostrar en Widgets.</Text>}</View>;
  }
  const left = ['hero', 'habits'], right = ['quick', 'water', 'goals'];
  return wide ? <View style={{ flexDirection: 'row', gap: 16 }}><View style={{ flex: 1.15, gap: 16 }}>{col(left)}</View><View style={{ flex: 1, gap: 16 }}>{col(right)}</View></View> : <View style={{ gap: 16 }}>{col([...left, ...right])}</View>;
}
