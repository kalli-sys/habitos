import { createElement } from 'react';
import { View } from 'react-native';
import type { TimeFieldProps } from './TimeField';
import { Small, typeface, useUi } from './ui';

export function TimeField({ label, value, onChange }: TimeFieldProps) {
  const { c, state } = useUi();
  return <View style={{ flex: 1, minHeight: 68, borderRadius: 16, backgroundColor: c.sunk, boxShadow: c.well, paddingHorizontal: 14, paddingVertical: 10, gap: 3 }}><Small>{label}</Small>{createElement('input', { type: 'time', 'aria-label': label, value: value ?? '', onChange: (e: { target: HTMLInputElement }) => { if (e.target.value) onChange(e.target.value); }, style: { border: 0, background: 'none', padding: 0, color: c.ink, colorScheme: state.settings.theme, fontSize: 18, fontFamily: typeface({ fontWeight: '500' }).fontFamily, width: '100%', minWidth: 0 } })}</View>;
}
