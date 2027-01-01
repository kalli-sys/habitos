'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Hourglass, X } from 'lucide-react';
import {
  activeDayStreak, addDays, consistency, dayProgress, formatDay, formatNumber, isBinary, isMet, monthEnd, monthStart, ruleText, scheduleOn,
  statusNames, startText, statusOn, streakOf, targetText, type Habit, type SubTab,
} from '@habitos/core';
import { Dial, YearMap } from './charts';
import { useUi } from './context';
import { streakText } from './HabitDialogs';
import { HabitIcon } from './icons';
import { DayList, DayStrip, Fold, Panel, Starter } from './panels';
import { Routines } from './Routines';
import { RaceCards } from './Races';
import { Pages } from './Pages';

/** Los hábitos del día, las rutinas y la lista completa, en una sola pantalla. */
export function MyHabits() {
  const { state, idx, today } = useUi();
  const [day, setDay] = useState(today);
  const active = state.habits.filter((h) => !h.archived);
  if (!state.habits.length) return <Starter />;
  const { due, done } = dayProgress(active, idx, day, today);
  return (
    <div className="home mine"><DayStrip day={day} onPick={setDay} />
      <div className="col"><Panel title={day === today ? 'Hoy' : <span className="cap">{formatDay(day)}</span>} meta={`${done} de ${due.length}`}>{due.length ? <DayList due={due} day={day} /> : <p className="muted">Este día no toca ningún hábito.</p>}</Panel></div>
      <div className="col">{active.length > 0 && <Routines />}<Fold label="Todos mis hábitos" count={active.length}><All /></Fold></div>
    </div>
  );
}

function Listed({ h, note }: { h: Habit; note: string }) {
  const { openHabit } = useUi();
  return <li className="habit"><button className="habit-main" onClick={() => openHabit(h.id)}><span className="tile"><HabitIcon name={h.icon} /></span><span className="habit-text"><b>{h.name}</b><small>{note}</small></span></button></li>;
}

function All() {
  const { state, idx, today } = useUi();
  const [q, setQ] = useState('');
  const found = state.habits.filter((h) => h.name.toLocaleLowerCase('es').includes(q.trim().toLocaleLowerCase('es')));
  const note = (h: Habit) => [!h.archived && statusOn(h, idx, today, today) === 'paused' && 'En pausa', startText(h, today), ruleText(scheduleOn(h, today).rule), targetText(h, today)].filter(Boolean).join(' · ');
  const live = found.filter((h) => !h.archived), old = found.filter((h) => h.archived);
  return (
    <>{state.habits.length > 8 && <input id="q" className="search" type="search" placeholder="Buscar un hábito" aria-label="Buscar un hábito" value={q} onChange={(e) => setQ(e.target.value)} />}
      <Pages items={live} label="hábitos" filter={q}>{(shown) => <ul className="habits">{shown.map((h) => <Listed key={h.id} h={h} note={note(h)} />)}</ul>}</Pages>
      {old.length > 0 && <Fold label="Archivados" count={old.length}><Pages items={old} label="hábitos archivados" filter={q}>{(shown) => <ul className="habits">{shown.map((h) => <Listed key={h.id} h={h} note={note(h)} />)}</ul>}</Pages></Fold>}
      {!found.length && <p className="muted">Ningún hábito coincide con «{q}».</p>}</>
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
      <section className="card pulse" aria-label="Resumen del mes">
        <div className="pulse-dial"><Dial pct={a ?? 0} /><strong>{a === null ? '–' : <>{a}<sup>%</sup></>}</strong><span>Constancia</span></div>
        <dl><div><dt>Racha</dt><dd>{st.current}<small>{streakText(st.current, st.unit).split(' ')[1]}</small></dd><i className="thin" aria-hidden><b style={{ width: `${st.best ? Math.min(100, (st.current / st.best) * 100) : 0}%` }} /></i><p>{st.best > st.current ? `La mejor: ${streakText(st.best, st.unit)}` : st.best ? 'Es tu mejor racha' : 'Empieza hoy'}</p></div>
          <div><dt>Completados</dt><dd>{now.done}{now.due > 0 && <small>de {now.due}</small>}</dd><i className="thin" aria-hidden><b style={{ width: `${a ?? 0}%` }} /></i>{a !== null && b !== null && <p>{a === b ? 'Igual que el mes anterior' : <><em data-up={a > b}>{a > b ? '+' : '−'}{Math.abs(a - b)}</em> {Math.abs(a - b) === 1 ? 'punto' : 'puntos'} que el mes anterior</>}</p>}</div></dl>
      </section>
      {!one && <RaceCards />}
      <section className="card">
        <header><h2 className="cap">{formatDay(month, { month: 'long', year: 'numeric' })}</h2><span className="row">
          <button className="icon-btn" aria-label="Mes anterior" onClick={() => setMonth(monthStart(addDays(month, -1)))}><ChevronLeft size={20} /></button>
          <button className="icon-btn" aria-label="Mes siguiente" disabled={end >= today} onClick={() => setMonth(addDays(end, 1))}><ChevronRight size={20} /></button></span></header>
        <Pages items={shown} label="hábitos del mes" filter={pick}>{(some) => <MonthGrid habits={some} days={days} onName={one ? undefined : setPick} />}</Pages>
      </section>
      <section className="card map"><header><h2>Últimos doce meses</h2></header><YearMap habits={shown} idx={idx} today={today} /></section>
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
      <tbody>{habits.map((h) => { const r = consistency(h, idx, first, days[days.length - 1]!, today); return <tr key={h.id}><th scope="row"><button onClick={() => (onName ? onName(h.id) : openHabit(h.id))}><b>{h.name}</b><small>{r.pct === null ? 'sin datos' : `${r.pct}%`}</small></button></th>
        {days.map((d) => { const s = statusOn(h, idx, d, today), off = d > today || d < h.start; return <td key={d}><button data-s={s} disabled={off} aria-pressed={s === 'completed'} aria-label={`${h.name}, ${formatDay(d)}: ${statusNames[s]}`} onClick={() => mark(h, d)}><i /></button></td>; })}</tr>; })}</tbody></table></div>
  );
}

/** Lo registrado día por día, para revisar cantidades o quitar un error. */
function Records({ habits }: { habits: Habit[] }) {
  const { state, store, today, toast } = useUi();
  const by = new Map(habits.map((h) => [h.id, h])), logs = state.logs.filter((l) => !l.deleted && l.day <= today && by.has(l.habitId)).sort((a, b) => b.day.localeCompare(a.day));
  if (!logs.length) return <p className="muted">Todavía no hay registros.</p>;
  return (
    <Pages items={logs} label="registros" filter={habits.length === 1 ? habits[0]!.id : ''}>{(shown) => [...new Set(shown.map((l) => l.day))].map((d) => <section key={d} className="log-day"><h3 className="cap">{d === today ? 'Hoy' : formatDay(d)}</h3><ul className="log">{shown.filter((l) => l.day === d).map((l) => { const h = by.get(l.habitId)!; return <li key={l.id}>
        <span>{h.name}</span><b>{isBinary(h.kind) ? 'Completado' : `${formatNumber(l.value)} ${h.unit}`}</b>
        <button className="icon-btn" aria-label={`Quitar registro de ${h.name}`} onClick={() => { store.removeLog(l.id); toast(`${h.name}: registro quitado`, () => store.restoreLog(l.id)); }}><X size={17} strokeWidth={1.7} /></button></li>; })}</ul></section>)}</Pages>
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
