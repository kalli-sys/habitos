import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native';
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { PAGE_SIZE, pageButtons, pageCount, pageOf, pageText } from '@habitos/core';
import { Small, tap, Text, useUi } from './ui';

type Box = ComponentRef<typeof View>;
/** Lleva la pantalla al inicio de la lista al cambiar de hoja. */
export const ToTop = createContext<(list: Box) => void>(() => {});
/** Detiene el desplazamiento de la pantalla mientras se mueve algo dentro de ella, como el mapa. */
export const Hold = createContext<(on: boolean) => void>(() => {});
/** Dónde va el desplazamiento de la pantalla y cómo moverlo, para arrastrar algo más allá de la orilla. */
export const Roll = createContext<{ y: () => number; to: (y: number) => void }>({ y: () => 0, to: () => {} });
export function useToTop(gap: number) {
  const box = useRef<ComponentRef<typeof ScrollView>>(null), y = useRef(0);
  const toTop = (list: Box) => (box.current as unknown as Box | null)?.measureInWindow((_x, start) => list.measureInWindow((_l, at) => { const off = at - start - gap; if (off < 0) box.current?.scrollTo({ y: Math.max(0, y.current + off), animated: false }); }));
  const [roll] = useState(() => ({ y: () => y.current, to: (to: number) => box.current?.scrollTo({ y: Math.max(0, to), animated: false }) }));
  return { box, toTop, roll, onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { y.current = e.nativeEvent.contentOffset.y; } };
}

/**
 * Una lista dividida en hojas. Con una sola hoja no agrega nada.
 * `filter` identifica el filtro activo: al cambiar, vuelve a la primera hoja.
 * `follow` pasa a la última cuando se agrega un elemento al final; `start` abre la hoja de ese elemento.
 */
export function Pages<T>({ items, label, filter = '', follow, start = 0, gap = 14, children }: { items: readonly T[]; label: string; filter?: string; follow?: boolean; start?: number; gap?: number; children: (shown: T[], from: number) => ReactNode }) {
  const { c } = useUi(), toTop = useContext(ToTop);
  const [at, setAt] = useState(() => ({ key: filter, n: Math.floor(Math.max(0, start) / PAGE_SIZE) })), [size, setSize] = useState(items.length), box = useRef<Box>(null), moved = useRef(false);
  if (size !== items.length) { setSize(items.length); if (follow && items.length > size) setAt({ key: filter, n: pageCount(items.length) - 1 }); }
  const { n, count, from, shown } = pageOf(items, at.key === filter ? at.n : 0);
  useEffect(() => { if (moved.current && box.current) { moved.current = false; toTop(box.current); } }, [n, toTop]);
  if (count === 1) return <>{children(shown, from)}</>;
  const go = (to: number) => { tap(); moved.current = true; setAt({ key: filter, n: to }); };
  const step = (I: LucideIcon, name: string, to: number, off: boolean) => <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ disabled: off }} disabled={off} onPress={() => go(to)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}><I size={19} strokeWidth={1.7} color={c.ink2} /></Pressable>;
  return (
    <View ref={box} collapsable={false} style={{ width: '100%', gap }}>{children(shown, from)}
      <View accessibilityLabel={`Hojas de ${label}`} style={{ alignItems: 'center', gap: 2, paddingTop: 12, borderTopWidth: 1, borderColor: c.line }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        {step(ChevronLeft, 'Hoja anterior', n - 1, !n)}
        {pageButtons(n, count).map((p, i) => p === null ? <Small key={`s${i}`} style={{ width: 20, textAlign: 'center' }}>…</Small> : <Pressable key={p} accessibilityRole="button" accessibilityLabel={`Hoja ${p + 1} de ${count}`} accessibilityState={{ selected: p === n }} onPress={() => { if (p !== n) go(p); }} style={{ minWidth: 40, height: 44, paddingHorizontal: 6, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p === n ? `${c.ink}1C` : 'transparent' }}><Text size={15.5} bold={p === n} dim={p !== n}>{p + 1}</Text></Pressable>)}
        {step(ChevronRight, 'Hoja siguiente', n + 1, n === count - 1)}</View>
        <Small accessibilityLiveRegion="polite">{pageText(from, shown.length, items.length)}</Small></View></View>
  );
}
