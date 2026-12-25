import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { PanResponder, Pressable, ScrollView, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { shareAsync } from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { ArrowLeft, Ellipsis, Eraser, ImagePlus, NotebookPen, Pencil, PencilLine, Quote, Redo2, Rotate3d, Share, Trash2, Undo2, type LucideIcon } from 'lucide-react-native';
import { BACKGROUNDS, BOARD, byYear, formatDay, goalProgress, INKS, inkNames, moveTo, NOTE, photoSize, placeNew, strokeNear, toFront, turn, visionYear, type Board, type BoardItem, type InkStroke } from '@habitos/core';
import { BoardView } from './BoardView';
import { importPhotos } from './photos';
import { IconButton } from './Routines';
import { randomUUID, store } from './storage';
import { Button, Card, Chip, Field, Group, Small, Pad, Panel, s, success, tap, Text, useUi, Title } from './ui';

export function Vision() {
  const { state } = useUi();
  const router = useRouter(), years = byYear(state.boards);
  const wide = useWindowDimensions().width >= 720, create = () => router.push('/tablero-nuevo');
  if (!state.boards.length) return <Card style={{ alignItems: 'center', paddingVertical: 40 }}><Title style={{ textAlign: 'center' }}>Pon tu futuro a la vista</Title><Text dim style={{ textAlign: 'center' }}>Reúne fotos, frases y dibujos de lo que quieres vivir, y vincúlalos con tus metas.</Text><Pad lit label="Crear un tablero" onPress={create} style={{ paddingHorizontal: 22 }} /></Card>;
  return (
    <>{years.map((y) => <View key={y.year} style={{ gap: 12 }}>{years.length > 1 && <Small accessibilityRole="header">{y.year}</Small>}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>{y.boards.map((b) => (
      <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`Abrir ${b.name}`} onPress={() => router.push({ pathname: '/tablero', params: { id: b.id } })} style={{ width: wide ? '47%' : '100%', maxWidth: 420, gap: 12 }}><View pointerEvents="none"><BoardView board={b} /></View><Text bold>{b.name}</Text></Pressable>))}</View></View>)}
      <Pad label="Nuevo tablero" onPress={create} style={{ alignSelf: 'flex-start', paddingHorizontal: 22 }} /></>
  );
}
export function VisionCard() {
  const { state } = useUi();
  const router = useRouter();
  const b = [...state.boards].sort((x, y) => (x.updatedAt < y.updatedAt ? 1 : -1))[0];
  return <Panel title="Vision Board">{b ? <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${b.name}`} onPress={() => router.push({ pathname: '/tablero', params: { id: b.id } })}><View pointerEvents="none"><BoardView board={b} /></View></Pressable> : <Text dim>Reúne fotos y frases de lo que quieres vivir en Metas, dentro de Vision Board.</Text>}</Panel>;
}

type Point = { x: number; y: number };
const polar = (p: Point, q: Point) => ({ d: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)), a: (Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI });
/** Lleva un punto del tablero al sistema propio del elemento, sin su giro. */
const inside = (i: BoardItem, p: Point): Point => { const t = (-i.r * Math.PI) / 180, x = p.x - i.x, y = p.y - i.y; return { x: x * Math.cos(t) - y * Math.sin(t), y: x * Math.sin(t) + y * Math.cos(t) }; };

export function Editor({ board: b }: { board: Board }) {
  const { c, toast, state, idx, today } = useUi();
  // Se abre para mirarlo; las herramientas aparecen solo al editar.
  const [editing, setEditing] = useState(!b.items.length && !b.strokes.length);
  const router = useRouter(), inset = useSafeAreaInsets(), win = useWindowDimensions();
  const [tool, setTool] = useState<'move' | 'pen' | 'erase'>('move'), [ink, setInk] = useState({ color: INKS[0]!, width: 8 });
  const [sel, setSel] = useState<string | null>(null), [live, setLive] = useState<BoardItem | null>(null), [stroke, setStroke] = useState<InkStroke | null>(null);
  const [past, setPast] = useState<Board[]>([]), [next, setNext] = useState<Board[]>([]), [busy, setBusy] = useState(false), [plain, setPlain] = useState(false);
  const box = useRef<ComponentRef<typeof View>>(null), frame = useRef({ x: 0, y: 0, k: 1 }), heights = useRef(new Map<string, number>());
  const item = b.items.find((i) => i.id === sel), tall = (i: BoardItem) => (i.kind === 'photo' ? i.h : heights.current.get(i.id) ?? i.h);

  function save(n: Board) {
    try { store.saveBoard(n); setPast((p) => [...p.slice(-39), b]); setNext([]); return true; } catch (e) { toast((e as Error).message); return false; }
  }
  function step(from: Board[], setFrom: typeof setPast, setTo: typeof setPast) {
    const n = from[from.length - 1]; if (!n) return;
    // Nombre, año y fondo se cambian en otra pantalla: deshacer aquí solo afecta lo que hay en el lienzo.
    setFrom(from.slice(0, -1)); setTo((t) => [...t, b]); store.saveBoard({ ...b, items: n.items, strokes: n.strokes }); if (!n.items.some((i) => i.id === sel)) setSel(null);
  }
  async function add() {
    setBusy(true);
    try {
      let n = b;
      for (const p of await importPhotos(12)) n = { ...n, items: [...n.items, { id: randomUUID(), kind: 'photo', photo: p.id, r: 0, ...placeNew(n), ...photoSize(p.w, p.h) }] };
      if (n !== b && save(n)) { success(); setSel(n.items[n.items.length - 1]!.id); }
    } catch { toast('No se pudo agregar la foto. Revisa el espacio de tu dispositivo.'); }
    setBusy(false);
  }
  const knobAt = (i: BoardItem): Point => { const t = (i.r * Math.PI) / 180, x = i.w / 2, y = tall(i) / 2; return { x: Math.min(965, Math.max(35, i.x + x * Math.cos(t) - y * Math.sin(t))), y: Math.min(1215, Math.max(35, i.y + x * Math.sin(t) + y * Math.cos(t))) }; };

  // El reconocedor se crea una vez y lee siempre el estado vigente desde esta referencia.
  const act = useRef<{ base: BoardItem; now: BoardItem; from: Point; pair?: ReturnType<typeof polar>; knob?: ReturnType<typeof polar>; moved: boolean } | null>(null);
  const line = useRef<InkStroke | null>(null), wiped = useRef(new Set<string>()), [hidden, setHidden] = useState(new Set<string>());
  const points = (e: GestureResponderEvent): Point[] => { const f = frame.current; return [...e.nativeEvent.touches].map((t) => ({ x: (t.pageX - f.x) / f.k, y: (t.pageY - f.y) / f.k })); };
  const force = (e: GestureResponderEvent) => { const f = (e.nativeEvent as { force?: number }).force; return f ? Math.round(Math.min(1, f) * 100) / 100 : 0.5; };
  const wipe = (p: Point) => { const hit = b.strokes.filter((x) => !wiped.current.has(x.id) && strokeNear(x, p.x, p.y)); if (hit.length) { hit.forEach((x) => wiped.current.add(x.id)); setHidden(new Set(wiped.current)); } };
  const now = {
    start(e: GestureResponderEvent) {
      const p = points(e)[0]; if (!p) return;
      if (!editing) { setSel([...b.items].reverse().find((i) => { const q = inside(i, p); return Math.abs(q.x) <= i.w / 2 && Math.abs(q.y) <= tall(i) / 2; })?.id ?? null); return; }
      if (tool === 'pen') { line.current = { id: randomUUID(), color: ink.color, width: ink.width, points: [[Math.round(p.x), Math.round(p.y), force(e)]] }; setStroke(line.current); return; }
      if (tool === 'erase') { wipe(p); return; }
      const knob = item && Math.hypot(knobAt(item).x - p.x, knobAt(item).y - p.y) < 24 / frame.current.k;
      const it = knob ? item : [...b.items].reverse().find((i) => { const q = inside(i, p); return Math.abs(q.x) <= i.w / 2 + 12 && Math.abs(q.y) <= tall(i) / 2 + 12; });
      if (!it) { setSel(null); act.current = null; return; }
      if (it.id !== sel) tap();
      setSel(it.id); act.current = { base: it, now: it, from: p, moved: false, ...(knob && { knob: polar(p, it) }) };
    },
    move(e: GestureResponderEvent) {
      const [p, q] = points(e); if (!p) return;
      if (line.current) { const l = line.current.points[line.current.points.length - 1]!; if (!q && line.current.points.length < 5000 && Math.hypot(p.x - l[0], p.y - l[1]) > 2) { line.current = { ...line.current, points: [...line.current.points, [Math.round(p.x), Math.round(p.y), force(e)]] }; setStroke(line.current); } return; }
      if (tool === 'erase') { wipe(p); return; }
      const a = act.current; if (!a) return;
      if (q) { if (!a.pair) { a.base = a.now; a.pair = polar(q, p); return; } const z = polar(q, p); a.now = turn(a.base, z.d / a.pair.d, z.a - a.pair.a); }
      else if (a.pair) return;
      else if (a.knob) { const z = polar(p, a.base); a.now = turn(a.base, z.d / a.knob.d, z.a - a.knob.a); }
      else { if (!a.moved && Math.hypot(p.x - a.from.x, p.y - a.from.y) < 10) return; a.now = moveTo(a.base, a.base.x + p.x - a.from.x, a.base.y + p.y - a.from.y); }
      a.moved = true; setLive(a.now);
    },
    end() {
      if (line.current) { save({ ...b, strokes: [...b.strokes, line.current] }); line.current = null; setStroke(null); }
      if (wiped.current.size) { save({ ...b, strokes: b.strokes.filter((x) => !wiped.current.has(x.id)) }); wiped.current = new Set(); setHidden(new Set()); }
      const a = act.current; act.current = null; setLive(null);
      if (a?.moved) save({ ...b, items: b.items.map((x) => (x.id === a.now.id ? a.now : x)) });
    },
  };
  const latest = useRef(now); latest.current = now;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => latest.current.start(e), onPanResponderMove: (e) => latest.current.move(e), onPanResponderRelease: () => latest.current.end(), onPanResponderTerminate: () => latest.current.end(),
  }), []);
  const measure = () => box.current?.measureInWindow((x, y, w) => { frame.current = { x, y, k: w / BOARD.w }; });

  async function share() {
    setSel(null); setPlain(true);
    // Espera a que el tablero se dibuje sin porcentajes antes de tomar la imagen.
    await new Promise((r) => setTimeout(r, 120));
    try { await shareAsync(await captureRef(box, { format: 'jpg', quality: 0.92, width: 1600, height: 2000 }), { mimeType: 'image/jpeg', dialogTitle: b.name }); } catch { toast('No se pudo crear la imagen'); }
    setPlain(false);
  }
  const Tool = ({ icon: I, label, on, dot, ...p }: { icon?: LucideIcon; label: string; on?: boolean; dot?: number; disabled?: boolean; onPress: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} {...p} style={{ flex: 1, maxWidth: 110, minHeight: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: on ? c.raised : 'transparent', opacity: p.disabled ? 0.5 : 1 }}>{I && <I size={21} strokeWidth={1.5} color={on ? c.ink : c.ink2} />}{dot ? <View style={{ width: dot, height: dot, borderRadius: dot, backgroundColor: on ? c.ink : c.ink2 }} /> : on === undefined && <Text size={13} dim numberOfLines={1}>{label}</Text>}</Pressable>;
  const write = (kind: 'quote' | 'note') => router.push({ pathname: '/elemento', params: { board: b.id, kind } });
  const finish = () => { setSel(null); if (tool === 'move') setEditing(false); else setTool('move'); };
  const width = Math.min(win.width - 24, 760, (win.height - inset.top - inset.bottom - 210) * 0.8), knob = live ?? item, k = width / BOARD.w;
  const linked = item && state.goals.find((g) => g.id === item.goalId), row = [s.row, { justifyContent: 'center' as const, gap: 4 }];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top + 8, paddingBottom: inset.bottom + 8, paddingHorizontal: 12, alignItems: 'center', gap: 14 }}>
      <View style={[s.row, { width: '100%', maxWidth: 760, gap: 2 }]}><IconButton icon={ArrowLeft} label="Volver a los tableros" onPress={() => (router.canGoBack() ? router.back() : router.replace('/metas'))} /><Text bold numberOfLines={1} style={{ flex: 1 }}>{b.name}</Text>
        {editing ? <>{past.length > 0 && <IconButton icon={Undo2} label="Deshacer" onPress={() => step(past, setPast, setNext)} />}{next.length > 0 && <IconButton icon={Redo2} label="Rehacer" onPress={() => step(next, setNext, setPast)} />}
          <IconButton icon={Ellipsis} label="Opciones del tablero" onPress={() => router.push({ pathname: '/tablero-nuevo', params: { id: b.id } })} /><Pad lit label="Listo" onPress={finish} style={{ paddingHorizontal: 18 }} /></>
          : <><IconButton icon={Share} label="Compartir" onPress={() => void share()} /><Pad label="Editar" onPress={() => { setSel(null); setEditing(true); }} style={{ paddingHorizontal: 18 }} /></>}</View>
      <View style={{ width }}>
        <BoardView {...pan.panHandlers} box={box} onLayout={measure} board={hidden.size ? { ...b, strokes: b.strokes.filter((x) => !hidden.has(x.id)) } : stroke ? { ...b, strokes: [...b.strokes, stroke] } : b} live={live} selected={editing ? sel : null} plain={plain} onSize={(id, h) => heights.current.set(id, h)}>
          {!b.items.length && !b.strokes.length && !stroke && <View pointerEvents="none" style={{ position: 'absolute', top: '44%', left: 0, right: 0, alignItems: 'center' }}><View style={{ backgroundColor: '#0C110ECC', padding: 14, borderRadius: 14 }}><Text style={{ color: NOTE.paper }}>Agrega una foto o escribe una frase.</Text></View></View>}
        </BoardView>
        {editing && knob && tool === 'move' && !plain && <View pointerEvents="none" style={{ position: 'absolute', left: knobAt(knob).x * k - 15, top: knobAt(knob).y * k - 15, width: 30, height: 30, borderRadius: 15, backgroundColor: NOTE.paper, alignItems: 'center', justifyContent: 'center' }}><Rotate3d size={16} color={NOTE.ink} /></View>}
      </View>
      <View style={{ width: '100%', maxWidth: 440, gap: 10 }}>{!editing ? <View accessibilityLiveRegion="polite" style={row}>{item?.doneOn ? <Text dim>Se cumplió el {formatDay(item.doneOn, { day: 'numeric', month: 'long', year: 'numeric' })}</Text> : linked ? <><Text style={{ flexShrink: 1 }}>{linked.name}</Text><Text style={{ color: c.glow }}>  {goalProgress(linked, state.habits, idx, today).pct}%</Text></> : !item && b.items.some((i) => i.goalId) && <Small>Toca una foto para ver su meta</Small>}</View>
        : tool !== 'move' ? <><View style={row}>{INKS.map((x, n) => <Swatch key={x} name={inkNames[n]!} color={x} on={tool === 'pen' && ink.color === x} onPress={() => { setInk({ ...ink, color: x }); setTool('pen'); }} />)}</View>
          <View style={row}>{([[4, 'fino'], [8, 'medio'], [18, 'grueso']] as const).map(([w, l]) => <Tool key={w} dot={w + 4} label={`Trazo ${l}`} on={tool === 'pen' && ink.width === w} onPress={() => { setInk({ ...ink, width: w }); setTool('pen'); }} />)}<Tool icon={Eraser} label="Borrador" on={tool === 'erase'} onPress={() => setTool('erase')} /></View></>
        : item ? <View style={row}><Tool icon={PencilLine} label="Editar" onPress={() => router.push({ pathname: '/elemento', params: { board: b.id, id: item.id } })} /><Tool icon={Trash2} label="Quitar" onPress={() => { if (save({ ...b, items: b.items.filter((x) => x.id !== item.id) })) setSel(null); }} /></View>
          : <View style={row}><Tool icon={ImagePlus} label={busy ? 'Agregando' : 'Fotos'} disabled={busy} onPress={() => void add()} /><Tool icon={Quote} label="Frase" onPress={() => write('quote')} /><Tool icon={NotebookPen} label="Nota" onPress={() => write('note')} /><Tool icon={Pencil} label="Dibujar" onPress={() => setTool('pen')} /></View>}</View>
    </View>
  );
}

function Swatch({ color, name, on, wide, onPress }: { color: string; name: string; on: boolean; wide?: boolean; onPress: () => void }) {
  const { c } = useUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: on }} onPress={onPress} style={{ width: wide ? 64 : 44, height: 44, borderRadius: 22, padding: 4, borderWidth: 1.5, borderColor: on ? c.ink : 'transparent' }}><View style={{ flex: 1, borderRadius: 18, backgroundColor: color, borderWidth: 1, borderColor: c.line }} /></Pressable>;
}
const Form = ({ children }: { children: React.ReactNode }) => { const { c } = useUi(); return <ScrollView style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>{children}</ScrollView>; };
const Problem = ({ text }: { text: string }) => { const { area } = useUi(); return text ? <Text accessibilityRole="alert" style={{ color: area('health') }}>{text}</Text> : null; };

export function BoardForm({ board }: { board?: Board }) {
  const { today, c, toast } = useUi();
  const router = useRouter(), y = visionYear(today);
  const [name, setName] = useState(board?.name ?? `Mi visión ${y}`), [year, setYear] = useState(String(board?.year ?? y)), [bg, setBg] = useState(board?.background ?? 'noche'), [error, setError] = useState(''), [sure, setSure] = useState(false);
  function save() {
    if (!/^2[01]\d\d$/.test(year)) { setError('Escribe un año válido'); return; }
    const b: Board = { id: board?.id ?? randomUUID(), items: [], strokes: [], updatedAt: '', ...board, name, year: Number(year), background: bg };
    try { store.saveBoard(b); } catch (e) { setError((e as Error).message); return; }
    if (board) router.back(); else router.replace({ pathname: '/tablero', params: { id: b.id } });
  }
  return (
    <Form><View style={s.wrap}><Field label="Nombre" value={name} maxLength={60} onChangeText={setName} /><Field label="Año" value={year} maxLength={4} keyboardType="number-pad" onChangeText={setYear} /></View>
      <Group label="Fondo">{BACKGROUNDS.map((x) => <Swatch wide key={x.id} name={x.name} color={x.from} on={x.id === bg} onPress={() => setBg(x.id)} />)}</Group>
      <Problem text={error} /><Button label={board ? 'Guardar' : 'Crear tablero'} color={c.glow} onPress={save} />
      {board && (sure ? <View style={{ gap: 10 }}><Text>¿Eliminar este tablero?</Text><Button danger label="Sí, eliminar" onPress={() => { const before = store.getState(); store.removeBoard(board.id); toast('Tablero eliminado', () => store.replace(before)); router.dismissTo('/metas'); }} /><Button label="Cancelar" onPress={() => setSure(false)} /></View> : <Button danger label="Eliminar tablero" onPress={() => setSure(true)} />)}</Form>
  );
}

export function ItemForm({ board: b, item, kind }: { board: Board; item?: BoardItem; kind: 'quote' | 'note' }) {
  const { state, today, c, toast } = useUi();
  const router = useRouter();
  const [i, setI] = useState<BoardItem>(() => item ?? { id: randomUUID(), kind, text: '', r: 0, ...placeNew(b), w: kind === 'quote' ? 640 : 400, h: 200, size: kind === 'quote' ? 88 : 40, color: ['crema', 'arena', 'lavanda'].includes(b.background) ? INKS[5] : INKS[0] });
  const [error, setError] = useState(''), photo = i.kind === 'photo', set = (p: Partial<BoardItem>) => setI((x) => ({ ...x, ...p }));
  /** Con `front`, además lo pone delante o detrás de los demás. */
  function save(front?: boolean) {
    if (!photo && !i.text?.trim()) { setError('Escribe un texto'); return; }
    const n = { ...i, text: i.text?.trim() }, swapped = b.items.map((x) => (x.id === n.id ? n : x));
    try { store.saveBoard({ ...b, items: item ? front === undefined ? swapped : toFront(swapped, n.id, front) : [...b.items, n] }); success(); router.back(); } catch (e) { setError((e as Error).message); }
  }
  return (
    <Form>{!photo && <Field label="Texto" value={i.text} multiline maxLength={400} placeholder={i.kind === 'quote' ? 'Vivir frente al mar' : 'Por qué me importa'} onChangeText={(text) => set({ text })} />}
      {i.kind === 'quote' && <Group label="Color">{INKS.map((x, n) => <Swatch key={x} name={inkNames[n]!} color={x} on={x === i.color} onPress={() => set({ color: x })} />)}</Group>}
      <Group label="Meta vinculada"><Chip label="Ninguna" on={!i.goalId} onPress={() => set({ goalId: undefined })} />{state.goals.map((g) => <Chip key={g.id} label={g.name} on={g.id === i.goalId} onPress={() => set({ goalId: g.id })} />)}</Group>
      <Group label="¿Ya se cumplió?"><Chip label="Todavía no" on={!i.doneOn} onPress={() => set({ doneOn: undefined, real: undefined })} /><Chip label="Sí, se cumplió" on={Boolean(i.doneOn)} onPress={() => set({ doneOn: i.doneOn ?? today })} /></Group>
      {photo && i.doneOn && <Button label={i.real ? 'Cambiar foto real' : 'Agregar foto de cómo ocurrió'} onPress={() => { void importPhotos(1).then(([p]) => p && set({ real: p.id })).catch(() => toast('No se pudo agregar la foto')); }} />}{i.real && <Button label="Quitar foto real" onPress={() => set({ real: undefined })} />}
      <Problem text={error} /><Button label={item ? 'Guardar' : 'Agregar al tablero'} color={c.glow} onPress={() => save()} />{item && <View style={s.wrap}><Pad label="Traer al frente" onPress={() => save(true)} style={{ paddingHorizontal: 18 }} /><Pad label="Enviar atrás" onPress={() => save(false)} style={{ paddingHorizontal: 18 }} /></View>}</Form>
  );
}
