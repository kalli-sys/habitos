import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { dayOf, formatDay } from '@habitos/core';
import { Pad, Small, Text, useUi } from './ui';

export interface DateFieldProps { label: string; value: string; min: string; onChange: (day: string) => void }
const toDate = (d: string) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8)), 12);

/** Fecha con el calendario propio de cada sistema. */
export function DateField({ label, value, min, onChange }: DateFieldProps) {
  const { c, state } = useUi(), [open, setOpen] = useState(false);
  const pick = () => {
    if (Platform.OS !== 'android') { setOpen(!open); return; }
    DateTimePickerAndroid.open({ mode: 'date', value: toDate(value), minimumDate: toDate(min), onChange: (e, d) => { if (e.type === 'set' && d) onChange(dayOf(d)); } });
  };
  return (
    <View style={{ minHeight: 68, borderRadius: 16, backgroundColor: c.sunk, boxShadow: c.well, paddingHorizontal: 14, paddingVertical: 10, gap: 3 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${formatDay(value)}. Cambiar`} onPress={pick} style={{ gap: 3 }}><Small>{label}</Small><Text bold size={18}>{formatDay(value, { day: 'numeric', month: 'long', year: 'numeric' })}</Text></Pressable>
      {open && <View style={{ gap: 6 }}><DateTimePicker mode="date" display="inline" locale="es-MX" themeVariant={state.settings.theme === 'dark' ? 'dark' : 'light'} accentColor={c.ok} minimumDate={toDate(min)} value={toDate(value)} onChange={(_, d) => d && onChange(dayOf(d))} /><Pad lit label="Listo" onPress={() => setOpen(false)} /></View>}
    </View>
  );
}
