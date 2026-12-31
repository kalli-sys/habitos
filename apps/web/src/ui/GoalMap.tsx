'use client';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronsUpDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { branchesOf, formatNumber, goalProgress, homesFor, mapProgress, type MapNode } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { Pages } from './Pages';

/** El enfoque al centro y sus áreas alrededor. Al elegir una, el círculo gira hacia ella y se abren su meta y sus ideas. */
export function GoalMap() {
  const { state, store, idx, today, toast, editGoal } = useUi();
  const nodes = state.map, root = nodes.find((n) => !n.parent);
  const [edit, setEdit] = useState(''), node = nodes.find((n) => n.id === edit), [pick, setPick] = useState(''), [page, setPage] = useState(0);
  function add(parent: MapNode) {
    const id = crypto.randomUUID();
    if (parent.closed) store.saveNode({ ...parent, closed: false });
    store.saveNode({ id, parent: parent.id, label: 'Nueva idea', updatedAt: '' }); setEdit(id);
    // Un área nueva queda elegida en el círculo.
    if (!parent.parent) { setPick(id); setPage(Math.floor(branchesOf(nodes, parent.id).length / AROUND)); }
  }
  if (!root) {
    const year = Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0);
    return <div className="card starter"><h3>Tu mapa empieza con una idea</h3><p className="muted">Escribe tu enfoque del año y de ahí saca las áreas que quieres mover.</p>
      <button className="btn accent" onClick={() => { const id = crypto.randomUUID(); store.saveNode({ id, label: `Mi enfoque ${year}`, updatedAt: '' }); ['Salud', 'Aprendizaje', 'Relaciones', 'Bienestar', 'Creatividad'].forEach((label) => store.saveNode({ id: crypto.randomUUID(), parent: id, label, updatedAt: '' })); }}>Crear mi mapa</button></div>;
  }
  const goalOf = (n: MapNode) => { const g = state.goals.find((x) => x.id === n.goalId); return g && { g, p: goalProgress(g, state.habits, idx, today) }; };
  const areas = branchesOf(nodes, root.id), all = mapProgress(state, idx, today);
  // Cada vuelta del círculo muestra hasta diez áreas; con más, un botón pasa a las siguientes.
  const turns = Math.max(1, Math.ceil(areas.length / AROUND)), turn = Math.min(page, turns - 1), shown = areas.slice(turn * AROUND, (turn + 1) * AROUND);
  const on = pick === root.id ? null : shown.find((n) => n.id === pick) ?? shown[0] ?? null, slots = shown.length + 1;
  const spin = -(on ? shown.indexOf(on) : 0) * (360 / slots), total = goalOf(on ?? root), kids = on ? branchesOf(nodes, on.id) : [];

  const idea = (n: MapNode): React.ReactNode => {
    const goal = goalOf(n), own = branchesOf(nodes, n.id);
    return (
      <li key={n.id}><div className="o-idea"><button className="o-name" onClick={() => setEdit(n.id)} aria-label={`${n.label}. Editar`}>{n.label}{goal && <small>{goal.p.pct}%</small>}</button>
        {own.length > 0 && <button className="o-fold" aria-expanded={!n.closed} aria-label={`${n.closed ? 'Mostrar' : 'Ocultar'} las ideas de ${n.label}`} onClick={() => store.saveNode({ ...n, closed: !n.closed })}>{n.closed && own.length}<ChevronDown size={16} aria-hidden /></button>}
        <button className="o-more" aria-label={`Agregar una idea a ${n.label}`} onClick={() => add(n)}><Plus size={16} strokeWidth={1.6} /></button></div>
        {!n.closed && own.length > 0 && <ul>{own.map(idea)}</ul>}</li>
    );
  };
  return (
    <div className="orbit" data-on={Boolean(on)}>
      <div className="o-map" style={{ '--n': slots } as React.CSSProperties}>
        <div className="o-stage"><i className="o-ring" aria-hidden />{on && <i className="o-link" aria-hidden />}
          <button className="o-core" aria-pressed={!on} onClick={() => setPick(root.id)} aria-label={`${root.label}${all.goals ? `, ${all.pct} por ciento` : ''}`}><Dial pct={all.pct} /><strong>{all.goals ? <>{all.pct}<sup>%</sup></> : <Plus size={26} strokeWidth={1.3} />}</strong><span>{root.label}</span></button>
          <ul className="o-spin" style={{ '--spin': `${spin}deg` } as React.CSSProperties}>
            {shown.map((n, i) => { const g = goalOf(n); return <li key={n.id} style={{ '--at': `${(i * 360) / slots}deg` } as React.CSSProperties}><button className="o-area" aria-pressed={n === on} aria-label={`${n.label}${g ? `, ${g.p.pct} por ciento` : ', sin meta'}`} onClick={() => setPick(n.id)}><span className="o-disc"><Ring pct={g?.p.pct ?? 0} />{g ? (g.p.done ? <Check size={20} strokeWidth={2.2} aria-hidden /> : <b>{g.p.pct}</b>) : <i />}</span><em>{n.label}</em></button></li>; })}
            <li style={{ '--at': `${(shown.length * 360) / slots}deg` } as React.CSSProperties}><button className="o-area o-new" aria-label="Agregar un área" onClick={() => add(root)}><span className="o-disc"><Plus size={18} strokeWidth={1.6} /></span></button></li></ul></div>
        {turns > 1 && <button className="btn" onClick={() => { const next = (turn + 1) % turns; setPage(next); setPick(areas[next * AROUND]!.id); }}>Ver otras áreas ({turn + 1} de {turns})</button>}</div>
      <section className="card o-panel" key={`ficha-${(on ?? root).id}`} aria-live="polite">
        <header><h3>{(on ?? root).label}</h3><button className="icon-btn" aria-label={`Editar ${(on ?? root).label}`} onClick={() => setEdit((on ?? root).id)}><Pencil size={18} strokeWidth={1.6} /></button></header>
        {on ? (total ? <div className="o-goal"><span>{total.g.name}</span><em>{total.p.pct}%</em><span className="bar"><i style={{ width: `${total.p.pct}%` }} /></span></div> : <button className="linkish" onClick={() => setEdit(on.id)}>Vincular una meta</button>)
          : <p className="muted">{all.goals ? `Promedio de ${formatNumber(all.goals)} ${all.goals === 1 ? 'meta' : 'metas'}. Toca un área para ver sus ideas.` : 'Vincula una meta a cada área para ver tu avance.'}</p>}
        {on && kids.length > 0 && <Pages items={kids} label="ideas" follow>{(list) => <ul className="o-tree">{list.map(idea)}</ul>}</Pages>}
        {on ? <button className="btn" onClick={() => add(on)}><Plus size={16} />Idea</button> : <button className="btn" onClick={() => add(root)}><Plus size={16} />Área</button>}
      </section>
      {node && <NodeSheet key={node.id} node={node} kids={branchesOf(nodes, node.id).length} onClose={() => setEdit('')} onRemove={() => { const before = store.getState(); store.removeNode(node.id); toast(`${node.label} quitada del mapa`, () => store.replace(before)); setEdit(''); }} onGoal={(seed) => { setEdit(''); editGoal(null, seed); }} />}
    </div>
  );
}
const AROUND = 10;
/** Corona de rayitas alrededor del enfoque. */
const Dial = ({ pct }: { pct: number }) => <svg viewBox="0 0 160 160" aria-hidden>{Array.from({ length: 60 }, (_, i) => <line key={i} x1="80" y1="3" x2="80" y2="13" transform={`rotate(${i * 6} 80 80)`} data-on={(i + 0.5) / 60 <= pct / 100} />)}</svg>;
const Ring = ({ pct }: { pct: number }) => <svg viewBox="0 0 64 64" aria-hidden><circle cx="32" cy="32" r="30" /><circle className="on" cx="32" cy="32" r="30" pathLength="100" strokeDasharray={`${pct} 100`} transform="rotate(-90 32 32)" /></svg>;

function NodeSheet({ node, kids, onClose, onRemove, onGoal }: { node: MapNode; kids: number; onClose: () => void; onRemove: () => void; onGoal: (seed: string) => void }) {
  const { state, store } = useUi(), root = !node.parent;
  const [label, setLabel] = useState(node.label), [goalId, setGoalId] = useState(node.goalId ?? ''), [parent, setParent] = useState(node.parent ?? ''), [error, setError] = useState('');
  const near = node.parent ? branchesOf(state.map, node.parent) : [], at = near.findIndex((n) => n.id === node.id);
  return (
    <Sheet title={root ? 'Tu enfoque' : 'Idea'} onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); try { store.saveNode({ ...node, label, goalId: goalId || undefined, ...(!root && parent !== node.parent && { parent, order: undefined }) }); onClose(); } catch (x) { setError((x as Error).message); } }}>
      <input id="n-label" className="form-name" aria-label="Nombre" value={label} maxLength={60} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setLabel(e.target.value)} />
      <div className="inset"><label><b>Meta</b><select id="n-goal" className="inset-select" value={goalId} onChange={(e) => setGoalId(e.target.value)}><option value="">Ninguna</option>{state.goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select><ChevronsUpDown size={16} aria-hidden /></label>
        {!root && <label><b>Sale de</b><select id="n-parent" className="inset-select" value={parent} onChange={(e) => setParent(e.target.value)}>{homesFor(state.map, node.id).map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select><ChevronsUpDown size={16} aria-hidden /></label>}
        {near.length > 1 && <div><b>Lugar</b><span className="mono">{at + 1} de {near.length}</span><span className="form-order"><button type="button" className="icon-btn" aria-label="Subir" disabled={at === 0} onClick={() => store.shiftNode(node.id, -1)}><ArrowUp size={18} /></button><button type="button" className="icon-btn" aria-label="Bajar" disabled={at === near.length - 1} onClick={() => store.shiftNode(node.id, 1)}><ArrowDown size={18} /></button></span></div>}
        {!goalId && <button type="button" onClick={() => onGoal(label)}><b>Crear una meta con esta idea</b><Plus size={18} aria-hidden /></button>}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-foot">{!root && <button type="button" className="btn danger round-btn" aria-label={`Quitar${kids > 0 ? ' con sus ramas' : ''}`} title={`Quitar${kids > 0 ? ' con sus ramas' : ''}`} onClick={onRemove}><Trash2 size={19} strokeWidth={1.7} /></button>}<button className="btn accent">Guardar</button></div>
    </form></Sheet>
  );
}
