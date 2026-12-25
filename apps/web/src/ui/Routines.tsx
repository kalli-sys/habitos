'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, Repeat2, Timer as TimerIcon, X } from 'lucide-react';
import { canTime, clockText, logTimer, moveItem, routineToday, timeText, undoDay, type Routine } from '@habitos/core';
import { PctRing } from './charts';
import { Link, useUi } from './context';
import { Sheet } from './HabitDialogs';
import { HabitRow, Panel } from './panels';
import { Pages } from './Pages';

const ordered = (list: Routine[]) => [...list].sort((a, b) => (a.at ?? '99').localeCompare(b.at ?? '99'));

/** Cada rutina es una fila; al tocarla se abren sus hábitos en orden. */
export function Routines() {
  const { state, idx, today, startTimer } = useUi();
  const [edit, setEdit] = useState<{ r: Routine | null } | null>(null), [open, setOpen] = useState<string | null>(null);
  return (
    <Panel title="Rutinas" className="routines" meta={<button className="icon-btn" aria-label="Nueva rutina" onClick={() => setEdit({ r: null })}><Plus size={20} strokeWidth={1.7} /></button>}>
      {!state.routines.length && <p className="muted">Pon varios hábitos en orden y síguelos uno por uno.</p>}
      <Pages items={ordered(state.routines)} label="rutinas">{(shown) => shown.map((r) => {
        const t = routineToday(r, state.habits, idx, today), on = open === r.id;
        return (
          <div key={r.id} className="routine-row"><button className="routine-name" aria-expanded={on} onClick={() => setOpen(on ? null : r.id)}><PctRing value={(t.pct ?? 0) / 100} size={46}><span>{t.due.length ? `${t.done}/${t.due.length}` : '–'}</span></PctRing>
            <span className="habit-text"><b>{r.name}</b><small>{[r.at && timeText(r.at), !t.due.length && 'hoy descansa'].filter(Boolean).join(' · ')}</small></span><ChevronDown size={18} strokeWidth={1.7} aria-hidden /></button>
            {on && <><Pages items={t.due} label={r.name}>{(due) => <ul className="rows">{due.map((h) => { const m = r.items.find((i) => i.habitId === h.id)?.minutes; return <HabitRow key={h.id} h={h} side={m && canTime(h) ? <button className="chip" aria-label={`Iniciar temporizador de ${m} minutos para ${h.name}`} onClick={() => startTimer(h.id, m)}><TimerIcon size={15} />{m} min</button> : undefined} />; })}</ul>}</Pages>
              <button className="linkish" aria-label={`Editar ${r.name}`} onClick={() => setEdit({ r })}>Editar rutina</button></>}
          </div>
        );
      })}</Pages>
      {edit && <RoutineSheet routine={edit.r} onClose={() => setEdit(null)} />}
    </Panel>
  );
}

function RoutineSheet({ routine, onClose }: { routine: Routine | null; onClose: () => void }) {
  const { state, store, toast } = useUi();
  const [name, setName] = useState(routine?.name ?? ''), [at, setAt] = useState(routine?.at ?? '');
  const [items, setItems] = useState(() => (routine?.items ?? []).map((i) => ({ habitId: i.habitId, minutes: i.minutes ? String(i.minutes) : '' })));
  const [error, setError] = useState(''), [sure, setSure] = useState(false);
  const of = (id: string) => state.habits.find((h) => h.id === id);
  const free = state.habits.filter((h) => !h.archived && !items.some((i) => i.habitId === h.id));
  function save() {
    try {
      store.saveRoutine({ id: routine?.id ?? crypto.randomUUID(), name, at: at || undefined, items: items.map((i) => ({ habitId: i.habitId, ...(i.minutes.trim() && { minutes: Math.round(Number(i.minutes)) }) })), updatedAt: '' });
      toast(routine ? 'Rutina guardada' : 'Rutina creada'); onClose();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Sheet title={routine ? routine.name : 'Nueva rutina'} onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="cols"><label className="field">Nombre<input id="r-name" value={name} maxLength={60} autoFocus={!routine} placeholder="Rutina de mañana" onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Horario (opcional)<input id="r-at" type="time" value={at} onChange={(e) => setAt(e.target.value)} /></label></div>
      {items.length > 0 && <fieldset><legend>Orden y temporizador en minutos</legend><Pages items={items} label="la rutina" follow>{(shown, from) => <ol className="order" start={from + 1}>{shown.map((i, k) => { const n = from + k, h = of(i.habitId); return h && <li key={i.habitId}><b>{h.name}</b>
        {canTime(h) && <input inputMode="numeric" aria-label={`Minutos para ${h.name}`} placeholder="min" value={i.minutes} onChange={(e) => setItems(items.map((x) => (x === i ? { ...x, minutes: e.target.value.replace(/\D/g, '').slice(0, 3) } : x)))} />}
        <button type="button" className="icon-btn" aria-label={`Subir ${h.name}`} disabled={!n} onClick={() => setItems(moveItem(items, n, n - 1))}><ArrowUp size={17} /></button>
        <button type="button" className="icon-btn" aria-label={`Bajar ${h.name}`} disabled={n === items.length - 1} onClick={() => setItems(moveItem(items, n, n + 1))}><ArrowDown size={17} /></button>
        <button type="button" className="icon-btn" aria-label={`Quitar ${h.name}`} onClick={() => setItems(items.filter((x) => x !== i))}><X size={17} /></button></li>; })}</ol>}</Pages></fieldset>}
      {free.length > 0 && <fieldset><legend>Agregar hábitos</legend><Pages items={free} label="hábitos por agregar">{(shown) => <div className="chips">{shown.map((h) => <button type="button" key={h.id} className="chip" onClick={() => setItems([...items, { habitId: h.id, minutes: '' }])}><Plus size={15} />{h.name}</button>)}</div>}</Pages></fieldset>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn accent wide">{routine ? 'Guardar cambios' : 'Crear rutina'}</button>
      {routine && (sure ? <div className="row"><span>¿Eliminar la rutina? Tus hábitos y registros se conservan.</span><button type="button" className="btn danger" onClick={() => { const before = store.getState(); store.removeRoutine(routine.id); toast('Rutina eliminada', () => store.replace(before)); onClose(); }}>Sí, eliminar</button><button type="button" className="btn" onClick={() => setSure(false)}>Cancelar</button></div>
        : <button type="button" className="btn danger" onClick={() => setSure(true)}>Eliminar rutina</button>)}
    </form></Sheet>
  );
}

/** Resumen para el inicio. */
export function RoutinesCard() {
  const { state, idx, today } = useUi();
  return (
    <Panel title="Rutinas" icon={Repeat2} className="goals" meta={<Link tab="habitos" sub="hoy">abrir</Link>}>
      {state.routines.length ? <Pages items={ordered(state.routines)} label="rutinas">{(shown) => <ul>{shown.map((r) => { const t = routineToday(r, state.habits, idx, today); return <li key={r.id}><b>{r.name}</b><span className="mono">{t.due.length ? `${t.done}/${t.due.length}` : 'descanso'}</span><span className="bar"><i style={{ width: `${t.pct ?? 0}%` }} /></span></li>; })}</ul>}</Pages>
        : <><p className="muted">Agrupa varios hábitos y síguelos en orden.</p><Link tab="habitos" sub="hoy" className="btn">Crear una rutina</Link></>}
    </Panel>
  );
}

export interface Timing { habitId: string; minutes: number; endsAt: number }

/** Sigue visible en cualquier pantalla. Guarda la hora de término, así que no se atrasa si el teléfono se duerme. */
export function TimerBar({ timer, onEnd }: { timer: Timing; onEnd: () => void }) {
  const { state, store, idx, today, toast } = useUi();
  const [now, setNow] = useState(Date.now);
  const h = state.habits.find((x) => x.id === timer.habitId), left = timer.endsAt - now, fired = useRef(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (left > 0 || fired.current) return;
    fired.current = true;
    if (h) { const undo = undoDay(store, h, idx, today); logTimer(store, h, idx, today, timer.minutes); try { navigator.vibrate?.([80, 60, 80]); } catch { /* sin vibración */ } toast(`${h.name}: ${timer.minutes} min registrados`, undo); }
    onEnd();
  });
  if (!h) return null;
  return <div className="timer" role="timer" aria-label={`Temporizador de ${h.name}`}><PctRing value={Math.max(0, left) / (timer.minutes * 60_000)} size={46}><TimerIcon size={16} /></PctRing><span><b>{h.name}</b><small className="mono">se registra al terminar</small></span><strong>{clockText(left)}</strong><button className="icon-btn" aria-label="Cancelar temporizador" onClick={onEnd}><X size={18} /></button></div>;
}
