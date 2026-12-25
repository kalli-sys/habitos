'use client';
import { useState } from 'react';
import { Check, Plus, Target, Trash2 } from 'lucide-react';
import { AREA_IDS, areaNames, formatDay, formatNumber, goalProgress, goalUnitFor, type AreaId, type Goal } from '@habitos/core';
import { areaVar, PctRing } from './charts';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { Panel } from './panels';

export function Goals() {
  const { state, idx, today, editGoal } = useUi();
  const all = state.goals.map((g) => ({ g, p: goalProgress(g, state.habits, idx, today) }));
  const open = all.filter((x) => !x.p.done), done = all.filter((x) => x.p.done);
  const Card = ({ g, p }: (typeof all)[number]) => {
    const h = state.habits.find((x) => x.id === g.habitId);
    return (
      <button className="card goal" onClick={() => editGoal(g)}>
        <PctRing value={p.pct / 100} size={92}><strong>{p.pct}<sup>%</sup></strong></PctRing>
        <span><b>{g.name}</b><small className="mono">{formatNumber(p.value)} de {formatNumber(g.target)} {g.unit}</small>
          <small className="muted">{h ? `Avanza con ${h.name}` : areaNames[g.area]}{p.done ? ' · Cumplida' : p.daysLeft === null ? '' : p.daysLeft < 0 ? ` · Venció el ${formatDay(g.due!, { day: 'numeric', month: 'long' })}` : ` · quedan ${p.daysLeft} días`}</small></span>
      </button>
    );
  };
  if (!all.length) return <Panel title="Objetivos" icon={Target}><div className="starter"><h3>¿Qué quieres lograr?</h3><p className="muted">Pon una cifra a tu meta y vincúlala con un hábito. Cada registro la hará avanzar.</p><button className="btn accent" onClick={() => editGoal(null)}><Plus size={17} />Crear una meta</button></div></Panel>;
  return <div className="stack"><div className="goal-grid">{open.map((x) => <Card key={x.g.id} {...x} />)}</div>{done.length > 0 && <><h2 className="mono">Cumplidas</h2><div className="goal-grid">{done.map((x) => <Card key={x.g.id} {...x} />)}</div></>}</div>;
}

export function GoalSheet({ goal, seed, onClose }: { goal: Goal | null; seed?: string; onClose: () => void }) {
  const { state, store, idx, today, toast } = useUi();
  const [g, setG] = useState<Goal>(() => goal ?? { id: crypto.randomUUID(), name: seed ?? '', area: 'goals', unit: '', target: 10, manual: 0, start: today, due: `${Number(today.slice(0, 4)) + (today.slice(5) > '09' ? 1 : 0)}-12-31`, steps: [], archived: false, updatedAt: '' });
  const [target, setTarget] = useState(String(g.target)), [manual, setManual] = useState(String(g.manual));
  const [step, setStep] = useState(''), [error, setError] = useState(''), [sure, setSure] = useState(false);
  const set = (p: Partial<Goal>) => setG((x) => ({ ...x, ...p }));
  const num = (t: string) => Number(t.replace(',', '.'));
  const habit = state.habits.find((h) => h.id === g.habitId);
  const addStep = () => { if (step.trim()) { set({ steps: [...g.steps, { id: crypto.randomUUID(), name: step.trim().slice(0, 120), done: false }] }); setStep(''); } };
  const p = goalProgress({ ...g, target: num(target) || g.target, manual: num(manual) || 0 }, state.habits, idx, today);
  return (
    <Sheet title={goal ? g.name : 'Nueva meta'} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); try { store.saveGoal({ ...g, target: num(target), manual: num(manual) || 0, due: g.due || undefined }); toast(goal ? 'Meta guardada' : 'Meta creada'); onClose(); } catch (x) { setError((x as Error).message); } }}>
        {goal && <div className="goal-head"><PctRing value={p.pct / 100} size={92}><strong>{p.pct}<sup>%</sup></strong></PctRing><p className="mono">{formatNumber(p.value)} de {target} {g.unit}</p></div>}
        <label className="field">Nombre<input id="g-name" value={g.name} maxLength={120} autoFocus={!goal} placeholder="Leer 30 libros" onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field">Avanza con un hábito<select id="g-habit" value={g.habitId ?? ''} onChange={(e) => { const h = state.habits.find((x) => x.id === e.target.value); set(h ? { habitId: h.id, unit: goalUnitFor(h), area: h.area } : { habitId: undefined }); }}>
          <option value="">No, lo anoto yo</option>{state.habits.filter((h) => !h.archived || h.id === g.habitId).map((h) => <option key={h.id} value={h.id}>{h.name} (suma {goalUnitFor(h)})</option>)}</select></label>
        <div className="cols"><label className="field">Objetivo<input id="g-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} /></label>
          <label className="field">Unidad<input id="g-unit" value={g.unit} disabled={Boolean(habit)} maxLength={20} placeholder="libros" onChange={(e) => set({ unit: e.target.value })} /></label>
          <label className="field">{habit ? 'Avance anterior' : 'Llevas'}<input id="g-manual" inputMode="decimal" value={manual} onChange={(e) => setManual(e.target.value)} /></label></div>
        <div className="cols"><label className="field">Inicio<input id="g-start" type="date" required value={g.start} onChange={(e) => set({ start: e.target.value })} /></label><label className="field">Fecha límite (opcional)<input id="g-due" type="date" value={g.due ?? ''} onChange={(e) => set({ due: e.target.value || undefined })} /></label></div>
        <fieldset><legend>Etapas</legend>{g.steps.length > 0 && <ul className="steps">{g.steps.map((s) => <li key={s.id}><button type="button" className="circle" role="checkbox" aria-checked={s.done} aria-label={s.name} onClick={() => set({ steps: g.steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}><svg viewBox="0 0 36 36" aria-hidden><circle cx="18" cy="18" r="15" className="rim" />{s.done && <circle cx="18" cy="18" r="16" className="full" />}</svg>{s.done && <Check size={17} strokeWidth={3} />}</button><span data-done={s.done}>{s.name}</span>
          <button type="button" className="icon-btn" aria-label={`Quitar ${s.name}`} onClick={() => set({ steps: g.steps.filter((x) => x.id !== s.id) })}><Trash2 size={16} /></button></li>)}</ul>}
          <div className="add-line"><input id="g-step" value={step} maxLength={120} placeholder="Agregar una etapa" aria-label="Agregar una etapa" onChange={(e) => setStep(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addStep(); } }} /><button type="button" className="round lit" aria-label="Agregar etapa" onClick={addStep}><Plus size={18} /></button></div></fieldset>
        <fieldset><legend>Categoría</legend><div className="chips">{AREA_IDS.map((a: AreaId) => <button type="button" key={a} className="chip area" style={{ '--c': areaVar(a) } as React.CSSProperties} aria-pressed={g.area === a} onClick={() => set({ area: a })}><i />{areaNames[a]}</button>)}</div></fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn accent wide">{goal ? 'Guardar cambios' : 'Crear meta'}</button>
        {goal && (sure ? <div className="row"><span>¿Eliminar esta meta?</span><button type="button" className="btn danger" onClick={() => { const before = store.getState(); store.removeGoal(goal.id); toast('Meta eliminada', () => store.replace(before)); onClose(); }}>Sí, eliminar</button><button type="button" className="btn" onClick={() => setSure(false)}>Cancelar</button></div>
          : <button type="button" className="btn danger" onClick={() => setSure(true)}>Eliminar meta</button>)}
      </form>
    </Sheet>
  );
}
