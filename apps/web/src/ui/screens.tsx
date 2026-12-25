'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Hourglass, Trash2 } from 'lucide-react';
import {
  activeDayStreak, addDays, consistency, formatDay, formatNumber, habitsFor, isBinary, isMet, monthEnd, monthStart, ruleText, scheduleOn,
  statusNames, statusOn, streakOf, targetText, type Habit, type SubTab,
} from '@habitos/core';
import { areaVar, DayMark, StatusKey, YearMap } from './charts';
import { useUi } from './context';
import { streakText } from './HabitDialogs';
import { HabitIcon } from './icons';
import { DayList, Fold, Panel, Starter } from './panels';

export function Today() {
  const { state, idx, today } = useUi();
  const active = state.habits.filter((h) => !h.archived);
  if (!active.length) return <Starter />;
  const due = habitsFor(active, idx, today, today);
  const rest = active.filter((h) => !due.includes(h));
  return (
    <div className="stack narrow">
      <Panel title="Hábitos de hoy" meta={`${due.filter((h) => isMet(h, idx, today)).length}/${due.length}`}><DayList due={due} />
        {rest.length > 0 && <Fold label="Hoy no tocan" count={rest.length}><ul className="habits">{rest.map((h) => <Listed key={h.id} h={h} note={{ paused: 'En pausa', rest: 'Descanso o meta del periodo cumplida' }[statusOn(h, idx, today, today) as 'paused' | 'rest'] ?? 'Fuera de sus fechas'} />)}</ul></Fold>}</Panel>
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
  const { state, idx, today, openHabit } = useUi();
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
  const table = <>
        <div className="scroll"><table className="matrix"><thead><tr><th scope="col"><span className="sr">Hábito</span></th>{days.map((d) => <th key={d} scope="col" data-today={d === today}>{Number(d.slice(8))}</th>)}<th scope="col">Total</th></tr></thead>
          <tbody>{shown.map((h) => { const r = consistency(h, idx, month, end, today); return <tr key={h.id} style={{ color: areaVar(h.area) }}><th scope="row"><button onClick={() => openHabit(h.id)}>{h.name}</button></th>
            {days.map((d) => { const s = statusOn(h, idx, d, today); return <td key={d} title={`${formatDay(d)}: ${statusNames[s]}`}><DayMark status={s} size={16} /><span className="sr">{statusNames[s]}</span></td>; })}
            <td className="tot">{r.pct === null ? '–' : `${r.pct}%`}</td></tr>; })}</tbody></table></div>
        <StatusKey only={['completed', 'partial', 'pending', 'missed', 'rest', 'paused']} />
      </>;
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
        {!one && <ul className="rates">{active.map((h) => { const r = consistency(h, idx, month, end, today); return <li key={h.id}><button onClick={() => setPick(h.id)} aria-label={`${h.name}: ${r.pct === null ? 'sin datos' : `${r.pct} por ciento`}. Ver solo este hábito`}><b>{h.name}</b><span className="mono">{r.pct === null ? '–' : `${r.pct}%`}</span><span className="bar"><i style={{ width: `${r.pct ?? 0}%` }} /></span></button></li>; })}</ul>}
        {one ? table : <Fold label="Ver día por día">{table}</Fold>}
      </section>
      <section className="card map"><header><h2>Últimos doce meses</h2></header><YearMap habits={shown} idx={idx} today={today} area={one?.area} /></section>
    </div>
  );
}

export function Activity() {
  const { state, store, today, toast } = useUi();
  const [n, setN] = useState(7);
  const by = new Map(state.habits.map((h) => [h.id, h]));
  const days = new Map<string, typeof state.logs>();
  for (const l of state.logs) if (!l.deleted && l.day <= today) days.set(l.day, [...(days.get(l.day) ?? []), l]);
  const keys = [...days.keys()].sort().reverse();
  if (!keys.length) return <div className="empty card"><h2>Sin registros todavía</h2><p>Aquí verás cada registro que hagas, y podrás quitar los que no correspondan.</p></div>;
  return (
    <div className="stack">
      {keys.slice(0, n).map((d) => <section key={d} className="card"><header><h2 className="cap">{d === today ? 'Hoy' : formatDay(d)}</h2></header><ul className="log">{days.get(d)!.map((l) => { const h = by.get(l.habitId); return h && <li key={l.id}>
        <i className="dot" style={{ background: areaVar(h.area) }} /><span>{h.name}</span><b>{isBinary(h.kind) ? 'Completado' : `${formatNumber(l.value)} ${h.unit}`}</b>
        <button className="icon-btn" aria-label={`Quitar registro de ${h.name}`} onClick={() => { store.removeLog(l.id); toast(`${h.name}: registro quitado`, () => store.restoreLog(l.id)); }}><Trash2 size={17} /></button></li>; })}</ul></section>)}
      {keys.length > n && <button className="btn wide" onClick={() => setN(n + 14)}>Ver días anteriores</button>}
    </div>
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
