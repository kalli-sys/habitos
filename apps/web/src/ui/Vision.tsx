'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BringToFront, Eraser, ImagePlus, MoreHorizontal, NotebookPen, Pencil, PencilLine, Plus, Quote, Redo2, Rotate3d, SendToBack, Trash2, Undo2 } from 'lucide-react';
import { BACKGROUNDS, BOARD, byYear, formatDay, goalProgress, INKS, inkNames, inkPath, inkWidth, moveTo, photoSize, placeNew, strokeNear, toFront, turn, visionYear, type Board, type BoardItem, type InkStroke } from '@habitos/core';
import { boardImage, BoardView, itemName } from './BoardView';
import { Link, useUi } from './context';
import { Sheet } from './HabitDialogs';
import { Panel } from './panels';
import { importPhoto, usePhoto, volatile } from './photos';

export function Vision() {
  const { state, store, today } = useUi();
  const [open, setOpen] = useState<string | null>(null), [fresh, setFresh] = useState(false);
  const board = state.boards.find((b) => b.id === open);
  useEffect(() => { window.scrollTo(0, 0); }, [open]);
  if (board) return <Editor key={board.id} board={board} onBack={() => setOpen(null)} />;
  const sheet = fresh && <BoardSheet board={{ id: crypto.randomUUID(), name: `Mi visión ${visionYear(today)}`, year: visionYear(today), background: 'noche', items: [], strokes: [], updatedAt: '' }} onClose={() => setFresh(false)} onSave={(b) => { store.saveBoard(b); setFresh(false); setOpen(b.id); }} />;
  const years = byYear(state.boards);
  if (!years.length) return <>{sheet}<div className="card starter"><h3>Pon tu futuro a la vista</h3><p className="muted">Reúne fotos, frases y dibujos de lo que quieres vivir, y vincúlalos con tus metas.</p><button className="btn accent" onClick={() => setFresh(true)}><Plus size={17} />Crear un tablero</button></div></>;
  return (
    <div className="stack">{years.map((y) => <section key={y.year} className="stack">{years.length > 1 && <h2 className="mono">{y.year}</h2>}<div className="boards">{y.boards.map((b) => (
      <button key={b.id} className="cover" onClick={() => setOpen(b.id)} aria-label={`Abrir ${b.name}`}><BoardView board={b} /><b>{b.name}</b></button>))}</div></section>)}
      <button className="btn new-board" onClick={() => setFresh(true)}><Plus size={17} />Nuevo tablero</button>{sheet}</div>
  );
}

type Tool = 'move' | 'pen' | 'erase';
interface Finger { x: number; y: number }

function Editor({ board: b, onBack }: { board: Board; onBack: () => void }) {
  const { store, toast, state, idx, today } = useUi();
  // Se abre para mirarlo; las herramientas aparecen solo al editar.
  const [editing, setEditing] = useState(!b.items.length && !b.strokes.length);
  const [tool, setTool] = useState<Tool>('move'), [ink, setInk] = useState({ color: INKS[0]!, width: 8 });
  const [sel, setSel] = useState<string | null>(null), [live, setLive] = useState<BoardItem | null>(null), [stroke, setStroke] = useState<InkStroke | null>(null);
  const [edit, setEdit] = useState<BoardItem | null>(null), [more, setMore] = useState(false), [image, setImage] = useState(''), [busy, setBusy] = useState(false);
  const [past, setPast] = useState<Board[]>([]), [next, setNext] = useState<Board[]>([]);
  const box = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const item = b.items.find((i) => i.id === sel);

  function save(n: Board) {
    try { store.saveBoard(n); setPast((p) => [...p.slice(-39), b]); setNext([]); return true; } catch (e) { toast((e as Error).message); return false; }
  }
  const put = (i: BoardItem) => save({ ...b, items: b.items.some((x) => x.id === i.id) ? b.items.map((x) => (x.id === i.id ? i : x)) : [...b.items, i] });
  function step(from: Board[], setFrom: typeof setPast, setTo: typeof setPast) {
    const n = from[from.length - 1]; if (!n) return;
    setFrom(from.slice(0, -1)); setTo((t) => [...t, b]); store.saveBoard(n); if (!n.items.some((i) => i.id === sel)) setSel(null);
  }
  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let n = b; const errors: string[] = [];
    for (const f of [...files].slice(0, 12)) {
      try { const p = await importPhoto(f); n = { ...n, items: [...n.items, { id: crypto.randomUUID(), kind: 'photo', photo: p.id, r: 0, ...placeNew(n), ...photoSize(p.w, p.h) }] }; } catch (e) { errors.push((e as Error).message); }
    }
    setBusy(false);
    if (n !== b && save(n)) { setTool('move'); setSel(n.items[n.items.length - 1]!.id); }
    if (errors.length) toast(errors[0]!); else if (volatile) toast('Este navegador no deja guardar fotos: se perderán al cerrar la página.');
  }

  // Gestos: un dedo mueve, dos dedos escalan y giran, y la perilla hace lo mismo con ratón o lápiz.
  const fingers = useRef(new Map<number, Finger>());
  const act = useRef<{ base: BoardItem; now: BoardItem; from: Finger; pair?: { d: number; a: number }; knob?: { d: number; a: number }; moved: boolean } | null>(null);
  const line = useRef<InkStroke | null>(null), wiped = useRef<Set<string>>(new Set());
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const at = (e: Finger): Finger => { const r = box.current!.getBoundingClientRect(), k = BOARD.w / r.width; return { x: (e.x - r.left) * k, y: (e.y - r.top) * k }; };
  const polar = (p: Finger, q: Finger) => ({ d: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)), a: (Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI });

  function down(e: React.PointerEvent) {
    const p = at({ x: e.clientX, y: e.clientY }), target = e.target as HTMLElement;
    if (tool !== 'move') {
      if (fingers.current.size) return;
      e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, p);
      if (tool === 'pen') { line.current = { id: crypto.randomUUID(), color: ink.color, width: ink.width, points: [[Math.round(p.x), Math.round(p.y), e.pointerType === 'pen' ? e.pressure : 0.5]] }; setStroke(line.current); } else wipe(p);
      return;
    }
    const id = target.closest<HTMLElement>('[data-item]')?.dataset.item, knob = target.closest('[data-knob]');
    if (fingers.current.size === 1 && act.current) {
      fingers.current.set(e.pointerId, p); e.currentTarget.setPointerCapture(e.pointerId);
      const [x, y] = [...fingers.current.values()] as [Finger, Finger]; act.current = { ...act.current, base: act.current.now, pair: polar(y, x) }; return;
    }
    const it = knob ? item : b.items.find((i) => i.id === id);
    if (!it) { setSel(null); return; }
    setSel(it.id); fingers.current.set(e.pointerId, p); e.currentTarget.setPointerCapture(e.pointerId);
    act.current = { base: it, now: it, from: p, moved: false, ...(knob && { knob: polar(p, it) }) };
  }
  function wipe(p: Finger) {
    const hit = b.strokes.filter((s) => !wiped.current.has(s.id) && strokeNear(s, p.x, p.y));
    if (hit.length) { hit.forEach((s) => wiped.current.add(s.id)); setHidden(new Set(wiped.current)); }
  }
  function move(e: React.PointerEvent) {
    if (!fingers.current.has(e.pointerId)) return;
    const p = at({ x: e.clientX, y: e.clientY }); fingers.current.set(e.pointerId, p);
    if (line.current) {
      // Los eventos agrupados traen los puntos intermedios del lápiz: sin ellos las curvas rápidas salen quebradas.
      const more = e.nativeEvent.getCoalescedEvents?.() ?? [], all = more.length ? more : [e.nativeEvent];
      const points = [...line.current.points];
      for (const q of all) { const z = at({ x: q.clientX, y: q.clientY }), l = points[points.length - 1]!; if (points.length < 5000 && Math.hypot(z.x - l[0], z.y - l[1]) > 2) points.push([Math.round(z.x), Math.round(z.y), q.pointerType === 'pen' ? Math.round(q.pressure * 100) / 100 : 0.5]); }
      line.current = { ...line.current, points }; setStroke(line.current); return;
    }
    if (tool === 'erase') { wipe(p); return; }
    const a = act.current; if (!a) return;
    if (a.pair && fingers.current.size > 1) { const [x, y] = [...fingers.current.values()] as [Finger, Finger], q = polar(y, x); a.now = turn(a.base, q.d / a.pair.d, q.a - a.pair.a); }
    else if (a.knob) { const q = polar(p, a.base); a.now = turn(a.base, q.d / a.knob.d, q.a - a.knob.a); }
    else if (a.pair) return;
    else { if (!a.moved && Math.hypot(p.x - a.from.x, p.y - a.from.y) < 8) return; a.now = moveTo(a.base, a.base.x + p.x - a.from.x, a.base.y + p.y - a.from.y); }
    a.moved = true; setLive(a.now);
  }
  function up(e: React.PointerEvent) {
    if (!fingers.current.delete(e.pointerId)) return;
    if (line.current) { save({ ...b, strokes: [...b.strokes, line.current] }); line.current = null; setStroke(null); return; }
    if (tool === 'erase') { if (wiped.current.size) save({ ...b, strokes: b.strokes.filter((s) => !wiped.current.has(s.id)) }); wiped.current = new Set(); setHidden(new Set()); return; }
    if (fingers.current.size) return;
    const a = act.current; act.current = null; setLive(null);
    if (a?.moved) put(a.now);
  }
  function key(e: React.KeyboardEvent) {
    const id = (e.target as HTMLElement).dataset?.item, it = b.items.find((i) => i.id === id); if (!it) return;
    const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
    if (d) put(moveTo(it, it.x + d[0]!, it.y + d[1]!)); else if (e.key === '+') put(turn(it, 1.1, 0)); else if (e.key === '-') put(turn(it, 1 / 1.1, 0)); else if (e.key === 'Enter' || e.key === ' ') setSel(it.id); else if (e.key === 'Delete' || e.key === 'Backspace') drop(it); else return;
    e.preventDefault();
  }
  const drop = (it: BoardItem) => { if (save({ ...b, items: b.items.filter((i) => i.id !== it.id) })) { setSel(null); toast('Elemento quitado', () => store.saveBoard({ ...b })); } };
  const text = (kind: 'quote' | 'note') => { setTool('move'); setEdit({ id: crypto.randomUUID(), kind, text: '', r: 0, ...placeNew(b), w: kind === 'quote' ? 640 : 400, h: 200, size: kind === 'quote' ? 88 : 40, color: ['crema', 'arena', 'lavanda'].includes(b.background) ? INKS[5] : INKS[0] }); };
  const shown = live ?? item, linked = item && state.goals.find((g) => g.id === item.goalId), view = hidden.size ? { ...b, strokes: b.strokes.filter((s) => !hidden.has(s.id)) } : b;
  const finish = () => { setSel(null); if (tool === 'move') setEditing(false); else setTool('move'); };
  const top = <div className="studio-top"><button className="icon-btn" aria-label="Volver a los tableros" onClick={onBack}><ArrowLeft size={20} strokeWidth={1.7} /></button><b>{b.name}</b>
    {editing ? <>{past.length > 0 && <button className="icon-btn" aria-label="Deshacer" onClick={() => step(past, setPast, setNext)}><Undo2 size={19} strokeWidth={1.7} /></button>}{next.length > 0 && <button className="icon-btn" aria-label="Rehacer" onClick={() => step(next, setNext, setPast)}><Redo2 size={19} strokeWidth={1.7} /></button>}
      <button className="icon-btn" aria-label="Opciones del tablero" onClick={() => setMore(true)}><MoreHorizontal size={20} strokeWidth={1.7} /></button><button className="btn accent" onClick={finish}>Listo</button></>
      : <button className="btn" onClick={() => { setSel(null); setEditing(true); }}>Editar</button>}</div>;
  if (!editing) return (
    <div className="studio">{top}
      <div className="easel"><BoardView board={b} selected={sel} onClick={(e) => setSel((e.target as HTMLElement).closest<HTMLElement>('[data-item]')?.dataset.item ?? null)} onKeyDown={(e) => { const id = (e.target as HTMLElement).dataset.item; if (id && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSel(id); } }} /></div>
      <p className="caption" aria-live="polite">{item?.doneOn ? `Se cumplió el ${formatDay(item.doneOn, { day: 'numeric', month: 'long', year: 'numeric' })}` : linked ? <Link tab="metas" sub="objetivos">{linked.name}<span>{goalProgress(linked, state.habits, idx, today).pct}%</span></Link> : !item && b.items.some((i) => i.goalId) ? 'Toca una foto para ver su meta' : ''}</p>
    </div>
  );
  return (
    <div className="studio" data-edit>{top}
      <div ref={box} className="easel" data-tool={tool} onKeyDown={key}>
        <BoardView board={view} live={live} selected={sel} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {stroke && <svg className="ink" viewBox={`0 0 ${BOARD.w} ${BOARD.h}`} aria-hidden><path d={inkPath(stroke)} stroke={stroke.color} strokeWidth={inkWidth(stroke)} /></svg>}
          {shown && tool === 'move' && <Knob i={shown} box={box} />}
          {!b.items.length && !b.strokes.length && !stroke && <p className="blank">Agrega una foto o escribe una frase para empezar.</p>}
        </BoardView>
      </div>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { void add(e.target.files).finally(() => { if (file.current) file.current.value = ''; }); }} />
      {tool !== 'move' ? <div className="studio-bar"><div className="swatches" role="group" aria-label="Color">{INKS.map((c, n) => <button key={c} aria-label={inkNames[n]} aria-pressed={tool === 'pen' && ink.color === c} style={{ background: c }} onClick={() => { setInk({ ...ink, color: c }); setTool('pen'); }} />)}</div>
        <div className="tools-row">{([[4, 'Fino'], [8, 'Medio'], [18, 'Grueso']] as const).map(([w, l]) => <button key={w} aria-label={`Trazo ${l.toLowerCase()}`} aria-pressed={tool === 'pen' && ink.width === w} onClick={() => { setInk({ ...ink, width: w }); setTool('pen'); }}><i style={{ width: 4 + w, height: 4 + w }} /></button>)}<button aria-label="Borrador" aria-pressed={tool === 'erase'} onClick={() => setTool('erase')}><Eraser size={20} strokeWidth={1.6} /></button></div></div>
        : item ? <div className="tools-row"><button onClick={() => setEdit(item)}><PencilLine size={21} strokeWidth={1.5} />Editar</button><button onClick={() => drop(item)}><Trash2 size={21} strokeWidth={1.5} />Quitar</button></div>
          : <div className="tools-row"><button disabled={busy} onClick={() => file.current?.click()}><ImagePlus size={21} strokeWidth={1.5} />{busy ? 'Agregando…' : 'Fotos'}</button><button onClick={() => text('quote')}><Quote size={21} strokeWidth={1.5} />Frase</button><button onClick={() => text('note')}><NotebookPen size={21} strokeWidth={1.5} />Nota</button><button onClick={() => { setSel(null); setTool('pen'); }}><Pencil size={21} strokeWidth={1.5} />Dibujar</button></div>}
      {edit && <ItemSheet item={edit} isNew={!b.items.some((i) => i.id === edit.id)} onClose={() => setEdit(null)} onSave={(i) => { if (put(i)) { setSel(i.id); setEdit(null); } }}
        onOrder={(i, front) => { if (save({ ...b, items: toFront(b.items.map((x) => (x.id === i.id ? i : x)), i.id, front) })) setEdit(null); }} />}
      {more && <BoardSheet board={b} onClose={() => setMore(false)} onSave={(n) => { if (save(n)) setMore(false); }} onExport={() => { setMore(false); void boardImage(b).then(setImage).catch(() => toast('No se pudo crear la imagen')); }}
        onRemove={() => { const before = state; store.removeBoard(b.id); toast('Tablero eliminado', () => store.replace(before)); onBack(); }} />}
      {image && <ImageSheet url={image} name={b.name} onClose={() => setImage('')} />}
    </div>
  );
}

/** Perilla en la esquina: arrastrarla cambia tamaño y giro a la vez. La altura del texto se mide en pantalla. */
function Knob({ i, box }: { i: BoardItem; box: React.RefObject<HTMLDivElement | null> }) {
  const [h, setH] = useState(i.h);
  useEffect(() => { if (i.kind === 'photo') { setH(i.h); return; } const el = box.current?.querySelector<HTMLElement>(`[data-item="${i.id}"]`); if (el && box.current) setH((el.offsetHeight * BOARD.w) / box.current.clientWidth); }, [i, box]);
  const t = (i.r * Math.PI) / 180, x = i.w / 2, y = h / 2;
  const px = Math.min(970, Math.max(30, i.x + x * Math.cos(t) - y * Math.sin(t))), py = Math.min(1220, Math.max(30, i.y + x * Math.sin(t) + y * Math.cos(t)));
  return <span data-knob className="knob-turn" style={{ left: `${px / 10}%`, top: `${(py / BOARD.h) * 100}%` }} title="Arrastra para girar y cambiar el tamaño"><Rotate3d size={16} aria-hidden /></span>;
}

function ItemSheet({ item, isNew, onSave, onOrder, onClose }: { item: BoardItem; isNew: boolean; onSave: (i: BoardItem) => void; /** Guarda y lo pone delante o detrás de los demás. */ onOrder: (i: BoardItem, front: boolean) => void; onClose: () => void }) {
  const { state, today, toast } = useUi();
  const [i, setI] = useState(item), [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null), real = usePhoto(i.real);
  const set = (p: Partial<BoardItem>) => setI((x) => ({ ...x, ...p }));
  const photo = i.kind === 'photo', goal = state.goals.find((g) => g.id === i.goalId);
  return (
    <Sheet title={photo ? itemName(i, goal?.name) : i.kind === 'quote' ? 'Frase' : 'Nota'} onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); if (!photo && !i.text?.trim()) { setError('Escribe un texto'); return; } onSave({ ...i, text: i.text?.trim() }); }}>
      {!photo && <label className="field">Texto<textarea id="v-text" rows={3} autoFocus={isNew} maxLength={400} value={i.text} placeholder={i.kind === 'quote' ? 'Vivir frente al mar' : 'Por qué me importa'} onChange={(e) => set({ text: e.target.value })} /></label>}
      {i.kind === 'quote' && <fieldset><legend>Color</legend><div className="swatches">{INKS.map((c, n) => <button type="button" key={c} aria-label={inkNames[n]} aria-pressed={i.color === c} style={{ background: c }} onClick={() => set({ color: c })} />)}</div></fieldset>}
      <label className="field">Meta vinculada<select id="v-goal" value={i.goalId ?? ''} onChange={(e) => set({ goalId: e.target.value || undefined })}><option value="">Ninguna</option>{state.goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <button type="button" className="switch" role="switch" aria-checked={Boolean(i.doneOn)} onClick={() => set(i.doneOn ? { doneOn: undefined, real: undefined } : { doneOn: today })}><span>Ya se cumplió</span><i /></button>
      {i.doneOn && photo && <div className="row">{real && <span className="thumb" style={{ backgroundImage: `url(${real})` }} />}<button type="button" className="btn" onClick={() => file.current?.click()}><ImagePlus size={16} />{i.real ? 'Cambiar foto real' : 'Agregar foto de cómo ocurrió'}</button>{i.real && <button type="button" className="btn" onClick={() => set({ real: undefined })}>Quitar foto real</button>}
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importPhoto(f).then((p) => set({ real: p.id })).catch((x: Error) => toast(x.message)); e.target.value = ''; }} /></div>}
      {error && <p className="error" role="alert">{error}</p>}<button className="btn accent wide">{isNew ? 'Agregar al tablero' : 'Guardar'}</button>
      {!isNew && <div className="row"><button type="button" className="btn" onClick={() => onOrder(i, true)}><BringToFront size={16} />Traer al frente</button><button type="button" className="btn" onClick={() => onOrder(i, false)}><SendToBack size={16} />Enviar atrás</button></div>}</form></Sheet>
  );
}

function BoardSheet({ board, onSave, onClose, onExport, onRemove }: { board: Board; onSave: (b: Board) => void; onClose: () => void; onExport?: () => void; onRemove?: () => void }) {
  const [b, setB] = useState(board), [year, setYear] = useState(String(board.year)), [sure, setSure] = useState(false), [error, setError] = useState('');
  return (
    <Sheet title={onRemove ? 'Tu tablero' : 'Nuevo tablero'} onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); if (!b.name.trim()) { setError('Escribe un nombre'); return; } if (!/^2[01]\d\d$/.test(year)) { setError('Escribe un año válido'); return; } onSave({ ...b, year: Number(year) }); }}>
      <div className="cols"><label className="field">Nombre<input id="b-name" value={b.name} maxLength={60} onChange={(e) => setB({ ...b, name: e.target.value })} /></label><label className="field">Año<input id="b-year" inputMode="numeric" value={year} maxLength={4} onChange={(e) => setYear(e.target.value)} /></label></div>
      <fieldset><legend>Fondo</legend><div className="swatches big">{BACKGROUNDS.map((x) => <button type="button" key={x.id} aria-label={x.name} aria-pressed={b.background === x.id} style={{ background: `linear-gradient(160deg,${x.from},${x.to})` }} onClick={() => setB({ ...b, background: x.id })} />)}</div></fieldset>
      {error && <p className="error" role="alert">{error}</p>}<button className="btn accent wide">{onRemove ? 'Guardar' : 'Crear tablero'}</button>
      {onExport && <button type="button" className="btn" onClick={onExport}>Guardar como imagen</button>}
      {onRemove && (sure ? <div className="row"><span>¿Eliminar este tablero?</span><button type="button" className="btn danger" onClick={onRemove}>Sí, eliminar</button><button type="button" className="btn" onClick={() => setSure(false)}>Cancelar</button></div> : <button type="button" className="btn danger" onClick={() => setSure(true)}>Eliminar tablero</button>)}</form></Sheet>
  );
}

function ImageSheet({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  const { host } = useUi();
  // eslint-disable-next-line @next/next/no-img-element -- imagen generada en el dispositivo
  return <Sheet title="Tu tablero en imagen" onClose={onClose}><div className="form"><img className="export" src={url} alt={name} />{host.files ? <a className="btn accent wide" href={url} download={`${name}.jpg`}>Descargar</a> : <p className="muted">Mantén presionada la imagen, o haz clic derecho, para guardarla.</p>}</div></Sheet>;
}

export function VisionCard() {
  const { state } = useUi();
  const b = [...state.boards].sort((x, y) => (x.updatedAt < y.updatedAt ? 1 : -1))[0];
  return <Panel title="Vision Board" meta={<Link tab="metas" sub="vision">abrir</Link>}>{b ? <BoardView board={b} /> : <><p className="muted">Reúne fotos y frases de lo que quieres vivir.</p><Link tab="metas" sub="vision" className="btn">Crear un tablero</Link></>}</Panel>;
}
