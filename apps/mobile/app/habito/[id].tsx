import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { addDays, areaOf, consistency, formatDay, formatNumber, isBinary, ruleText, scheduleOn, startText, statusNames, statusOn, streakOf, targetOn, targetText, valueOn, weekStart } from '@habitos/core';
import { DayMark } from '../../src/marks';
import { Remove } from '../../src/Sheets';
import { streakText } from '../../src/panels';
import { store } from '../../src/storage';
import { Button, Field, s, tap, Text, useUi } from '../../src/ui';

export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, idx, today, c, toast } = useUi();
  const router = useRouter();
  const [day, setDay] = useState(today);
  const [text, setText] = useState('');
  const h = state.habits.find((x) => x.id === id);
  if (!h) return null;
  const st = streakOf(h, idx, today), rate = consistency(h, idx, addDays(today, -29), today, today);
  const v = valueOn(h, idx, day), target = targetOn(h, day), first = addDays(weekStart(today), -28), color = c.ink;
  const paused = h.pauses.find((p) => p.from <= today && today <= p.to);
  const n = Number(text.replace(',', '.')), ok = text !== '' && Number.isFinite(n) && n >= 0 && n <= 1_000_000;
  const set = (x: number | null) => { tap(); store.setDay(h.id, day, x); setText(''); };
  return (
    <ScrollView style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Stack.Screen options={{ title: h.name }} />
      <Text dim>{[startText(h, today), ruleText(scheduleOn(h, today).rule), targetText(h, today), h.kindName, areaOf(h)].filter(Boolean).join(' · ')}</Text>
      {!!h.motivation && <Text>{h.motivation}</Text>}
      <View style={{ flexDirection: 'row', gap: 10 }}>{[['Racha actual', streakText(st.current, st.unit)], ['Mejor racha', streakText(st.best, st.unit)], ['30 días', rate.pct === null ? 'Sin datos' : `${rate.pct}%`]].map(([l, x]) => <View key={l} style={{ flex: 1 }}><Text dim size={13}>{l}</Text><Text bold size={18}>{x}</Text></View>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Array.from({ length: 35 }, (_, i) => addDays(first, i)).map((d) => {
        const x = statusOn(h, idx, d, today), off = d > today || d < h.start;
        return <Pressable key={d} disabled={off} accessibilityRole="button" accessibilityLabel={`${formatDay(d)}: ${statusNames[x]}`} accessibilityState={{ selected: d === day, disabled: off }} onPress={() => { setDay(d); setText(''); }}
          style={{ width: `${100 / 7}%`, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 12, opacity: off ? 0.3 : 1, backgroundColor: d === day ? c.raised : 'transparent' }}><DayMark status={x} color={color} /><Text dim size={12}>{Number(d.slice(8))}</Text></Pressable>;
      })}</View>
      {h.start <= today && <><View style={[s.row, { justifyContent: 'space-between' }]}><Text bold>{day === today ? 'Hoy' : formatDay(day)}</Text><Text dim>{statusNames[statusOn(h, idx, day, today)]}</Text></View>
      {isBinary(h.kind)
        ? <Button label={v ? 'Quitar registro' : h.kind === 'abstain' ? 'Lo cumplí' : 'Marcar completado'} color={v ? undefined : color} onPress={() => { tap(); store.toggle(h, day, !v); }} />
        : <View style={{ gap: 12 }}>
            <View style={s.row}><Button label="−" accessibilityLabel={`Restar ${h.step}`} disabled={!v} onPress={() => set(Math.max(0, (v ?? 0) - h.step))} /><Text bold style={{ flex: 1, textAlign: 'center' }}>{formatNumber(v ?? 0)} de {formatNumber(target)} {h.unit}</Text><Button label="+" accessibilityLabel={`Sumar ${h.step}`} onPress={() => set((v ?? 0) + h.step)} /></View>
            <Field label="Cantidad exacta" value={text} onChangeText={setText} keyboardType="decimal-pad" placeholder={String(v ?? 0)} />
            <View style={s.wrap}><Button label="Guardar" color={color} disabled={!ok} onPress={() => set(n)} />{v !== undefined && <Button label="Quitar registro" onPress={() => set(null)} />}</View></View>}</>}
      <View style={s.wrap}>
        <Button label="Editar" onPress={() => router.push({ pathname: '/habito/editar', params: { id: h.id } })} />
        {paused ? <Button label="Reanudar" onPress={() => store.saveHabit({ ...h, pauses: h.pauses.flatMap((p) => (p !== paused ? [p] : p.from < today ? [{ ...p, to: addDays(today, -1) }] : [])) })} />
          : <Button label="Pausar" onPress={() => { store.saveHabit({ ...h, pauses: [...h.pauses, { from: today, to: '2999-12-31' }] }); toast(`${h.name} en pausa. Tu racha se conserva.`); }} />}
        <Button label={h.archived ? 'Reactivar' : 'Archivar'} onPress={() => { store.saveHabit({ ...h, archived: !h.archived }); if (!h.archived) { toast(`${h.name} archivado`, () => store.saveHabit({ ...h, archived: false })); router.back(); } }} />
      </View>
      <Remove label="Eliminar hábito" ask={`¿Eliminar «${h.name}» y todo su historial?${h.archived ? '' : ' Si solo quieres dejar de verlo, archívalo.'}`} onRemove={() => { const before = store.getState(); store.removeHabit(h.id); toast(`${h.name} eliminado`, () => store.replace(before)); router.back(); }} />
    </ScrollView>
  );
}
