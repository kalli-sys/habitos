import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Platform, Pressable, useWindowDimensions, View, type AccessibilityActionEvent } from 'react-native';
import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { BOARD_FULL, BOARD_HEIGHT, BOARD_TWO, canHalve, dropOrder, orderBoard, packBoard, resizeTo, spanAt, spanWidth, WIDGETS, type Piece, type Slot, type WidgetPlace } from '@habitos/core';
import { Hold, Roll } from './Pages';
import { store } from './storage';
import { Pad, Room, tap, Text, useUi } from './ui';

export interface Tile { place: WidgetPlace; node: ReactNode }
const nameOf = (id: string) => WIDGETS.find((w) => w.id === id)?.name ?? '', native = Platform.OS !== 'web';
/** Lo que se mueve ahora: a cuál, y si se arrastra o se cambia de tamaño. */
interface Busy { id: string; how: 'move' | 'size'; order: string[]; place: WidgetPlace }

/** Los cuadros de Inicio. Al editar se arrastran, los demás se apartan y encajan; la esquina cambia su tamaño. */
export function Board({ all, tiles }: { all: WidgetPlace[]; tiles: Tile[] }) {
  const { state, c, toast } = useUi(), router = useRouter(), hold = useContext(Hold), roll = useContext(Roll), { height: screen } = useWindowDimensions();
  const [width, setWidth] = useState(0), [heights, setHeights] = useState<Record<string, number>>({}), [editing, setEditing] = useState(false), [busy, setBusy] = useState<Busy | null>(null), before = useRef<WidgetPlace[] | undefined>(undefined);
  const gap = width < BOARD_TWO ? 14 : 18, tall = width >= BOARD_TWO, by = new Map(tiles.map((t) => [t.place.id, t]));
  const placeOf = (id: string) => (busy?.how === 'size' && busy.id === id ? busy.place : by.get(id)!.place), given = tiles.map((t) => t.place.id), ids = busy ? [...busy.order.filter((id) => by.has(id)), ...given.filter((id) => !busy.order.includes(id))] : given;
  const pieces: Piece[] = ids.map((id) => ({ id, span: spanAt(placeOf(id), width), h: (tall && placeOf(id).height) || heights[id] || 0 })), { slots, height } = packBoard(pieces, width, gap), slotOf = new Map(slots.map((x) => [x.id, x]));
  const known = width > 0 && given.every((id) => (tall && placeOf(id).height) || heights[id] !== undefined), slide = useRef(new Map<string, Animated.ValueXY>()).current;
  const live = useRef({ pieces, width, gap, ids, all, slots: slotOf, heights, tall }); useEffect(() => { live.current = { pieces, width, gap, ids, all, slots: slotOf, heights, tall }; });

  const save = (next: WidgetPlace[]) => store.setWidgets(next);
  const start = () => { tap(); before.current = state.widgets; setEditing(true); };
  const finish = () => { const old = before.current; setEditing(false); if (store.getState().widgets !== old) toast('Tu inicio quedó guardado', () => store.setWidgets(old)); };
  const change = (next: WidgetPlace) => save(live.current.all.map((w) => (w.id === next.id ? next : w)));
  function step(id: string, by: number) { const l = live.current, i = l.ids.indexOf(id), to = i + by; if (to < 0 || to >= l.ids.length) return; const next = l.ids.filter((x) => x !== id); next.splice(to, 0, id); save(orderBoard(l.all, next)); AccessibilityInfo.announceForAccessibility(`${nameOf(id)}, lugar ${to + 1} de ${next.length}`); }

  /** Sigue el dedo. Cerca de la orilla de la pantalla, la página avanza sola. */
  function drag(id: string, how: Busy['how']) {
    const l0 = live.current, s0 = l0.slots.get(id)!, place = l0.all.find((w) => w.id === id)!, y0 = roll.y(); let gx = 0, gy = 0, at = 0, now = l0.ids, next = place, frame = 0;
    const draw = () => {
      const l = live.current, dy = gy + roll.y() - y0;
      if (how === 'move') { const to = { x: s0.x + gx, y: s0.y + dy }; slide.get(id)?.setValue(to); const o = dropOrder(l.pieces, id, to, l.width, l.gap); if (o.join() !== now.join()) { now = o; tap(); setBusy({ id, how, order: o, place }); } return; }
      const was = next; next = resizeTo(place, s0.w + gx, l.width, l.gap);
      if (l.tall) { const h = Math.round(Math.max(BOARD_HEIGHT.min, Math.min(BOARD_HEIGHT.max, s0.h + dy))); next = { ...next, height: Math.abs(h - (l.heights[id] ?? 0)) < 18 ? undefined : h }; }
      if (was.cols !== next.cols || was.half !== next.half) tap(); setBusy({ id, how, order: l0.ids, place: next });
    };
    const tick = () => { const by = at && at < 110 ? at - 110 : at > screen - 150 ? at - screen + 150 : 0; if (by) { roll.to(roll.y() + by / 7); draw(); } frame = requestAnimationFrame(tick); };
    hold(true); tap(); setBusy({ id, how, order: now, place }); frame = requestAnimationFrame(tick);
    return {
      move(dx: number, dy: number, y: number) { gx = dx; gy = dy; at = y; draw(); },
      end(kept: boolean) { cancelAnimationFrame(frame); hold(false); setBusy(null); if (kept && how === 'move' && now.join() !== l0.ids.join()) save(orderBoard(live.current.all, now)); if (kept && how === 'size' && next !== place) change(next); },
    };
  }
  const bar = <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10 }}><Text dim size={14} style={{ userSelect: 'none', flexGrow: 1, flexShrink: 1, flexBasis: 120 }}>Sostén y arrastra. La esquina cambia el tamaño.</Text><Pad label="Agregar" onPress={() => router.push('/vista')} style={{ paddingHorizontal: 18 }} /><Pad lit label="Listo" onPress={finish} style={{ paddingHorizontal: 22 }} /></View>;
  const spot = busy && slotOf.get(busy.id);
  return (
    <View style={{ gap: 18 }}>
      {editing && bar}
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: known ? height : undefined, minHeight: 1 }}>
        {spot && <View pointerEvents="none" style={{ position: 'absolute', left: spot.x, top: spot.y, width: spot.w, height: spot.h, borderRadius: 26, borderWidth: 1.5, borderColor: `${c.glow}99`, backgroundColor: `${c.glow}18` }} />}
        {width > 0 && tiles.map(({ place, node }) => { const id = place.id, p = placeOf(id); return (
          <Square key={id} id={id} slot={slotOf.get(id)!} known={known} slide={slide} held={busy?.how === 'move' && busy.id === id} busy={busy?.id === id} fixed={tall ? p.height : undefined} editing={editing} corner={tall || canHalve(id)} onHeight={(h) => setHeights((o) => (Math.abs((o[id] ?? -9) - h) < 1 ? o : { ...o, [id]: h }))}
            drag={drag} step={(n) => step(id, n)} onRemove={() => { tap(); save(live.current.all.filter((w) => w.id !== id)); }}
            grow={(n) => { const l = live.current, unit = l.width >= BOARD_FULL ? 1 : 6; change(resizeTo(place, spanWidth(Math.max(1, spanAt(place, l.width) + n * unit), l.width, l.gap), l.width, l.gap)); }}>{node}</Square>); })}
      </View>
      {!tiles.length && <Text dim>Tu inicio está vacío. Agrega lo que quieras ver.</Text>}
      {editing ? bar : <Pad label="Editar vista" onPress={start} style={{ alignSelf: 'center', paddingHorizontal: 22 }} />}
    </View>
  );
}

interface Gesture { move(dx: number, dy: number, y: number): void; end(kept: boolean): void }
function Square({ id, slot, known, slide, held, busy, fixed, editing, corner, onHeight, drag, step, grow, onRemove, children }: { id: string; slot: Slot; known: boolean; slide: Map<string, Animated.ValueXY>; held: boolean; busy: boolean; fixed?: number; editing: boolean; corner: boolean; onHeight: (h: number) => void; drag: (id: string, how: Busy['how']) => Gesture; step: (n: number) => void; grow: (n: number) => void; onRemove: () => void; children: ReactNode }) {
  const { c, still } = useUi(), [at] = useState(() => new Animated.ValueXY({ x: slot.x, y: slot.y })), placed = useRef(false), latest = useRef(drag), name = nameOf(id);
  useEffect(() => { latest.current = drag; });
  useEffect(() => { slide.set(id, at); return () => { slide.delete(id); }; }, [at, id, slide]);
  useEffect(() => {
    if (held) return; const to = { x: slot.x, y: slot.y };
    if (!known || !placed.current || still) { at.setValue(to); if (known) placed.current = true; return; }
    const a = Animated.spring(at, { toValue: to, bounciness: 3, speed: 16, useNativeDriver: native }); a.start(); return () => a.stop();
  }, [at, held, known, slot.x, slot.y, still]);
  /** Un toque corto deja recorrer la página; sostener un instante toma el cuadro. La esquina responde de inmediato. */
  const [pans] = useState(() => (['move', 'size'] as const).map((how) => {
    let g: Gesture | null = null, t: ReturnType<typeof setTimeout> | undefined; const stop = (kept: boolean) => { clearTimeout(t); g?.end(kept); g = null; };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => !g, onShouldBlockNativeResponder: () => how === 'size' || Boolean(g),
      onPanResponderGrant: () => { if (how === 'size') g = latest.current(id, how); else t = setTimeout(() => { g = latest.current(id, how); }, 170); },
      onPanResponderMove: (_, m) => { if (g) g.move(m.dx, m.dy, m.moveY); else if (Math.hypot(m.dx, m.dy) > 9) clearTimeout(t); },
      onPanResponderRelease: () => stop(true), onPanResponderTerminate: () => stop(false),
    });
  }));
  const act = (e: AccessibilityActionEvent) => ({ antes: () => step(-1), despues: () => step(1), ancho: () => grow(1), angosto: () => grow(-1), quitar: onRemove } as Record<string, () => void>)[e.nativeEvent.actionName]?.();
  return (
    <Animated.View style={[editing && ({ userSelect: 'none' } as object), { position: 'absolute', left: 0, top: 0, width: slot.w, height: fixed, zIndex: held ? 5 : busy ? 4 : 1, opacity: known ? 1 : 0, transform: [...at.getTranslateTransform(), { rotate: held && !still ? '1.6deg' : '0deg' }, { scale: held ? 1.02 : 1 }] }]}>
      <View onLayout={(e) => { if (!fixed || e.nativeEvent.layout.height > fixed) onHeight(e.nativeEvent.layout.height); }} pointerEvents={editing ? 'none' : 'auto'} importantForAccessibility={editing ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={editing} style={fixed ? { minHeight: fixed } : undefined}><Room.Provider value={{ width: slot.w, height: fixed }}>{children}</Room.Provider></View>
      {editing && <>
        <View {...pans[0]!.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={`${name}. Sostén y arrastra para mover`} accessibilityActions={[{ name: 'antes', label: 'Mover antes' }, { name: 'despues', label: 'Mover después' }, ...(corner ? [{ name: 'ancho', label: 'Más ancho' }, { name: 'angosto', label: 'Más angosto' }] : []), { name: 'quitar', label: 'Quitar' }]} onAccessibilityAction={act} testID={`mover-${id}`} style={{ position: 'absolute', inset: 0, borderRadius: 26, borderWidth: 1.5, borderColor: c.line }} />
        {!held && <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${name}`} hitSlop={8} onPress={onRemove} style={{ position: 'absolute', left: -7, top: -9, width: 32, height: 32, borderRadius: 16, backgroundColor: c.pill, boxShadow: c.lift, alignItems: 'center', justifyContent: 'center' }}><X size={16} strokeWidth={2.2} color={c.onPill} /></Pressable>}
        {corner && !held && <View {...pans[1]!.panHandlers} testID={`tamano-${id}`} style={{ position: 'absolute', right: 0, bottom: 0, width: 52, height: 52, alignItems: 'flex-end', justifyContent: 'flex-end', padding: 5 }}><Svg width={24} height={24} viewBox="0 0 20 20"><Path d="M17 6v5a6 6 0 0 1-6 6H6" fill="none" stroke={c.ink} strokeWidth={3} strokeLinecap="round" /></Svg></View>}</>}
    </Animated.View>
  );
}
