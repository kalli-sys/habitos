import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowDown, ArrowUp, Pencil, Plus, Repeat2, Timer as TimerIcon, X, type LucideIcon } from 'lucide-react-native';
import { areaNames, canTime, clockText, DEFAULT_WIDGETS, logTimer, moveItem, routineToday, sizeNames, timeText, undoDay, widgetHabit, WIDGETS, type Routine, type WidgetSize } from '@habitos/core';
import { PctRing } from './marks';
import { Fold, HabitRow } from './panels';
import { Empty } from './screens';
import { store } from './storage';
import { Bar, Big, Card, Mono, Pad, Panel, s, success, tap, Text, useUi } from './ui';

export const ordered = (list: Routine[]) => [...list].sort((a, b) => (a.at ?? '99').localeCompare(b.at ?? '99'));

export function IconButton({ icon: I, label, ...p }: { icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} {...p} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', opacity: p.disabled ? 0.3 : 1 }}><I size={18} color={c.ink2} /></Pressable>;
}

export function Routines() {
  const { state, idx, today, c, startTimer } = useUi();
  const router = useRouter();
  const create = () => router.push('/rutina');
  if (!state.habits.some((h) => !h.archived)) return <Empty />;
  if (!state.routines.length) return <Card style={{ alignItems: 'center', paddingVertical: 40 }}><Big size={30}>JUNTA TUS HÁBITOS</Big><Text dim style={{ textAlign: 'center' }}>Pon varios en orden, con su horario, y síguelos uno por uno. Lo que marques aquí cuenta también en cada hábito.</Text><Pad lit label="Crear una rutina" onPress={create} style={{ paddingHorizontal: 22 }} /></Card>;
  return (
    <>
      {ordered(state.routines).map((r) => { const t = routineToday(r, state.habits, idx, today); return (
        <Card key={r.id}><View style={[s.row, { gap: 14 }]}><PctRing size={72} value={(t.pct ?? 0) / 100}><Big size={22}>{t.pct === null ? '–' : `${t.pct}%`}</Big></PctRing>
          <View style={{ flex: 1, gap: 3 }}><Big size={26}>{r.name.toLocaleUpperCase('es')}</Big><Mono>{[r.at && timeText(r.at), t.due.length ? `${t.done} de ${t.due.length} hoy` : 'hoy descansa'].filter(Boolean).join(' · ')}</Mono></View>
          <IconButton icon={Pencil} label={`Editar ${r.name}`} onPress={() => router.push({ pathname: '/rutina', params: { id: r.id } })} /></View>
          {t.due.length > 0 && <Fold label="Ver hábitos">{t.due.map((h) => { const m = r.items.find((i) => i.habitId === h.id)?.minutes; return <HabitRow key={h.id} h={h} side={m && canTime(h) ? <Pressable accessibilityRole="button" accessibilityLabel={`Iniciar temporizador de ${m} minutos para ${h.name}`} onPress={() => { tap(); startTimer(h.id, m); }} style={[s.row, { minHeight: 44, paddingHorizontal: 13, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, gap: 6 }]}><TimerIcon size={15} color={c.ink} /><Text size={14}>{m} min</Text></Pressable> : undefined} />; })}</Fold>}
        </Card>); })}
      <Pad lit label="Nueva rutina" onPress={create} />
    </>
  );
}

export function RoutinesCard() {
  const { state, idx, today } = useUi();
  return <Panel title="Rutinas" icon={Repeat2}>{ordered(state.routines).map((r) => { const t = routineToday(r, state.habits, idx, today); return <View key={r.id} style={{ gap: 6 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Text bold size={15}>{r.name}</Text><Mono>{t.due.length ? `${t.done}/${t.due.length}` : 'descanso'}</Mono></View><Bar value={(t.pct ?? 0) / 100} /></View>; })}{!state.routines.length && <Text dim>Crea tu primera rutina en Hábitos, dentro de Rutinas.</Text>}</Panel>;
}

/** Guarda la hora de término, así que no se atrasa si el teléfono se bloquea: al volver, registra lo que terminó. */
export function TimerBar() {
  const { timer, stopTimer, state, idx, today, toast, c } = useUi();
  const [now, setNow] = useState(Date.now);
  const fired = useRef(0);
  const h = state.habits.find((x) => x.id === timer?.habitId), left = timer ? timer.endsAt - now : 0;
  useEffect(() => { if (!timer) return; setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [timer]);
  useEffect(() => {
    if (!timer || Date.now() < timer.endsAt || fired.current === timer.endsAt) return;
    fired.current = timer.endsAt;
    if (h) { const undo = undoDay(store, h, idx, today); logTimer(store, h, idx, today, timer.minutes); success(); toast(`${h.name}: ${timer.minutes} min registrados`, undo); }
    stopTimer();
  });
  if (!timer || !h) return null;
  return <View accessibilityRole="timer" accessibilityLabel={`Temporizador de ${h.name}`} style={[s.row, { width: '100%', maxWidth: 420, padding: 8, paddingLeft: 12, borderRadius: 34, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised }]}><PctRing size={44} value={Math.max(0, left) / (timer.minutes * 60_000)}><TimerIcon size={16} color={c.glow} /></PctRing><View style={{ flex: 1 }}><Text bold size={15}>{h.name}</Text><Mono size={11}>se registra al terminar</Mono></View><Big size={28}>{clockText(left)}</Big><IconButton icon={X} label="Cancelar temporizador" onPress={stopTimer} /></View>;
}

export function Widgets() {
  const { state, c, toast } = useUi();
  const list = (state.widgets ?? DEFAULT_WIDGETS).filter((w) => WIDGETS.some((x) => x.id === w.id)), set = store.setWidgets;
  const free = WIDGETS.filter((w) => !list.some((x) => x.id === w.id));
  const note = (id: string) => { const w = WIDGETS.find((x) => x.id === id)!; return w.needs && !widgetHabit(id, state.habits) ? `Aparecerá cuando tengas un hábito con cantidad en ${areaNames[w.needs]}` : w.about; };
  const line = { borderBottomWidth: 1, borderBottomColor: c.line, paddingBottom: 8 };
  return (
    <>
      <Panel title="En tu inicio" meta={`${list.length} widgets`}>
        {list.map((w, i) => { const name = WIDGETS.find((x) => x.id === w.id)!.name; return (
          <View key={w.id} style={line}><Text bold>{name}</Text><Text dim size={13.5}>{note(w.id)}</Text>
            <View style={[s.row, { gap: 0 }]}><View style={{ flex: 1, flexDirection: 'row' }}>{(['s', 'm', 'l'] as WidgetSize[]).map((z, k) => <Pressable key={z} accessibilityRole="button" accessibilityLabel={`${name}: ${sizeNames[z]}`} accessibilityState={{ selected: w.size === z }} onPress={() => { tap(); set(list.map((y) => (y === w ? { ...y, size: z } : y))); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: [12, 20, 30][k], height: 16, borderRadius: 4, borderWidth: 1.8, borderColor: w.size === z ? c.glow : c.ink3, backgroundColor: w.size === z ? c.glow : 'transparent' }} /></Pressable>)}</View>
              <IconButton icon={ArrowUp} label={`Subir ${name}`} disabled={!i} onPress={() => set(moveItem(list, i, i - 1))} /><IconButton icon={ArrowDown} label={`Bajar ${name}`} disabled={i === list.length - 1} onPress={() => set(moveItem(list, i, i + 1))} />
              <IconButton icon={X} label={`Quitar ${name}`} onPress={() => { const before = state.widgets; set(list.filter((y) => y !== w)); toast(`${name} quitado del inicio`, () => set(before)); }} /></View></View>); })}
        {!list.length && <Text dim>Tu inicio está vacío. Agrega un widget de la lista.</Text>}
      </Panel>
      {free.length > 0 && <Panel title="Disponibles">{free.map((w) => <View key={w.id} style={[s.row, line]}><View style={{ flex: 1 }}><Text bold>{w.name}</Text><Text dim size={13.5}>{note(w.id)}</Text></View><IconButton icon={Plus} label={`Agregar ${w.name}`} onPress={() => { set([...list, { id: w.id, size: w.size }]); toast(`${w.name} agregado al inicio`); }} /></View>)}</Panel>}
      <Text dim size={14}>El tamaño se nota en iPad y computadora. En el teléfono cada widget ocupa todo el ancho.</Text>
      {state.widgets && <Pad label="Volver a la distribución inicial" onPress={() => { const before = state.widgets; set(undefined); toast('Inicio restablecido', () => set(before)); }} />}
    </>
  );
}
