import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Timer as TimerIcon, X, type LucideIcon } from 'lucide-react-native';
import { areaNames, canTime, clockText, DEFAULT_WIDGETS, logTimer, moveItem, routineToday, sizeNames, timeText, undoDay, widgetHabit, WIDGETS, type Routine, type WidgetSize } from '@habitos/core';
import { PctRing } from './marks';
import { HabitRow } from './panels';
import { store } from './storage';
import { Bar, Big, Card, Small, Pad, Panel, s, success, tap, Text, useUi, Title } from './ui';
import { Pages } from './Pages';

export const ordered = (list: Routine[]) => [...list].sort((a, b) => (a.at ?? '99').localeCompare(b.at ?? '99'));

export function IconButton({ icon: I, label, ...p }: { icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} {...p} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', opacity: p.disabled ? 0.3 : 1 }}><I size={18} color={c.ink2} /></Pressable>;
}

/** Cada rutina es una fila; al tocarla se abren sus hábitos en orden. */
export function Routines() {
  const { state, idx, today, c, startTimer } = useUi();
  const router = useRouter(), [open, setOpen] = useState<string | null>(null), tight = useWindowDimensions().width < 360;
  return (
    <Card style={{ gap: 4 }}><View style={[s.row, { marginVertical: -8, marginRight: -10 }]}><Title size={17} style={{ flex: 1 }}>Rutinas</Title><IconButton icon={Plus} label="Nueva rutina" onPress={() => router.push('/rutina')} /></View>
      {!state.routines.length && <Text dim style={{ marginTop: 6 }}>Pon varios hábitos en orden y síguelos uno por uno.</Text>}
      <Pages items={ordered(state.routines)} label="rutinas" gap={4}>{(shown) => shown.map((r, n) => { const t = routineToday(r, state.habits, idx, today), on = open === r.id, about = [r.at && timeText(r.at), !t.due.length && 'hoy descansa'].filter(Boolean).join(' · '); return (
        <View key={r.id} style={{ borderTopWidth: n ? 1 : 0, borderColor: `${c.ink}10` }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={`${r.name}, ${t.done} de ${t.due.length}`} onPress={() => setOpen(on ? null : r.id)} style={[s.row, { minHeight: 72, gap: 13 }]}><PctRing size={46} width={4.4} value={(t.pct ?? 0) / 100}><Small size={12.5} style={{ color: c.ink }}>{t.due.length ? `${t.done}/${t.due.length}` : '–'}</Small></PctRing>
            <View style={{ flex: 1, gap: 3 }}><Text bold size={17}>{r.name}</Text>{about !== '' && <Small>{about}</Small>}</View><ChevronDown size={18} strokeWidth={1.7} color={c.ink3} style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }} /></Pressable>
          {on && <><Pages items={t.due} label={r.name} gap={0}>{(due) => due.map((h) => { const m = r.items.find((i) => i.habitId === h.id)?.minutes; return <HabitRow key={h.id} h={h} side={m && canTime(h) ? <Pressable accessibilityRole="button" accessibilityLabel={`Iniciar temporizador de ${m} minutos para ${h.name}`} onPress={() => { tap(); startTimer(h.id, m); }} style={[s.row, { minHeight: 44, paddingHorizontal: 13, borderRadius: 22, borderWidth: 1, borderColor: `${c.ink}26`, gap: 6 }]}><TimerIcon size={15} color={c.ink} />{!tight && <Text size={14}>{m} min</Text>}</Pressable> : undefined} />; })}</Pages>
            <Pad label="Editar rutina" name={`Editar ${r.name}`} onPress={() => router.push({ pathname: '/rutina', params: { id: r.id } })} style={{ alignSelf: 'flex-start', paddingHorizontal: 18, marginVertical: 10 }} /></>}
        </View>); })}</Pages>
    </Card>
  );
}

export function RoutinesCard() {
  const { state, idx, today } = useUi();
  return <Panel title="Rutinas"><Pages items={ordered(state.routines)} label="rutinas">{(shown) => shown.map((r) => { const t = routineToday(r, state.habits, idx, today); return <View key={r.id} style={{ gap: 6 }}><View style={[s.row, { justifyContent: 'space-between' }]}><Text bold size={15}>{r.name}</Text><Small>{t.due.length ? `${t.done}/${t.due.length}` : 'descanso'}</Small></View><Bar value={(t.pct ?? 0) / 100} /></View>; })}</Pages>{!state.routines.length && <Text dim>Crea tu primera rutina en Hábitos.</Text>}</Panel>;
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
  return <View accessibilityRole="timer" accessibilityLabel={`Temporizador de ${h.name}`} style={[s.row, { width: '100%', maxWidth: 420, padding: 8, paddingLeft: 12, borderRadius: 34, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised }]}><PctRing size={44} value={Math.max(0, left) / (timer.minutes * 60_000)}><TimerIcon size={16} color={c.glow} /></PctRing><View style={{ flex: 1 }}><Text bold size={15}>{h.name}</Text><Small size={11}>se registra al terminar</Small></View><Big size={28}>{clockText(left)}</Big><IconButton icon={X} label="Cancelar temporizador" onPress={stopTimer} /></View>;
}

/** Qué se ve en el inicio y en qué orden. Cada cambio se guarda al momento. */
export function EditView() {
  const { state, c } = useUi();
  const wide = useWindowDimensions().width >= 720;
  const list = (state.widgets ?? DEFAULT_WIDGETS).filter((w) => WIDGETS.some((x) => x.id === w.id)), set = store.setWidgets;
  const free = WIDGETS.filter((w) => !list.some((x) => x.id === w.id));
  const lacks = (id: string) => { const n = WIDGETS.find((x) => x.id === id)!.needs; return n && !widgetHabit(id, state.habits) ? `Aparecerá cuando tengas un hábito con cantidad en ${areaNames[n]}` : null; };
  const line = { minHeight: 60, borderBottomWidth: 1, borderBottomColor: `${c.ink}12`, gap: 0 };
  return (
    <ScrollView style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, paddingBottom: 60, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
      {list.map((w, i) => { const name = WIDGETS.find((x) => x.id === w.id)!.name, need = lacks(w.id); return (
        <View key={w.id} style={[s.row, line]}><View style={{ flex: 1 }}><Text bold>{name}</Text>{need && <Small>{need}</Small>}</View>
          {wide && (['s', 'm', 'l'] as WidgetSize[]).map((z, k) => <Pressable key={z} accessibilityRole="button" accessibilityLabel={`${name}: ${sizeNames[z]}`} accessibilityState={{ selected: w.size === z }} onPress={() => { tap(); set(list.map((y) => (y === w ? { ...y, size: z } : y))); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: [12, 20, 30][k], height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: w.size === z ? c.glow : c.ink3, backgroundColor: w.size === z ? c.glow : 'transparent' }} /></Pressable>)}
          <IconButton icon={ArrowUp} label={`Subir ${name}`} disabled={!i} onPress={() => set(moveItem(list, i, i - 1))} /><IconButton icon={ArrowDown} label={`Bajar ${name}`} disabled={i === list.length - 1} onPress={() => set(moveItem(list, i, i + 1))} />
          <IconButton icon={X} label={`Quitar ${name}`} onPress={() => set(list.filter((y) => y !== w))} /></View>); })}
      {!list.length && <Text dim>Tu inicio está vacío. Agrega algo de la lista.</Text>}
      {free.length > 0 && <Title size={18} style={{ marginTop: 28, marginBottom: 4 }}>Agregar</Title>}
      {free.map((w) => <View key={w.id} style={[s.row, line, { minHeight: 66 }]}><View style={{ flex: 1 }}><Text bold>{w.name}</Text><Small>{lacks(w.id) ?? w.about}</Small></View><IconButton icon={Plus} label={`Agregar ${w.name}`} onPress={() => { tap(); set([...list, { id: w.id, size: w.size }]); }} /></View>)}
      {state.widgets && <Pad label="Volver a la vista inicial" onPress={() => set(undefined)} style={{ marginTop: 24, alignSelf: 'center', paddingHorizontal: 22 }} />}
    </ScrollView>
  );
}
