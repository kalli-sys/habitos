'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Hourglass, X } from 'lucide-react';
import {
  activeDayStreak, addDays, consistency, dayProgress, formatDay, formatNumber, isBinary, isMet, monthEnd, monthStart, ruleText, scheduleOn,
  statusNames, statusOn, streakOf, targetText, type Habit, type SubTab,
} from '@habitos/core';
import { areaVar, YearMap } from './charts';
import { useUi } from './context';
import { streakText } from './HabitDialogs';
import { HabitIcon } from './icons';
import { DayList, DayStrip, Fold, Panel, Starter } from './panels';

export function Today() {
  const { state, idx, today } = useUi();
  const [day, setDay] = useState(today);
  const active = state.habits.filter((h) => !h.archived);
  if (!active.length) return <Starter />;
  const { due, done } = dayProgress(active, idx, day, today), rest = active.filter((h) => !due.includes(h));
  return (
    <div className="stack narrow"><DayStrip day={day} onPick={setDay} />
      <Panel title={day === today ? 'Hoy' : <span className="cap">{formatDay(day)}</span>} meta={`${done} de ${due.length}`}><DayList due={due} day={day} />
        {rest.length > 0 && <Fold label="No tocan este día" count={rest.length}><ul className="habits">{rest.map((h) => <Listed key={h.id} h={h} note={{ paused: 'En pausa', rest: 'Descanso o meta del periodo cumplida' }[statusOn(h, idx, day, today) as 'paused' | 'rest'] ?? 'Fuera de sus fechas'} />)}</ul></Fold>}</Panel>
    </div>
  );
}

function Listed({ h, note }: { h: Habit; note: string }) {
  const { openHabit } = useUi();
  return <li className="habit" style={{ '--c': areaVar(h.area) } as React.CSSProperties}><button className="habit-main" onClick={() => openHabit(h.id)}><span className="tile"><HabitIcon name={h.icon} /></span><span className="habit-text"><b>{h.name}</b><small>{note}</small></span></button></li>;
}

export function All() {
  const { state, today } = useUi();
  const [q, setQ] = useState('');
  if (!state.habits.length) return <Starter />;
  const found = state.habits.filter((h) => h.name.toLocaleLowerCase('es').includes(q.trim().toLocaleLowerCase('es')));
  const note = (h: Habit) => [ruleText(scheduleOn(h, today).rule), targetText(h, today)].filter(Boolean).join(' · ');
  const live = found.filter((h) => !h.archived);
  const old = found.filter((h) => h.archived);
  return (
    <div className="stack narrow">
      {state.habits.length > 8 && <input id="q" className="search" type="search" placeholder="Buscar un hábito" aria-label="Buscar un hábito" value={q} onChange={(e) => setQ(e.target.value)} />}
      <Panel title="Todos" meta={String(live.length)}>{live.length > 0 && <ul className="habits">{live.map((h) => <Listed key={h.id} h={h} note={note(h)} />)}</ul>}
        {old.length > 0 && <Fold label="Archivados" count={old.length}><ul className="habits">{old.map((h) => <Listed key={h.id} h={h} note={note(h)} />)}</ul></Fold>}</Panel>
      {!found.length && <p className="muted">Ningún hábito coincide con «{q}».</p>}
    </div>
  );
}

export function Stats() {
  const { state, idx, today } = useUi();
  const active = state.habits.filter((h) => !h.archived);
  const [pick, setPick] = useState('');
  const [month, setMonth] = useState(monthStart(today));
  if (!active.length) return <Starter />;
  const one = active.find((h) => h.id === pick);
  const shown = one ? [one] : active;
  const end = monthEnd(month);
  const days = Array.from({ length: Number(end.slice(8)) }, (_, i) => addDays(month, i));
  const rate = (from: string, to: string) => shown.map((h) => consistency(h, idx, from, to, today)).reduce((a, r) => ({ done: a.done + r.done, due: a.due + r.due }), { done: 0, due: 0 });
  const now = rate(month, end), prevEnd = addDays(month, -1), before = rate(monthStart(prevEnd), prevEnd);
  const pct = (r: { done: number; due: number }) => (r.due ? Math.round((r.done / r.due) * 100) : null);
  const a = pct(now), b = pct(before);
  const st = one ? streakOf(one, idx, today) : { ...activeDayStreak(active, idx, today), unit: 'días' };
  return (
    <div className="stack">
      {one && <div className="row"><button className="btn" onClick={() => setPick('')}><ChevronLeft size={17} />Todos</button><b>{one.name}</b></div>}
      <dl className="card trio figures">
        <div><dt>Constancia</dt><dd>{a === null ? '–' : `${a}%`}</dd></div><div><dt>Racha</dt><dd>{st.current}<small>{streakText(st.current, st.unit).split(' ')[1]}</small></dd></div><div><dt>Completados</dt><dd>{now.done}</dd></div>
        <p className="muted">{a !== null && b !== null ? `${a >= b ? '+' : ''}${a - b} puntos frente al mes anterior. ` : ''}Mejor racha: {streakText(st.best, st.unit)}.</p>
      </dl>
      <section className="card">
        <header><h2 className="cap">{formatDay(month, { month: 'long', year: 'numeric' })}</h2><span className="row">
          <button className="icon-btn" aria-label="Mes anterior" onClick={() => setMonth(monthStart(addDays(month, -1)))}><ChevronLeft size={20} /></button>
          <button className="icon-btn" aria-label="Mes siguiente" disabled={end >= today} onClick={() => setMonth(addDays(end, 1))}><ChevronRight size={20} /></button></span></header>
        <MonthGrid habits={shown} days={days} onName={one ? undefined : setPick} />
      </section>
      <section className="card map"><header><h2>Últimos doce meses</h2></header><YearMap habits={shown} idx={idx} today={today} area={one?.area} /></section>
      <Fold label="Ver registros por día"><Records habits={shown} /></Fold>
    </div>
  );
}

/** Cuadrícula del mes: cada cuadro marca o desmarca ese día. */
function MonthGrid({ habits, days, onName }: { habits: Habit[]; days: string[]; onName?: (id: string) => void }) {
  const { store, idx, today, openHabit, toast } = useUi();
  const box = useRef<HTMLDivElement>(null), first = days[0]!;
  // Empieza mostrando los días más recientes.
  useEffect(() => { const b = box.current, t = b?.querySelector<HTMLElement>('[data-today=true]'); if (b) b.scrollLeft = t ? t.offsetLeft - b.clientWidth + t.offsetWidth + 8 : 0; }, [first]);
  function mark(h: Habit, d: string) {
    if (h.kind === 'limit' || h.kind === 'reduction') { openHabit(h.id); return; }
    const before = idx.get(h.id)?.get(d), met = isMet(h, idx, d);
    store.toggle(h, d, !met); toast(`${h.name}, ${formatDay(d, { day: 'numeric', month: 'long' })}: ${met ? 'registro quitado' : 'completado'}`, () => store.setDay(h.id, d, before ?? null));
  }
  return (
    <div className="month-grid" ref={box}><table><thead><tr><th scope="col"><span className="sr">Hábito</span></th>{days.map((d) => <th key={d} scope="col" data-today={d === today}>{Number(d.slice(8))}</th>)}</tr></thead>
      <tbody>{habits.map((h) => { const r = consistency(h, idx, first, days[days.length - 1]!, today); return <tr key={h.id} style={{ '--c': areaVar(h.area) } as React.CSSProperties}><th scope="row"><button onClick={() => (onName ? onName(h.id) : openHabit(h.id))}><b>{h.name}</b><small>{r.pct === null ? 'sin datos' : `${r.pct}%`}</small></button></th>
        {days.map((d) => { const s = statusOn(h, idx, d, today), off = d > today || d < h.start; return <td key={d}><button data-s={s} disabled={off} aria-pressed={s === 'completed'} aria-label={`${h.name}, ${formatDay(d)}: ${statusNames[s]}`} onClick={() => mark(h, d)}><i /></button></td>; })}</tr>; })}</tbody></table></div>
  );
}

/** Lo registrado día por día, para revisar cantidades o quitar un error. */
function Records({ habits }: { habits: Habit[] }) {
  const { state, store, today, toast } = useUi();
  const [n, setN] = useState(7);
  const by = new Map(habits.map((h) => [h.id, h])), days = new Map<string, typeof state.logs>();
  for (const l of state.logs) if (!l.deleted && l.day <= today && by.has(l.habitId)) days.set(l.day, [...(days.get(l.day) ?? []), l]);
  const keys = [...days.keys()].sort().reverse();
  if (!keys.length) return <p className="muted">Todavía no hay registros.</p>;
  return (
    <>{keys.slice(0, n).map((d) => <section key={d} className="log-day"><h3 className="cap">{d === today ? 'Hoy' : formatDay(d)}</h3><ul className="log">{days.get(d)!.map((l) => { const h = by.get(l.habitId)!; return <li key={l.id}>
        <i className="dot" style={{ background: areaVar(h.area) }} /><span>{h.name}</span><b>{isBinary(h.kind) ? 'Completado' : `${formatNumber(l.value)} ${h.unit}`}</b>
        <button className="icon-btn" aria-label={`Quitar registro de ${h.name}`} onClick={() => { store.removeLog(l.id); toast(`${h.name}: registro quitado`, () => store.restoreLog(l.id)); }}><X size={17} strokeWidth={1.7} /></button></li>; })}</ul></section>)}
      {keys.length > n && <button className="btn" onClick={() => setN(n + 14)}>Ver días anteriores</button>}</>
  );
}

export function Planned({ sub }: { sub: SubTab }) {
  return (
    <div className="card starter">
      <span className="badge big"><Hourglass size={24} strokeWidth={1.9} aria-hidden /></span>
      <h3>{sub.label} está en camino</h3><p className="muted">{sub.about}</p><p className="mono">fase {sub.phase} del plan</p>
    </div>
  );
}
