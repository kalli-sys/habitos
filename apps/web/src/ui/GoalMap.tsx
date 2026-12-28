'use client';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { branchesOf, formatNumber, goalProgress, homesFor, mapProgress, type MapNode } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { Pages } from './Pages';

/** El mapa es un árbol que se acomoda solo: el enfoque, sus áreas con la meta que las mueve y las ideas de cada una. */
export function GoalMap() {
  const { state, store, idx, today, toast, editGoal } = useUi();
  const nodes = state.map, root = nodes.find((n) => !n.parent);
  const [edit, setEdit] = useState(''), node = nodes.find((n) => n.id === edit);
  function add(parent: MapNode) {
    const id = crypto.randomUUID();
    if (parent.closed) store.saveNode({ ...parent, closed: false });
    store.saveNode({ id, parent: parent.id, label: 'Nueva idea', updatedAt: '' }); setEdit(id);
  }
  if (!root) {
    const year = Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0);
    return <div className="card starter"><h3>Tu mapa empieza con una idea</h3><p className="muted">Escribe tu enfoque del año y de ahí saca las áreas que quieres mover.</p>
      <button className="btn accent" onClick={() => { const id = crypto.randomUUID(); store.saveNode({ id, label: `Mi enfoque ${year}`, updatedAt: '' }); ['Salud', 'Aprendizaje', 'Relaciones', 'Bienestar', 'Creatividad'].forEach((label) => store.saveNode({ id: crypto.randomUUID(), parent: id, label, updatedAt: '' })); }}>Crear mi mapa</button></div>;
  }
  const goalOf = (n: MapNode) => { const g = state.goals.find((x) => x.id === n.goalId); return g && { g, p: goalProgress(g, state.habits, idx, today) }; };
  const areas = branchesOf(nodes, root.id), all = mapProgress(state, idx, today);

  const area = (n: MapNode) => {
    const goal = goalOf(n), kids = branchesOf(nodes, n.id);
    return (
      <li key={n.id} className="t-area"><div className="t-card card">
        <button className="t-main" onClick={() => setEdit(n.id)} aria-label={`${n.label}${goal ? `, ${goal.p.pct} por ciento` : ''}. Editar`}>
          <span className="t-top"><b>{n.label}</b>{goal && (goal.p.done ? <i className="t-done"><Check size={15} strokeWidth={2.6} aria-hidden /></i> : <em>{goal.p.pct}<sup>%</sup></em>)}</span>
          {goal ? <><span className="bar"><i style={{ width: `${goal.p.pct}%` }} /></span><span className="t-goal">{goal.g.name}</span></> : <span className="t-goal">Sin meta vinculada</span>}</button>
        <div className="t-foot">{kids.length > 0 && <button className="t-fold" aria-expanded={!n.closed} aria-label={`${n.closed ? 'Mostrar' : 'Ocultar'} las ideas de ${n.label}`} onClick={() => store.saveNode({ ...n, closed: !n.closed })}><ChevronDown size={16} aria-hidden />{kids.length} {kids.length === 1 ? 'idea' : 'ideas'}</button>}
          <button className="t-add" aria-label={`Agregar una idea a ${n.label}`} onClick={() => add(n)}><Plus size={15} aria-hidden />Idea</button></div></div>
        {!n.closed && kids.length > 0 && <ul>{kids.map(idea)}</ul>}</li>
    );
  };
  const idea = (n: MapNode): React.ReactNode => {
    const goal = goalOf(n), kids = branchesOf(nodes, n.id);
    return (
      <li key={n.id}><div className="t-key"><button onClick={() => setEdit(n.id)} aria-label={`${n.label}. Editar`}>{n.label}{goal && <small>{goal.p.pct}%</small>}</button>
        {n.closed && kids.length > 0 ? <button className="t-more" aria-label={`Mostrar las ideas de ${n.label}`} onClick={() => store.saveNode({ ...n, closed: false })}>{kids.length}</button> : <button className="t-more" aria-label={`Agregar una idea a ${n.label}`} onClick={() => add(n)}><Plus size={15} /></button>}</div>
        {!n.closed && kids.length > 0 && <ul>{kids.map(idea)}</ul>}</li>
    );
  };
  return (
    <div className="tree-box"><Pages items={areas} label="áreas" follow>{(shown) => <div className="tree">
      <div className="t-root"><button className="t-main" onClick={() => setEdit(root.id)} aria-label={`${root.label}. Editar`}><b>{root.label}</b>
        {all.goals > 0 ? <><span className="t-total">{all.pct}<sup>%</sup></span><span className="t-goal">Promedio de {formatNumber(all.goals)} {all.goals === 1 ? 'meta' : 'metas'}</span></> : <span className="t-goal">Vincula una meta a cada área para ver tu avance.</span>}</button>
        <button className="btn" onClick={() => add(root)}><Plus size={16} />Área</button></div>
      {shown.length > 0 && <ul>{shown.map(area)}</ul>}</div>}</Pages>
      {node && <NodeSheet key={node.id} node={node} kids={branchesOf(nodes, node.id).length} onClose={() => setEdit('')} onRemove={() => { const before = store.getState(); store.removeNode(node.id); toast(`${node.label} quitada del mapa`, () => store.replace(before)); setEdit(''); }} onGoal={(seed) => { setEdit(''); editGoal(null, seed); }} />}
    </div>
  );
}

function NodeSheet({ node, kids, onClose, onRemove, onGoal }: { node: MapNode; kids: number; onClose: () => void; onRemove: () => void; onGoal: (seed: string) => void }) {
  const { state, store } = useUi(), root = !node.parent;
  const [label, setLabel] = useState(node.label), [goalId, setGoalId] = useState(node.goalId ?? ''), [parent, setParent] = useState(node.parent ?? ''), [error, setError] = useState('');
  const near = node.parent ? branchesOf(state.map, node.parent) : [], at = near.findIndex((n) => n.id === node.id);
  return (
    <Sheet title={root ? 'Tu enfoque' : 'Editar idea'} onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); try { store.saveNode({ ...node, label, goalId: goalId || undefined, ...(!root && parent !== node.parent && { parent, order: undefined }) }); onClose(); } catch (x) { setError((x as Error).message); } }}>
      <label className="field">Nombre<input id="n-label" value={label} maxLength={60} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setLabel(e.target.value)} /></label>
      <label className="field">Meta vinculada<select id="n-goal" value={goalId} onChange={(e) => setGoalId(e.target.value)}><option value="">Ninguna</option>{state.goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      {!root && <label className="field">Sale de<select id="n-parent" value={parent} onChange={(e) => setParent(e.target.value)}>{homesFor(state.map, node.id).map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select></label>}
      <div className="row"><button type="button" className="btn" onClick={() => onGoal(label)}>Crear una meta con esta idea</button>
        {near.length > 1 && <><button type="button" className="btn" disabled={at === 0} onClick={() => store.shiftNode(node.id, -1)}><ArrowUp size={16} />Subir</button><button type="button" className="btn" disabled={at === near.length - 1} onClick={() => store.shiftNode(node.id, 1)}><ArrowDown size={16} />Bajar</button></>}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn accent wide">Guardar</button>
      {!root && <button type="button" className="btn danger" onClick={onRemove}><Trash2 size={16} />Quitar{kids > 0 && ' con sus ramas'}</button>}
    </form></Sheet>
  );
}
