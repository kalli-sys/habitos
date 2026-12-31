'use client';
import { useMemo, useState } from 'react';
import { Check, Minus, Pencil, Plus, Target, Trash2, Trophy } from 'lucide-react';
import { AREA_IDS, areaNames, formatDay, formatNumber, goalCalendar, goalDayText, goalPace, goalProgress, goalUnitFor, isBinary, MONTHS_SHORT, paceNames, type AreaId, type Goal, type GoalYear } from '@habitos/core';
import { PctRing } from './charts';
import { useUi } from './context';
import { FriendsSheet, useFriends } from './Friends';
import { Sheet } from './HabitDialogs';
import { Pages } from './Pages';
import { Panel } from './panels';
import { GoalInvites, GoalRace, GoalRaceLine } from './Races';

export function Goals() {
  const { state, store, idx, today, editGoal, toast } = useUi();
  const { link } = useFriends(), [race, setRace] = useState(false);
  const [area, setArea] = useState<AreaId | ''>(''), [view, setView] = useState(''), seen = state.goals.find((g) => g.id === view);
  const all = state.goals.map((g) => ({ g, p: goalProgress(g, state.habits, idx, today) })), areas = AREA_IDS.filter((a) => all.some((x) => x.g.area === a));
  const list = all.filter((x) => !area || x.g.area === area), open = list.filter((x) => !x.p.done), done = list.filter((x) => x.p.done);
  const add = (g: Goal, n: number) => { store.saveGoal({ ...g, manual: Math.max(0, g.manual + n) }); toast(`${g.name}: ${n > 0 ? '+' : '−'}1`, () => store.saveGoal(g)); };
  const Card = ({ g, p }: (typeof all)[number]) => {
    const h = state.habits.find((x) => x.id === g.habitId), pace = goalPace(g, p, today), steps = g.steps.length > 0 && !h && !g.manual;
    return (
      <article className="card goal"><button onClick={() => setView(g.id)}>
        <small className="chip-s">{areaNames[g.area]}{h && `, con ${h.name}`}</small><b>{g.name}</b>
        <span className="goal-num">{steps ? <><strong>{g.steps.filter((s) => s.done).length}</strong> de {g.steps.length} etapas</> : <><strong>{formatNumber(p.value)}</strong> de {formatNumber(g.target)} {g.unit}</>}</span>
        {pace && <span className="muted">{paceNames[pace]}</span>}
        <GoalRaceLine goal={g.id} /><span className="bar"><i style={{ width: `${p.pct}%` }} /></span></button>
        <div className="between"><span className="muted">{p.pct}%{g.due && !p.done ? (p.daysLeft! < 0 ? ` · venció el ${formatDay(g.due, { day: 'numeric', month: 'long' })}` : ` · hasta ${formatDay(g.due, { month: 'long', year: 'numeric' })}`) : ''}</span>
          {!h && !steps && <span className="pm"><button className="round" aria-label={`Restar 1 a ${g.name}`} disabled={!g.manual} onClick={() => add(g, -1)}><Minus size={17} /></button><button className="round lit" aria-label={`Sumar 1 a ${g.name}`} onClick={() => add(g, 1)}><Plus size={17} /></button></span>}</div></article>
    );
  };
  if (!all.length) return <Panel title="Objetivos" icon={Target}><div className="starter"><h3>¿Qué quieres lograr?</h3><p className="muted">Pon una cifra a tu meta y vincúlala con un hábito. Cada registro la hará avanzar.</p><button className="btn accent" onClick={() => editGoal(null)}><Plus size={17} />Crear una meta</button></div></Panel>;
  return <div className="stack"><GoalInvites />{all.length > 4 && areas.length > 1 && <div className="chips scrollx"><button className="chip" aria-pressed={!area} onClick={() => setArea('')}>Todas</button>{areas.map((a) => <button key={a} className="chip" aria-pressed={area === a} onClick={() => setArea(a)}>{areaNames[a]}</button>)}</div>}
    <Pages items={open} label="metas" filter={area}>{(shown) => <div className="goal-grid">{shown.map((x) => <Card key={x.g.id} {...x} />)}</div>}</Pages><div className="row goal-do"><button className="btn" onClick={() => editGoal(null)}><Plus size={17} />Nueva meta</button>{link && open.length > 0 && <button className="btn" onClick={() => setRace(true)}><Trophy size={17} strokeWidth={1.7} />Competir</button>}</div>{race && <FriendsSheet goal="" onClose={() => setRace(false)} />}{done.length > 0 && <><h2>Cumplidas</h2><Pages items={done} label="metas cumplidas" filter={area}>{(shown) => <div className="goal-grid">{shown.map((x) => <Card key={x.g.id} {...x} />)}</div>}</Pages></>}{seen && <GoalView goal={seen} onClose={() => setView('')} onEdit={() => { setView(''); editGoal(seen); }} />}</div>;
}

const long = (d: string) => formatDay(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** Una meta por dentro: su avance y un calendario por año, con un punto por día. */
function GoalView({ goal: g, onClose, onEdit }: { goal: Goal; onClose: () => void; onEdit: () => void }) {
  const { state, store, idx, today, toast } = useUi(), p = goalProgress(g, state.habits, idx, today), h = state.habits.find((x) => x.id === g.habitId), pace = goalPace(g, p, today), steps = g.steps.length > 0 && !h && !g.manual;
  const years = useMemo(() => goalCalendar(g, state.habits, idx, today), [g, state.habits, idx, today]), [day, setDay] = useState(today), at = years.flatMap((y) => y.days).find((x) => x.day === day);
  const add = (n: number) => { store.saveGoal({ ...g, manual: Math.max(0, g.manual + n) }); setDay(today); toast(`${g.name}: ${n > 0 ? '+' : '−'}1`, () => store.saveGoal(g)); };
  return (
    <Sheet title={g.name} onClose={onClose}><div className="gv">
      <div className="gv-top"><p className="goal-num">{steps ? <><strong>{g.steps.filter((s) => s.done).length}</strong> de {g.steps.length} etapas</> : <><strong>{formatNumber(p.value)}</strong> de {formatNumber(g.target)} {g.unit}</>}</p>
        <span className="bar"><i style={{ width: `${p.pct}%` }} /></span>
        <div className="between"><span className="muted">{[`${p.pct}%`, pace && paceNames[pace], g.due && !p.done && `hasta ${formatDay(g.due, { month: 'long', year: 'numeric' })}`].filter(Boolean).join(' · ')}</span>
          {!h && !steps && <span className="pm"><button className="round" aria-label="Restar 1" disabled={!g.manual} onClick={() => add(-1)}><Minus size={17} /></button><button className="round lit" aria-label="Sumar 1" onClick={() => add(1)}><Plus size={17} /></button></span>}</div></div>
      {steps && <Pages items={g.steps} label="etapas">{(shown) => <ul className="steps">{shown.map((s) => <li key={s.id}><button className="mark-it" role="checkbox" aria-checked={s.done} aria-label={s.name} onClick={() => store.saveGoal({ ...g, steps: g.steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}><Check size={20} strokeWidth={3} /></button><span data-done={s.done}>{s.name}</span></li>)}</ul>}</Pages>}
      <div className="gv-key"><p aria-live="polite"><b>{day === today ? 'Hoy' : long(day)}</b>{at && <span>{goalDayText(at, g, h, formatNumber)}</span>}</p></div>
      <Pages items={years} label="años">{(shown) => <div className="gv-years">{shown.map((y) => <DotYear key={y.year} y={y} day={day} onDay={setDay} />)}</div>}</Pages>
      <p className="gv-legend"><span><i data-s="done" />Cumplido</span>{h && !isBinary(h.kind) && <span><i data-s="some" />Con avance</span>}<span><i data-s="empty" />Sin registro</span></p>
      <GoalRace goal={g} done={p.done} />
      <button className="btn wide" onClick={onEdit}><Pencil size={17} strokeWidth={1.7} />Editar meta</button>
    </div></Sheet>
  );
}
/** El año entero en una mirada. Tocar o recorrer los puntos muestra el día. */
function DotYear({ y, day, onDay }: { y: GoalYear; day: string; onDay: (d: string) => void }) {
  const find = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(), k = (y.cols * 10) / r.width, col = Math.floor(((e.clientX - r.left) * k) / 10), row = Math.floor(((e.clientY - r.top) * k - 20) / 10), x = y.days.find((d) => d.col === col && d.row === row); if (x) onDay(x.day); };
  const move = (e: React.KeyboardEvent) => { const by = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!by) return; e.preventDefault(); const i = y.days.findIndex((d) => d.day === day), x = y.days[i < 0 ? 0 : i + by]; if (x) onDay(x.day); };
  return (
    <section className="gv-year"><header><h3>{y.year}</h3><span>{y.done} {y.done === 1 ? 'día' : 'días'}</span></header>
      <svg viewBox={`0 0 ${y.cols * 10} 90`} role="img" tabIndex={0} aria-label={`${y.year}: ${y.done} días cumplidos. Usa las flechas para recorrerlos`} onKeyDown={move} onPointerDown={find} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'mouse') find(e); }}>
        {y.months.map((m) => <text key={m.month} x={m.col * 10 + 1} y="11">{MONTHS_SHORT[m.month - 1]}</text>)}
        {Array.from({ length: y.cols }, (_, col) => <g key={col} style={{ animationDelay: `${col * 9}ms` }}>{y.days.slice(Math.max(0, col * 7 - y.days[0]!.row), (col + 1) * 7 - y.days[0]!.row).map((d) => <circle key={d.day} cx={col * 10 + 5} cy={d.row * 10 + 25} r={d.day === day ? 4.7 : 3.9} data-s={d.state} data-on={d.day === day || undefined} />)}</g>)}</svg></section>
  );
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
        <fieldset><legend>Etapas</legend>{g.steps.length > 0 && <Pages items={g.steps} label="etapas" follow>{(shown) => <ul className="steps">{shown.map((s) => <li key={s.id}><button type="button" className="mark-it" role="checkbox" aria-checked={s.done} aria-label={s.name} onClick={() => set({ steps: g.steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}><Check size={20} strokeWidth={3} /></button><span data-done={s.done}>{s.name}</span>
          <button type="button" className="icon-btn" aria-label={`Quitar ${s.name}`} onClick={() => set({ steps: g.steps.filter((x) => x.id !== s.id) })}><Trash2 size={16} /></button></li>)}</ul>}</Pages>}
          <div className="add-line"><input id="g-step" value={step} maxLength={120} placeholder="Agregar una etapa" aria-label="Agregar una etapa" onChange={(e) => setStep(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addStep(); } }} /><button type="button" className="round lit" aria-label="Agregar etapa" onClick={addStep}><Plus size={18} /></button></div></fieldset>
        <fieldset><legend>Categoría</legend><div className="chips">{AREA_IDS.map((a: AreaId) => <button type="button" key={a} className="chip" aria-pressed={g.area === a} onClick={() => set({ area: a })}>{areaNames[a]}</button>)}</div></fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn accent wide">{goal ? 'Guardar cambios' : 'Crear meta'}</button>
        {goal && (sure ? <div className="row"><span>¿Eliminar esta meta?</span><button type="button" className="btn danger" onClick={() => { const before = store.getState(); store.removeGoal(goal.id); toast('Meta eliminada', () => store.replace(before)); onClose(); }}>Sí, eliminar</button><button type="button" className="btn" onClick={() => setSure(false)}>Cancelar</button></div>
          : <button type="button" className="btn danger" onClick={() => setSure(true)}>Eliminar meta</button>)}
      </form>
    </Sheet>
  );
}
