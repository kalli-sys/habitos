import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { timeText } from '@habitos/core';
import { Pad, Small, Text, useUi } from './ui';

export interface TimeFieldProps { label: string; value?: string; /** Hora en la que abre el selector si aún no hay una. */ usual: string; onChange: (at: string) => void }
const toDate = (at: string) => new Date(2027, 0, 1, Number(at.slice(0, 2)), Number(at.slice(3)));
const toText = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Hora con el selector propio de cada sistema: la rueda en iPhone y iPad, el reloj en Android. */
export function TimeField({ label, value, usual, onChange }: TimeFieldProps) {
  const { c, state } = useUi();
  const [open, setOpen] = useState(false);
  const pick = () => {
    if (Platform.OS !== 'android') { setOpen(!open); return; }
    DateTimePickerAndroid.open({ mode: 'time', value: toDate(value ?? usual), onChange: (e, d) => { if (e.type === 'set' && d) onChange(toText(d)); } });
  };
  return (
    <View style={{ flex: 1, minHeight: 68, borderRadius: 16, backgroundColor: c.sunk, boxShadow: c.well, paddingHorizontal: 14, paddingVertical: 10, gap: 3 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? timeText(value) : 'sin hora'}`} onPress={pick} style={{ gap: 3 }}><Small>{label}</Small><Text bold size={18} style={{ color: value ? c.ink : c.ink3 }}>{value ? timeText(value) : 'Elegir'}</Text></Pressable>
      {open && <Wheel start={value ?? usual} dark={state.settings.theme === 'dark'} onDone={(at) => { onChange(at); setOpen(false); }} />}
    </View>
  );
}
// La hora se confirma con «Listo»: girar la rueda no guarda valores de paso.
function Wheel({ start, dark, onDone }: { start: string; dark: boolean; onDone: (at: string) => void }) {
  const [at, setAt] = useState(start);
  return <View style={{ gap: 6, overflow: 'hidden' }}><DateTimePicker mode="time" display="spinner" locale="es-MX" themeVariant={dark ? 'dark' : 'light'} value={toDate(at)} onChange={(_, d) => d && setAt(toText(d))} style={{ height: 150, marginHorizontal: -20 }} /><Pad lit label="Listo" onPress={() => onDone(at)} /></View>;
}
