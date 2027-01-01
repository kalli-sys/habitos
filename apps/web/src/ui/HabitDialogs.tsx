'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Archive, ArchiveRestore, Minus, Pause, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import {
  addDays, AREA_IDS, areaNames, consistency, formatDay, formatNumber, isBinary, kindInfo, ruleText, scheduleOn, startPicks, startText, statusNames, statusOn, streakOf,
  targetOn, targetText, valueOn, weekStart, withSchedule, withStart, type AreaId, type Habit, type HabitKind, type Rule,
} from '@habitos/core';
import { DayMark, StatusKey } from './charts';
import { useUi } from './context';
import { HabitIcon, habitIcons } from './icons';

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d || d.open) return;
    // Al abrir, el navegador enfoca «Cerrar» y lo encierra en un aro. El foco va al título o, con teclado, al campo que lo pidió.
    const field = matchMedia('(pointer: fine)').matches && d.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    d.showModal(); (field ?? d.querySelector<HTMLElement>('header h2'))?.focus();
  }, []);
  // Solo cierra si el toque empezó fuera: el mismo toque que abre la hoja no debe cerrarla.
  const outside = useRef(false);
  // En el teléfono la hoja se cierra arrastrándola hacia abajo desde su encabezado.
  const from = useRef<{ y: number; t: number } | null>(null);
  const drag = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => { if (!matchMedia('(max-width: 719px)').matches || (e.target as HTMLElement).closest('button')) return; from.current = { y: e.clientY, t: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId); ref.current!.dataset.drag = '1'; },
    onPointerMove: (e: React.PointerEvent) => { if (from.current) ref.current!.style.transform = `translateY(${Math.max(0, e.clientY - from.current.y)}px)`; },
    onPointerUp: (e: React.PointerEvent) => { const f = from.current, d = ref.current; if (!f || !d) return; from.current = null; delete d.dataset.drag; const y = e.clientY - f.y; if (y > 110 || (y > 30 && y / Math.max(1, e.timeStamp - f.t) > 0.6)) { d.style.transform = 'translateY(100%)'; setTimeout(() => d.close(), 180); } else d.style.transform = ''; },
    onPointerCancel: () => { from.current = null; if (ref.current) { delete ref.current.dataset.drag; ref.current.style.transform = ''; } },
  };
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onPointerDown={(e) => { outside.current = e.target === ref.current; }} onClick={(e) => { if (e.target === ref.current && outside.current) ref.current?.close(); }}>
      <div className="sheet-in">
        <header {...drag}><i className="sheet-grab" aria-hidden /><h2 tabIndex={-1}>{title}</h2><button className="icon-btn" aria-label="Cerrar" onClick={() => ref.current?.close()}><X size={20} /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export const streakText = (n: number, unit: string) => `${n} ${n === 1 ? { días: 'día', semanas: 'semana', meses: 'mes' }[unit] : unit}`;

/** Detalle de un hábito: registro de cualquier día, racha y acciones. */
export function HabitSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, idx, today, store, editHabit, toast } = useUi();
  const [day, setDay] = useState(today), [sure, setSure] = useState(false);
  const h = state.habits.find((x) => x.id === id);
  if (!h) return null;
  const s = streakOf(h, idx, today);
  const rate = consistency(h, idx, addDays(today, -29), today, today);
  const v = valueOn(h, idx, day);
  const target = targetOn(h, day);
  const first = addDays(weekStart(today), -28);
  const paused = h.pauses.find((p) => p.from <= today && today <= p.to);
  const st = statusOn(h, idx, day, today);
  const set = (n: number | null) => store.setDay(h.id, day, n);
  return (
    <Sheet title={h.name} onClose={onClose}>
      <div className="hs">
        <p className="muted">{[startText(h, today), ruleText(scheduleOn(h, today).rule), targetText(h, today), areaNames[h.area]].filter(Boolean).join(' · ')}</p>
        {h.motivation && <p className="why">{h.motivation}</p>}
        <dl className="trio">
          <div><dt>Racha actual</dt><dd>{streakText(s.current, s.unit)}</dd></div>
          <div><dt>Mejor racha</dt><dd>{streakText(s.best, s.unit)}</dd></div>
          <div><dt>Últimos 30 días</dt><dd>{rate.pct === null ? 'Sin datos' : `${rate.pct}%`}</dd></div>
        </dl>
        <div className="cal" role="group" aria-label="Elige un día para registrarlo o corregirlo">
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i} aria-hidden>{d}</span>)}
          {Array.from({ length: 35 }, (_, i) => addDays(first, i)).map((d) => {
            const x = statusOn(h, idx, d, today);
            const off = d > today || d < h.start;
            return <button key={d} disabled={off} aria-pressed={d === day} aria-label={`${formatDay(d)}: ${statusNames[x]}`} onClick={() => setDay(d)}>
              <DayMark status={x} size={18} /><small>{Number(d.slice(8))}</small></button>;
          })}
        </div>
        <StatusKey only={['completed', 'partial', 'missed', 'rest', 'paused']} />
        {h.start <= today && <section className="dayedit">
          <div><b>{day === today ? 'Hoy' : formatDay(day)}</b><span className="muted">{statusNames[st]}</span></div>
          {isBinary(h.kind)
            ? <button className={v ? 'btn' : 'btn accent'} onClick={() => store.toggle(h, day, !v)}>{v ? 'Quitar registro' : h.kind === 'abstain' ? 'Lo cumplí' : 'Marcar completado'}</button>
            : <Amount key={`${day}:${v}`} h={h} value={v} target={target} onSet={set} />}
        </section>}
        <div className="row">
          <button className="btn" onClick={() => editHabit(h)}><Pencil size={17} />Editar</button>
          {paused
            ? <button className="btn" onClick={() => store.saveHabit({ ...h, pauses: h.pauses.flatMap((p) => p !== paused ? [p] : p.from < today ? [{ ...p, to: addDays(today, -1) }] : []) })}><Play size={17} />Reanudar</button>
            : <button className="btn" onClick={() => { store.saveHabit({ ...h, pauses: [...h.pauses, { from: today, to: '2999-12-31' }] }); toast(`${h.name} en pausa. Tu racha se conserva.`); }}><Pause size={17} />Pausar</button>}
          <button className="btn" onClick={() => {
            store.saveHabit({ ...h, archived: !h.archived });
            if (!h.archived) { toast(`${h.name} archivado`, () => store.saveHabit({ ...h, archived: false })); onClose(); }
          }}>{h.archived ? <><ArchiveRestore size={17} />Reactivar</> : <><Archive size={17} />Archivar</>}</button>
          {!sure && <button className="btn danger" onClick={() => setSure(true)}><Trash2 size={17} />Eliminar</button>}
        </div>
        {sure && <div className="form" role="alert"><p>¿Eliminar «{h.name}» y todo su historial?{!h.archived && ' Si solo quieres dejar de verlo, archívalo.'}</p>
          <div className="row"><button className="btn danger" onClick={() => { const before = store.getState(); store.removeHabit(h.id); toast(`${h.name} eliminado`, () => store.replace(before)); onClose(); }}>Sí, eliminar</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div></div>}
      </div>
    </Sheet>
  );
}

function Amount({ h, value, target, onSet }: { h: Habit; value: number | undefined; target: number; onSet: (n: number | null) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const n = Number(text.replace(',', '.'));
  const ok = text !== '' && Number.isFinite(n) && n >= 0 && n <= 1_000_000;
  return (
    <form className="amount" onSubmit={(e) => { e.preventDefault(); if (ok) onSet(n); }}>
      <button type="button" className="icon-btn" aria-label={`Restar ${h.step}`} disabled={!value} onClick={() => onSet(Math.max(0, (value ?? 0) - h.step))}><Minus size={18} /></button>
      <label><input id="day-amount" inputMode="decimal" value={text} placeholder="0" onChange={(e) => setText(e.target.value)} aria-label={`Cantidad en ${h.unit || 'unidades'}`} /><span>de {formatNumber(target)} {h.unit}</span></label>
      <button type="button" className="icon-btn" aria-label={`Sumar ${h.step}`} onClick={() => onSet((value ?? 0) + h.step)}><Plus size={18} /></button>
      <button className="btn accent" disabled={!ok || n === value}>Guardar</button>
      {value !== undefined && <button type="button" className="btn" onClick={() => onSet(null)}>Quitar registro</button>}
    </form>
  );
}

const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function HabitForm({ habit, onClose }: { habit: Habit | null; onClose: () => void }) {
  const { store, today, toast } = useUi();
  const cur = habit && scheduleOn(habit, today);
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? 'check');
  const [name, setName] = useState(habit?.name ?? '');
  const [area, setArea] = useState<AreaId>(habit?.area ?? 'habits');
  const [icon, setIcon] = useState(habit?.icon ?? 'check');
  const [unit, setUnit] = useState(habit?.unit ?? '');
  const [target, setTarget] = useState(String(habit ? targetOn(habit, today) : 1));
  const [step, setStep] = useState(String(habit?.step ?? 1));
  const [motivation, setMotivation] = useState(habit?.motivation ?? '');
  const [start, setStart] = useState(habit?.start ?? today);
  const [end, setEnd] = useState(habit?.end ?? '');
  const [freq, setFreq] = useState<Rule['type']>(cur?.rule.type ?? 'daily');
  const [days, setDays] = useState(cur?.rule.type === 'weekdays' ? cur.rule.days : [0, 1, 2, 3, 4]);
  const [times, setTimes] = useState(cur && 'times' in cur.rule ? cur.rule.times : 4);
  const [delta, setDelta] = useState(String(Math.abs(cur?.ramp?.delta ?? 5)));
  const [until, setUntil] = useState(String(cur?.ramp?.until ?? 60));
  const [error, setError] = useState('');
  const binary = isBinary(kind), ramped = kind === 'progressive' || kind === 'reduction';
  const num = (s: string) => Number(s.replace(',', '.'));

  function pickKind(k: HabitKind) {
    const i = kindInfo[k];
    setKind(k); setUnit(i.unit); setTarget(String(i.target)); setStep(String(i.step));
    if (k === 'frequency') { setFreq('perWeek'); setTimes(4); } else if (kind === 'frequency') setFreq('daily');
    if (k === 'progressive') setUntil('60'); if (k === 'reduction') setUntil('10');
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const rule: Rule = freq === 'daily' ? { type: 'daily' } : freq === 'weekdays' ? { type: 'weekdays', days: [...days].sort() } : { type: freq, times: Math.min(times, freq === 'perWeek' ? 7 : 31) };
    const goal = binary ? 1 : num(target);
    if (ramped && (kind === 'progressive' ? num(until) <= goal : num(until) >= goal)) {
      setError(kind === 'progressive' ? 'El objetivo final debe ser mayor que el inicial.' : 'El objetivo final debe ser menor que el inicial.'); return;
    }
    const ramp = ramped ? { delta: kind === 'progressive' ? Math.abs(num(delta)) : -Math.abs(num(delta)), everyWeeks: 1, until: num(until) } : undefined;
    const plan = { rule, target: goal, ...(ramp && { ramp }) };
    const base = { name, area, icon, kind, unit: binary ? '' : unit.trim(), step: binary ? 1 : num(step), motivation, end: end || undefined };
    try {
      if (habit) {
        const same = cur && JSON.stringify([cur.rule, targetOn(habit, today), cur.ramp]) === JSON.stringify([rule, goal, ramp]);
        const moved = withStart({ ...habit, ...base }, start);
        store.saveHabit(same ? moved : withSchedule(moved, plan, today));
      } else {
        store.saveHabit({ ...base, id: crypto.randomUUID(), start, schedules: [{ ...plan, from: start }], pauses: [], archived: false, updatedAt: '' });
      }
      const when = startText({ start }, today);
      toast(habit ? 'Cambios guardados' : `${name.trim()} agregado${when && `. ${when}`}`);
      onClose();
    } catch (err) { setError((err as Error).message); }
  }
  return (
    <Sheet title={habit ? 'Editar hábito' : 'Nuevo hábito'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">Nombre<input id="h-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={kindInfo[kind].example} autoFocus={!habit} /></label>
        {!habit && <fieldset><legend>Tipo</legend><div className="chips">{(Object.keys(kindInfo) as HabitKind[]).map((k) =>
          <button type="button" key={k} className="chip" aria-pressed={kind === k} onClick={() => pickKind(k)}>{kindInfo[k].label}</button>)}</div>
          <p className="hint" aria-live="polite">{kindInfo[kind].about} Ejemplo: {kindInfo[kind].example.toLowerCase()}.</p></fieldset>}
        {!binary && <div className="cols">
          <label className="field">{kind === 'limit' ? 'Máximo por día' : ramped ? 'Objetivo inicial' : 'Objetivo por día'}<input id="h-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} /></label>
          <label className="field">Unidad<input id="h-unit" value={unit} maxLength={20} onChange={(e) => setUnit(e.target.value)} /></label>
          <label className="field">Suma rápida<input id="h-step" inputMode="decimal" value={step} onChange={(e) => setStep(e.target.value)} /></label>
        </div>}
        {ramped && <div className="cols">
          <label className="field">{kind === 'progressive' ? 'Aumento por semana' : 'Reducción por semana'}<input id="h-delta" inputMode="decimal" value={delta} onChange={(e) => setDelta(e.target.value)} /></label>
          <label className="field">Objetivo final<input id="h-until" inputMode="decimal" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
        </div>}
        <fieldset><legend>Frecuencia</legend>
          <div className="chips">{([['daily', 'Diaria'], ['weekdays', 'Días fijos'], ['perWeek', 'Por semana'], ['perMonth', 'Por mes']] as const).map(([k, l]) =>
            <button type="button" key={k} className="chip" aria-pressed={freq === k} onClick={() => setFreq(k)}>{l}</button>)}</div>
          {freq === 'weekdays' && <div className="chips week">{DAYS.map((d, i) => <button type="button" key={i} className="chip" aria-label={DAY_NAMES[i]} aria-pressed={days.includes(i)}
            onClick={() => setDays((x) => x.includes(i) ? x.filter((y) => y !== i) : [...x, i])}>{d}</button>)}</div>}
          {(freq === 'perWeek' || freq === 'perMonth') && <div className="stepper">
            <button type="button" className="icon-btn" aria-label="Menos veces" disabled={times <= 1} onClick={() => setTimes(times - 1)}><Minus size={18} /></button>
            <output>{ruleText({ type: freq, times: Math.min(times, freq === 'perWeek' ? 7 : 31) })}</output>
            <button type="button" className="icon-btn" aria-label="Más veces" disabled={times >= (freq === 'perWeek' ? 7 : 31)} onClick={() => setTimes(times + 1)}><Plus size={18} /></button></div>}
          {habit && <p className="hint">Los cambios de frecuencia y objetivo valen desde hoy. Tu historial se conserva.</p>}
        </fieldset>
        <fieldset><legend>¿Cuándo empieza?</legend>
          <div className="chips">{startPicks(today).map(([d, l]) => <button type="button" key={d} className="chip" aria-pressed={start === d} onClick={() => setStart(d)}>{l}</button>)}</div>
          <div className="cols"><label className="field">Inicio<input id="h-start" type="date" required value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label className="field">Fin (opcional)<input id="h-end" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></label></div>
          <p className="hint">{habit && start > habit.start ? 'Lo que registraste antes de esa fecha se conserva, pero ya no cuenta.' : 'Antes de esa fecha no aparece en tu día ni afecta tu racha.'}</p></fieldset>
        <fieldset><legend>Categoría</legend><div className="chips">{AREA_IDS.map((a) =>
          <button type="button" key={a} className="chip" aria-pressed={area === a} onClick={() => setArea(a)}>{areaNames[a]}</button>)}</div></fieldset>
        <fieldset><legend>Icono</legend><div className="chips icons">{Object.entries(habitIcons).map(([k, { label }]) =>
          <button type="button" key={k} className="chip" aria-label={label} aria-pressed={icon === k} onClick={() => setIcon(k)}><HabitIcon name={k} /></button>)}</div></fieldset>
        <label className="field">¿Por qué te importa? (opcional)<textarea id="h-why" rows={2} maxLength={500} value={motivation} onChange={(e) => setMotivation(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn accent wide">{habit ? 'Guardar cambios' : 'Crear hábito'}</button>
      </form>
    </Sheet>
  );
}
