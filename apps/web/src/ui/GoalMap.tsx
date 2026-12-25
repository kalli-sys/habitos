'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Maximize, Trash2 } from 'lucide-react';
import { goalProgress, type MapNode } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';

interface Placed { n: MapNode; x: number; y: number; side: 1 | -1; depth: number; from?: Placed; kids: number }
const COL = 178, ROW = 54;

/** Coloca las ramas de una burbuja a izquierda y derecha, sin encimarlas. */
function branches(root: MapNode, all: MapNode[]): Placed[] {
  const kids = (id: string) => all.filter((n) => n.parent === id);
  const height = (n: MapNode): number => (n.closed ? 1 : Math.max(1, kids(n.id).reduce((a, k) => a + height(k), 0)));
  const out: Placed[] = [], first = kids(root.id), half = Math.ceil(first.length / 2);
  const place = (list: MapNode[], side: 1 | -1, depth: number, mid: number, from?: Placed) => {
    let y = mid - (list.reduce((a, k) => a + height(k), 0) * ROW) / 2;
    for (const n of list) {
      const h = height(n) * ROW, own = kids(n.id);
      const p: Placed = { n, side, depth, from, kids: own.length, x: n.x ?? side * (190 + (depth - 1) * COL), y: n.y ?? y + h / 2 };
      out.push(p); y += h;
      if (!n.closed) place(own, side, depth + 1, p.y, p);
    }
  };
  place(first.slice(0, half), 1, 1, 0); place(first.slice(half), -1, 1, 0);
  return out;
}

export function GoalMap() {
  const { state, store, idx, today, toast, editGoal } = useUi();
  const nodes = state.map, root = nodes.find((n) => !n.parent);
  const [focus, setFocus] = useState<string | null>(null);
  const [edit, setEdit] = useState<MapNode | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [live, setLive] = useState<{ id: string; x: number; y: number } | null>(null);
  const [slim, setSlim] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const ideas = nodes.filter((n) => n.parent === root?.id);
  const center = nodes.find((n) => n.id === focus && n.id !== root?.id) ?? root;
  const overview = center === root;

  const placed = useMemo<Placed[]>(() => {
    if (!root || !center) return [];
    if (!overview) return branches(center, nodes);
    // En pantallas angostas el círculo se vuelve óvalo para aprovechar el alto.
    const grow = Math.max(1, ideas.length / 6), rx = (slim ? 136 : 222) * grow, ry = (slim ? 200 : 214) * grow;
    return ideas.map((n, i) => { const t = (i / ideas.length) * 2 * Math.PI - Math.PI / 2; return { n, x: n.x ?? Math.cos(t) * rx, y: n.y ?? Math.sin(t) * ry, side: 1, depth: 1, kids: nodes.filter((k) => k.parent === n.id).length }; });
  }, [nodes, root, center, overview, ideas, slim]);
  const pos = (p: Placed) => (live?.id === p.n.id ? { ...p, x: live.x, y: live.y } : p);

  const fit = useRef(() => {});
  fit.current = () => {
    const b = box.current; if (!b) return;
    const pad = overview ? (slim ? 66 : 86) : 95;
    const xs = [-90, 90, ...placed.flatMap((p) => [p.x - pad, p.x + pad])], ys = [-90, 90, ...placed.flatMap((p) => [p.y - (overview ? 86 : 30), p.y + (overview ? 86 : 30)])];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min(1.15, Math.max(0.35, Math.min((b.clientWidth - 24) / (x1 - x0), (b.clientHeight - 24) / (y1 - y0))));
    setView({ k, x: -((x0 + x1) / 2) * k, y: -((y0 + y1) / 2) * k });
  };
  useEffect(() => { fit.current(); const o = new ResizeObserver(() => { setSlim((box.current?.clientWidth ?? 999) < 560); fit.current(); }); if (box.current) o.observe(box.current); return () => o.disconnect(); }, [center?.id, slim]);
  const zoom = (f: number, cx = 0, cy = 0) => setView((v) => { const k = Math.min(2.4, Math.max(0.3, v.k * f)), g = k / v.k; return { k, x: cx - (cx - v.x) * g, y: cy - (cy - v.y) * g }; });
  useEffect(() => {
    // React registra «wheel» como pasivo, y aquí hay que impedir el desplazamiento de la página.
    const b = box.current; if (!b) return;
    const on = (e: WheelEvent) => { e.preventDefault(); const r = b.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); };
    b.addEventListener('wheel', on, { passive: false });
    return () => b.removeEventListener('wheel', on);
  }, [Boolean(root)]);

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const act = useRef<{ p?: Placed; sun?: boolean; moved: boolean; sx: number; sy: number } | null>(null);
  function down(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest('[data-tool]')) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    box.current!.setPointerCapture(e.pointerId);
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-node]')?.dataset.node;
    if (fingers.current.size === 1) act.current = { p: placed.find((p) => p.n.id === id), sun: id === center!.id, moved: false, sx: e.clientX, sy: e.clientY };
    else { act.current = { moved: true, sx: 0, sy: 0 }; setLive(null); }
  }
  function move(e: React.PointerEvent) {
    const last = fingers.current.get(e.pointerId), a = act.current; if (!last || !a) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (fingers.current.size === 2) {
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1], r = box.current!.getBoundingClientRect();
      const d = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y);
      zoom(d(cur) / Math.max(1, d(last)), (cur.x + other.x) / 2 - r.left - r.width / 2, (cur.y + other.y) / 2 - r.top - r.height / 2);
    } else {
      if (!a.moved && Math.hypot(cur.x - a.sx, cur.y - a.sy) < 6) return;
      a.moved = true;
      if (a.p) setLive({ id: a.p.n.id, x: a.p.x + (cur.x - a.sx) / view.k, y: a.p.y + (cur.y - a.sy) / view.k });
      else setView((v) => ({ ...v, x: v.x + cur.x - last.x, y: v.y + cur.y - last.y }));
    }
    fingers.current.set(e.pointerId, cur);
  }
  function up(e: React.PointerEvent) {
    if (!fingers.current.delete(e.pointerId)) return;
    const a = act.current;
    if (fingers.current.size) return;
    act.current = null;
    if (a?.moved && live) store.saveNode({ ...nodes.find((n) => n.id === live.id)!, x: Math.round(live.x), y: Math.round(live.y) });
    // El lienzo captura el puntero, así que el toque se resuelve aquí y no en cada burbuja.
    else if (a && !a.moved && e.type === 'pointerup') { if (a.sun) setEdit(center!); else if (a.p) { if (overview) setFocus(a.p.n.id); else setEdit(a.p.n); } }
    setLive(null);
  }
  const press = (f: () => void) => ({ onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } } });
  function add(parent: MapNode) {
    const n: MapNode = { id: crypto.randomUUID(), parent: parent.id, label: 'Nueva idea', updatedAt: '' };
    if (parent.closed) store.saveNode({ ...parent, closed: false });
    store.saveNode(n); setEdit(n);
  }

  if (!root || !center) {
    const year = Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0);
    return <div className="card starter"><h3>Tu mapa empieza con una idea</h3><p className="muted">Pon en el centro tu enfoque del año y alrededor las áreas que quieres mover.</p>
      <button className="btn accent" onClick={() => { const id = crypto.randomUUID(); store.saveNode({ id, label: `Mi enfoque ${year}`, updatedAt: '' }); ['Salud', 'Aprendizaje', 'Relaciones', 'Bienestar', 'Creatividad'].forEach((label) => store.saveNode({ id: crypto.randomUUID(), parent: id, label, updatedAt: '' })); }}>Crear mi mapa</button></div>;
  }
  const pct = (n: MapNode) => { const g = state.goals.find((x) => x.id === n.goalId); return g ? goalProgress(g, state.habits, idx, today).pct : null; };
  const cp = pct(center);
  return (
    <div className="map-wrap">
      <div className="chips scrollx"><button className="chip" aria-pressed={overview} onClick={() => setFocus(null)}>Vista completa</button>{ideas.map((n, i) => <button key={n.id} className="chip" aria-pressed={center.id === n.id} onClick={() => setFocus(n.id)}><small className="mono">{i + 1}</small>{n.label}</button>)}</div>
      <div className={`canvas card ${slim ? 'slim' : ''}`} ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="world" style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.k})` }}>
          <svg className="links" aria-hidden>{placed.map((q) => { const p = pos(q); if (overview) return <line key={p.n.id} x2={p.x} y2={p.y} />;
            const f = p.from ? pos(p.from) : { x: 0, y: 0 }, dir = p.x >= f.x ? 1 : -1, x1 = f.x + dir * (p.from ? 40 : 60), x2 = p.x - dir * 40, m = (x1 + x2) / 2;
            return <path key={p.n.id} d={`M${x1} ${f.y}C${m} ${f.y} ${m} ${p.y} ${x2} ${p.y}`} />; })}</svg>
          <div className="sun" data-node={center.id} role="button" tabIndex={0} aria-label={`${center.label}. Editar`} {...press(() => setEdit(center))}><b>{center.label}</b><small className="mono">{cp !== null ? `${cp}%` : overview ? `${ideas.length} ${ideas.length === 1 ? 'idea' : 'ideas'}` : `${placed.length} ramas`}</small></div>
          <button data-tool className="sun-add" aria-label={`Agregar a ${center.label}`} onClick={() => add(center)}><Plus size={18} strokeWidth={2.6} /></button>
          {placed.map((q, i) => { const p = pos(q), g = pct(p.n), at = { left: p.x, top: p.y }; return overview
            ? <div key={p.n.id} className="planet" data-node={p.n.id} style={{ ...at, '--p': (g ?? 0) / 100 } as React.CSSProperties} role="button" tabIndex={0} aria-label={`${p.n.label}. Abrir`} {...press(() => setFocus(p.n.id))}>
                {g !== null && <svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="49" pathLength={100} strokeDasharray={`${g} 100`} transform="rotate(-90 50 50)" /></svg>}
                <i className="mono">{i + 1}</i><b>{p.n.label}</b><small className="mono">{g !== null ? `${g}%` : p.kids ? `${p.kids} ${p.kids === 1 ? 'rama' : 'ramas'}` : 'Ábrela'}</small></div>
            : <div key={p.n.id} className="leaf" style={at} data-side={p.side}><div className="leaf-in" data-node={p.n.id} role="button" tabIndex={0} aria-label={`${p.n.label}. Editar`} {...press(() => setEdit(p.n))}>{p.n.label}{g !== null && <small className="mono">{g}%</small>}</div>
                {p.kids > 0 && p.n.closed ? <button data-tool className="twig mono" aria-label={`Expandir ${p.n.label}`} onClick={() => store.saveNode({ ...p.n, closed: false })}>{p.kids}</button> : <button data-tool className="twig" aria-label={`Agregar a ${p.n.label}`} onClick={() => add(p.n)}><Plus size={13} /></button>}</div>; })}
        </div>
        <div className="tools" data-tool><button className="round" aria-label="Alejar" onClick={() => zoom(0.8)}><Minus size={17} /></button><button className="round" aria-label="Ajustar a la pantalla" onClick={() => fit.current()}><Maximize size={15} /></button><button className="round" aria-label="Acercar" onClick={() => zoom(1.25)}><Plus size={17} /></button></div>
      </div>
      <p className="mono hint">{overview ? 'Toca una burbuja para abrirla y arrástrala para moverla.' : 'Toca una rama para editarla. Pellizca para acercar.'}</p>
      {edit && <NodeSheet key={edit.id} node={edit} root={edit.id === root.id} kids={nodes.filter((n) => n.parent === edit.id).length} onClose={() => setEdit(null)} onRemove={() => { const before = store.getState(); if (focus === edit.id) setFocus(null); store.removeNode(edit.id); toast(`${edit.label} quitada del mapa`, () => store.replace(before)); setEdit(null); }} onGoal={(seed) => { setEdit(null); editGoal(null, seed); }} />}
    </div>
  );
}

function NodeSheet({ node, root, kids, onClose, onRemove, onGoal }: { node: MapNode; root: boolean; kids: number; onClose: () => void; onRemove: () => void; onGoal: (seed: string) => void }) {
  const { state, store } = useUi();
  const [label, setLabel] = useState(node.label), [goalId, setGoalId] = useState(node.goalId ?? ''), [closed, setClosed] = useState(Boolean(node.closed)), [error, setError] = useState('');
  return (
    <Sheet title={root ? 'Centro del mapa' : 'Editar idea'} onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); try { store.saveNode({ ...node, label, closed, goalId: goalId || undefined }); onClose(); } catch (x) { setError((x as Error).message); } }}>
      <label className="field">Nombre<input id="n-label" value={label} maxLength={60} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setLabel(e.target.value)} /></label>
      <label className="field">Meta vinculada<select id="n-goal" value={goalId} onChange={(e) => setGoalId(e.target.value)}><option value="">Ninguna</option>{state.goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <div className="row"><button type="button" className="btn" onClick={() => onGoal(label)}>Crear una meta con esta idea</button>
        {!root && kids > 0 && <button type="button" className="btn" aria-pressed={closed} onClick={() => setClosed(!closed)}>{closed ? 'Expandir ramas' : 'Contraer ramas'}</button>}
        {(node.x !== undefined) && <button type="button" className="btn" onClick={() => { store.saveNode({ ...node, x: undefined, y: undefined }); onClose(); }}>Acomodar sola</button>}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn accent wide">Guardar</button>
      {!root && <button type="button" className="btn danger" onClick={onRemove}><Trash2 size={16} />Quitar{kids > 0 && ' con sus ramas'}</button>}
    </form></Sheet>
  );
}
