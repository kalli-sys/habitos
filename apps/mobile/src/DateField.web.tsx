import { createElement } from 'react';
import { View } from 'react-native';
import type { DateFieldProps } from './DateField';
import { Small, typeface, useUi } from './ui';

export function DateField({ label, value, min, onChange }: DateFieldProps) {
  const { c, state } = useUi();
  return <View style={{ minHeight: 68, borderRadius: 16, backgroundColor: c.sunk, boxShadow: c.well, paddingHorizontal: 14, paddingVertical: 10, gap: 3 }}><Small>{label}</Small>{createElement('input', { type: 'date', 'aria-label': label, value, min, max: '2200-12-31', onChange: (e: { target: HTMLInputElement }) => { if (e.target.value) onChange(e.target.value); }, style: { border: 0, background: 'none', padding: 0, color: c.ink, colorScheme: state.settings.theme, fontSize: 18, fontFamily: typeface({ fontWeight: '500' }).fontFamily, width: '100%', minWidth: 0 } })}</View>;
}
