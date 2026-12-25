'use client';
import { useState, type ReactNode } from 'react';
import { Activity, ArrowRight, BookOpen, Check, ChevronDown, Droplet, Flame, Hourglass, Minus, Moon, PenLine, Plus, Repeat2, Sparkles, Target, Footprints, X, type LucideIcon } from 'lucide-react';
import {
  addDays, formatDay, formatNumber, goalProgress, habitsFor, isBinary, isMet, logIndex, parseQuick, progressOn, ruleText, scheduleOn, streakOf,
  targetOn, valueOn, weekStart, widgetHabit, type Habit, type QuickItem,
} from '@habitos/core';
import { PctRing, YearMap } from './charts';
import { Link, useUi } from './context';
import { streakText } from './HabitDialogs';
import { RoutinesCard } from './Routines';
import { JournalCard } from './Journal';
import { VisionCard } from './Vision';

export function Panel({ title, icon: I, meta, className = '', children, style }: { title: string; icon?: LucideIcon; meta?: ReactNode; className?: string; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <section className={`card ${className}`} style={style}>
      <header>{I && <span className="badge"><I size={15} strokeWidth={2.2} aria-hidden /></span>}<h2>{title}</h2>{meta && <span className="meta">{meta}</span>}</header>
      {children}
    </section>
  );
}

const vibrate = () => { try { navigator.vibrate?.(12); } catch { /* sin vibración */ } };

export function useLogging() {
  const { store, today, toast, openHabit } = useUi();
  return (h: Habit, amount = h.step) => {
    vibrate();
    const before = logIndex(store.getState()).get(h.id)?.get(today);
    const undo = () => store.setDay(h.id, today, before ?? null);
    if (isBinary(h.kind)) {
      const had = isMet(h, logIndex(store.getState()), today);
      store.toggle(h, today, !had);
      toast(had ? `${h.name}: registro quitado` : `${h.name} completado`, undo);
    } else if (h.kind === 'limit' || h.kind === 'reduction') openHabit(h.id);
    else {
      if (amount > 0) store.addLog(h.id, today, amount);
      else { const v = (before ?? 0) + amount; store.setDay(h.id, today, v > 0 ? v : null); }
      toast(`${h.name}: ${amount > 0 ? '+' : ''}${formatNumber(amount)} ${h.unit}`, undo);
    }
  };
}

/** Fila de hábito: el círculo registra y el nombre abre el detalle. */
export function HabitRow({ h, side }: { h: Habit; /** Sustituye la racha. */ side?: ReactNode }) {
  const { idx, today, openHabit } = useUi();
  const log = useLogging();
  const met = isMet(h, idx, today), binary = isBinary(h.kind), ceiling = h.kind === 'limit' || h.kind === 'reduction';
  const s = streakOf(h, idx, today), p = progressOn(h, idx, today);
  const detail = binary ? ruleText(scheduleOn(h, today).rule) : `${formatNumber(valueOn(h, idx, today) ?? 0)}/${formatNumber(targetOn(h, today))} ${h.unit}`;
  return (
    <li className="row-h" data-done={met}>
      <button className="circle" onClick={() => log(h)} {...(binary ? { role: 'checkbox', 'aria-checked': met } : {})}
        aria-label={binary ? `${h.name} completado` : ceiling ? `Registrar ${h.name}` : `Sumar ${h.step} ${h.unit} a ${h.name}`}>
        <svg viewBox="0 0 36 36" aria-hidden><circle cx="18" cy="18" r="15" className="rim" />{!met && p > 0 && <circle cx="18" cy="18" r="15" className="part" pathLength={100} strokeDasharray={`${p * 100} 100`} transform="rotate(-90 18 18)" />}{met && <circle cx="18" cy="18" r="16" className="full" />}</svg>
        {met ? <Check size={17} strokeWidth={3} /> : !binary && <Plus size={15} strokeWidth={2.6} />}
      </button>
      <button className="name" onClick={() => openHabit(h.id)} aria-label={`${h.name}, ${detail}. Ver detalle`}><b>{h.name}</b><small>{detail}</small></button>
      {side ?? <span className="streak" title="Racha">{s.current > 0 ? `${s.current}${{ días: 'd', semanas: 's', meses: 'm' }[s.unit]}` : ''}</span>}
    </li>
  );
}

/** Los pendientes a la vista; lo ya hecho queda guardado hasta que se abra. */
export function DayList({ due }: { due: Habit[] }) {
  const { idx, today } = useUi();
  const wait = due.filter((h) => !isMet(h, idx, today)), done = due.filter((h) => isMet(h, idx, today));
  return <>{wait.length > 0 ? <ul className="rows">{wait.map((h) => <HabitRow key={h.id} h={h} />)}</ul> : <p className="muted">{due.length ? 'Completaste todo lo de hoy.' : 'Hoy es día de descanso.'}</p>}
    {done.length > 0 && <Fold label="Completados" count={done.length}><ul className="rows">{done.map((h) => <HabitRow key={h.id} h={h} />)}</ul></Fold>}</>;
}
export function Fold({ label, count, children }: { label: string; count?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="fold"><button aria-expanded={open} onClick={() => setOpen(!open)}><span>{label}</span>{count !== undefined && <span className="mono">{count}</span>}<ChevronDown size={18} aria-hidden /></button>{open && children}</div>;
}

const starters = [
  { name: 'Beber agua', icon: 'droplet', area: 'water', kind: 'accumulate', unit: 'ml', target: 2000, step: 250 },
  { name: 'Moverme', icon: 'footprints', area: 'health', kind: 'duration', unit: 'min', target: 30, step: 5 },
  { name: 'Leer', icon: 'book', area: 'learning', kind: 'quantity', unit: 'páginas', target: 20, step: 5 },
  { name: 'Meditar', icon: 'flower', area: 'wellness', kind: 'duration', unit: 'min', target: 10, step: 5 },
] as const;

/** Primer paso: un toque crea un hábito listo para usar. */
export function Starter() {
  const { store, today, editHabit, state } = useUi();
  const names = new Set(state.habits.map((h) => h.name));
  return (
    <Panel title="Hábitos" icon={Repeat2}>
      <div className="starter"><h3>Empieza con uno</h3><p className="muted">Toca un hábito para agregarlo o crea el tuyo.</p>
        <div className="chips">{starters.filter((s) => !names.has(s.name)).map(({ target, ...s }) => <button key={s.name} className="chip" onClick={() => store.saveHabit({
          ...s, id: crypto.randomUUID(), motivation: '', start: today, schedules: [{ from: today, rule: { type: 'daily' }, target }], pauses: [], archived: false, updatedAt: '' })}><Plus size={15} />{s.name}</button>)}</div>
        <button className="btn accent" onClick={() => editHabit(null)}>Crear mi primer hábito</button></div>
    </Panel>
  );
}

export function PlusMinus({ onLess, onMore, less, more, canLess }: { onLess: () => void; onMore: () => void; less: string; more: string; canLess: boolean }) {
  return <span className="pm"><button className="round" aria-label={less} disabled={!canLess} onClick={onLess}><Minus size={17} /></button><button className="round lit" aria-label={more} onClick={onMore}><Plus size={17} /></button></span>;
}

export function Water({ h }: { h: Habit }) {
  const { idx, today } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), p = Math.min(1, v / t);
  const n = Math.max(1, Math.round(t / h.step)), glasses = h.unit === 'ml' && h.step === 250;
  return (
    <Panel title="Agua" icon={Droplet} className="water" meta={glasses ? `${formatNumber(v / 1000)} de ${formatNumber(t / 1000)} L` : undefined}>
      <div className="water-in">
        <svg viewBox="0 0 70 96" aria-hidden>
          <defs><clipPath id="glass"><path d="M5 4h60l-5 82a7 7 0 0 1-7 6H17a7 7 0 0 1-7-6z" /></clipPath><linearGradient id="wet" x2="0" y2="1"><stop stopColor="var(--glow2)" /><stop offset="1" stopColor="var(--glow)" /></linearGradient></defs>
          <g clipPath="url(#glass)"><rect width="70" height="96" fill="var(--raised)" opacity=".6" /><rect x="19" y="8" width="5" height="80" rx="2.5" fill="var(--pill)" opacity=".6" />
            <g className="fill" style={{ transform: `translateY(${(1 - p) * 86}px)` }}><path d="M0 8q17-5 35 0t35 0v92H0z" fill="url(#wet)" /></g></g>
          <path d="M5 4h60l-5 82a7 7 0 0 1-7 6H17a7 7 0 0 1-7-6z" fill="none" stroke="var(--ink3)" strokeWidth="1.5" />
        </svg>
        <div><p className="num">{glasses ? formatNumber(v / 250) : formatNumber(v)}<span>/{glasses ? n : `${formatNumber(t)} ${h.unit}`}</span></p>
          {n <= 14 && <span className="drops" aria-hidden>{Array.from({ length: n }, (_, i) => <i key={i} data-on={v >= (i + 1) * h.step} />)}</span>}
          <PlusMinus canLess={v > 0} less={`Restar ${h.step} ${h.unit}`} more={`Sumar ${h.step} ${h.unit}`} onLess={() => log(h, -h.step)} onMore={() => log(h)} /></div>
      </div>
    </Panel>
  );
}

export function Sleep() {
  const { state, store, today } = useUi();
  const by = new Map(state.sleep.map((s) => [s.day, s.hours]));
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const known = days.flatMap((d) => by.get(d) ?? []);
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  const v = by.get(today), max = Math.max(9, ...known);
  const set = (n: number) => store.setSleep(today, n);
  return (
    <Panel title="Sueño" icon={Moon} className="sleep" meta={avg ? `promedio ${formatNumber(avg)} h` : 'última noche'}>
      <div className="between"><p className="num">{v === undefined ? '–' : formatNumber(v)}<span>h</span></p>
        <PlusMinus canLess={(v ?? 0) > 0} less="Media hora menos" more="Media hora más" onLess={() => set((v ?? 0) - 0.5)} onMore={() => set(v === undefined ? Math.round((avg || 7.5) * 2) / 2 : v + 0.5)} /></div>
      <div className="bars" role="img" aria-label={`Horas dormidas: ${days.map((d) => `${formatDay(d, { weekday: 'long' })} ${by.get(d) ?? 'sin registro'}`).join(', ')}`}>
        {avg > 0 && <i className="avg" style={{ bottom: `calc(20px + ${(avg / max) * 100}% - ${(avg / max) * 20}px)` }} />}
        {days.map((d) => <span key={d} data-today={d === today} title={`${formatDay(d)}: ${by.has(d) ? `${formatNumber(by.get(d)!)} h` : 'sin registro'}`}><b style={{ height: `${((by.get(d) ?? 0) / max) * 100}%` }} /><small>{formatDay(d, { weekday: 'narrow' })}</small></span>)}
      </div>
    </Panel>
  );
}

export function Move({ h }: { h: Habit }) {
  const { idx, today } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), a = h.step, b = h.step * 2;
  return (
    <Panel title={h.name} icon={Footprints} className="move" meta={`meta ${formatNumber(t)} ${h.unit}`}>
      <div className="move-in"><PctRing value={v / t} size={112}><strong>{formatNumber(v)}</strong><small>{h.unit}</small></PctRing>
        <div className="pads"><button className="pad lit" onClick={() => log(h, b)}>+{formatNumber(b)}</button><button className="pad" onClick={() => log(h, a)}>+{formatNumber(a)}</button>
          <button className="pad" disabled={!v} onClick={() => log(h, -b)}>−{formatNumber(b)}</button><button className="pad" disabled={!v} onClick={() => log(h, -a)}>−{formatNumber(a)}</button></div></div>
    </Panel>
  );
}

export function Reading({ h }: { h: Habit }) {
  const { idx, today, openHabit } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today);
  let week = 0; for (let d = weekStart(today); d <= today; d = addDays(d, 1)) week += valueOn(h, idx, d) ?? 0;
  return (
    <Panel title={h.name} icon={BookOpen} className="reading" meta="hoy">
      <button className="num plain" onClick={() => openHabit(h.id)} aria-label={`${h.name}: ${v} de ${t} ${h.unit}. Ver detalle`}>{formatNumber(v)}<span>/ {formatNumber(t)} {h.unit}</span></button>
      <span className="bar"><i style={{ width: `${Math.min(100, (v / t) * 100)}%` }} /></span>
      <p className="mono">{v >= t ? 'objetivo cumplido' : `faltan ${formatNumber(t - v)}`} · {formatNumber(week)} esta semana</p>
      <div className="pads four">{[-h.step, -1, 1, h.step].filter((n, i, l) => l.indexOf(n) === i).map((n) => <button key={n} className={n > 0 ? 'pad lit' : 'pad'} disabled={n < 0 && !v} onClick={() => log(h, n)}>{n > 0 ? '+' : '−'}{formatNumber(Math.abs(n))}</button>)}</div>
    </Panel>
  );
}

export const MOODS = ['Muy mal', 'Mal', 'Neutral', 'Bien', 'Excelente'];
export const ENERGY = ['Vacía', 'Baja', 'Estable', 'Alta', 'Plena'];

export function CheckIn() {
  const { state, store, today } = useUi();
  const c = state.checkins.find((x) => x.day === today);
  const Scale = ({ k, title, names }: { k: 'mood' | 'energy'; title: string; names: string[] }) => (
    <fieldset className="scale5"><legend>{title}</legend><div>{names.map((n, i) => <button key={n} aria-pressed={c?.[k] === i + 1} onClick={() => { vibrate(); store.setCheckin(today, { [k]: c?.[k] === i + 1 ? undefined : i + 1 }); }}>
      <svg viewBox="0 0 30 16" aria-hidden>{[0, 1, 2, 3, 4].map((j) => <rect key={j} x={j * 6 + 1} width="3.6" rx="1.4" height={j <= i ? 3 + j * 2.8 : 2.4} y={16 - (j <= i ? 3 + j * 2.8 : 2.4)} />)}</svg>{n}</button>)}</div></fieldset>
  );
  return <Panel title="Cómo estás" icon={Activity} className="checkin">{Scale({ k: 'mood', title: 'Ánimo', names: MOODS })}{Scale({ k: 'energy', title: 'Energía', names: ENERGY })}</Panel>;
}

const MARKS = [3, 7, 14, 21, 30, 60, 100, 180, 365, 730, 1095];
export function Streaks({ habits }: { habits: Habit[] }) {
  const { idx, today, openHabit } = useUi();
  const list = habits.map((h) => ({ h, s: streakOf(h, idx, today) })).filter((x) => x.s.best > 0).sort((a, b) => b.s.current - a.s.current).slice(0, 4);
  return (
    <Panel title="Rachas" icon={Flame} className="streaks" meta="seguidos">
      {list.length ? <ul>{list.map(({ h, s }) => { const next = MARKS.find((m) => m > s.current) ?? s.current + 365; return (
        <li key={h.id}><span className="count"><b>{s.current}</b><small>{streakText(s.current, s.unit).split(' ')[1]}</small></span>
          <button onClick={() => openHabit(h.id)}><b>{h.name}</b><small className="mono">{next - s.current} para llegar a {next}</small><span className="bar"><i style={{ width: `${(s.current / next) * 100}%` }} /></span></button>
          <small className="mono best">mejor {s.best}</small></li>); })}</ul> : <p className="muted">Tu primera racha empieza con el siguiente registro.</p>}
    </Panel>
  );
}

export function OneLine() {
  const { state, store, today } = useUi();
  const text = state.entries.find((l) => l.line && l.day === today)?.text ?? '';
  const past = state.entries.filter((l) => l.line && l.day < today).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 3);
  return (
    <Panel title="Una línea al día" icon={PenLine} className="line" meta={text ? 'guardada' : undefined}>
      <textarea id="line-today" rows={2} maxLength={2000} value={text} onChange={(e) => store.setLine(today, e.target.value)} placeholder="¿Qué vale la pena recordar de hoy?" aria-label="¿Qué vale la pena recordar de hoy?" />
      {past.length > 0 && <ul className="past">{past.map((l) => <li key={l.id}><span className="mono">{formatDay(l.day, { weekday: 'short', day: 'numeric' })}</span> {l.text}</li>)}</ul>}
    </Panel>
  );
}

const describe = (i: QuickItem, today: string) => {
  const when = i.type === 'unknown' || i.day === today ? '' : ` · ${formatDay(i.day, { weekday: 'long', day: 'numeric' })}`;
  if (i.type === 'habit') return [i.habit.name, `${isBinary(i.habit.kind) ? 'completado' : `+${formatNumber(i.value)} ${i.habit.unit}`}${when}`];
  if (i.type === 'sleep') return ['Sueño', `${formatNumber(i.hours)} h${when}`];
  if (i.type === 'mood') return ['Ánimo', `${MOODS[i.mood - 1]}${when}`];
  return [i.text, 'no lo reconocí'];
};

export function QuickLog() {
  const { state, store, today, toast } = useUi();
  const [text, setText] = useState('');
  const [items, setItems] = useState<QuickItem[] | null>(null);
  const [open, setOpen] = useState(false);
  const good = items?.filter((i) => i.type !== 'unknown') ?? [];
  const sort = () => setItems(parseQuick(text, state.habits, today));
  function save() {
    const before = store.getState();
    for (const i of good) {
      if (i.type === 'habit') { if (isBinary(i.habit.kind)) store.toggle(i.habit, i.day, true); else store.addLog(i.habit.id, i.day, i.value); }
      else if (i.type === 'sleep') store.setSleep(i.day, i.hours);
      else if (i.type === 'mood') store.setCheckin(i.day, { mood: i.mood });
    }
    const n = good.length;
    setItems(null); setText(''); setOpen(false);
    toast(`${n} ${n === 1 ? 'registro guardado' : 'registros guardados'}`, () => store.replace(before));
  }
  const examples = ['leí 20 páginas', 'dormí 7 horas y media', 'tomé 2 vasos de agua'];
  return (
    <Panel title="Cuéntame tu día" icon={Sparkles} className="quick" meta={open ? 'una idea por línea' : undefined}>
      {items ? <>
        <ul className="found">{items.map((i, n) => { const [a, b] = describe(i, today); return <li key={n} data-bad={i.type === 'unknown'}><b>{a}</b><span className="mono">{b}</span><button className="icon-btn" aria-label={`Quitar ${a}`} onClick={() => { const l = items.filter((_, x) => x !== n); setItems(l.length ? l : null); }}><X size={16} /></button></li>; })}</ul>
        <div className="row"><button className="btn accent" disabled={!good.length} onClick={save}>Guardar {good.length || ''}</button><button className="btn" onClick={() => setItems(null)}>Corregir</button></div>
      </> : <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) sort(); }}>
        <textarea id="quick" data-open={open} rows={open ? 3 : 1} value={text} onFocus={() => setOpen(true)} maxLength={1000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim()) sort(); }} placeholder={open ? 'leí 20 páginas\ntomé dos vasos de agua' : 'Escribe lo que hiciste hoy'} aria-label="Cuéntame tu día" />
        {open && <div className="quick-foot"><div className="chips">{examples.map((x) => <button type="button" key={x} className="eg" onClick={() => setText((t) => (t.trim() ? `${t.trimEnd()}\n${x}` : x))}>{x}</button>)}</div>
          <button className="btn accent pillish" disabled={!text.trim()}>Ordenar<ArrowRight size={16} /></button></div>}
      </form>}
    </Panel>
  );
}

function Hero() {
  const { state, idx, today } = useUi();
  const active = state.habits.filter((h) => !h.archived), due = habitsFor(active, idx, today, today);
  const pct = due.length ? Math.round((due.reduce((a, h) => a + progressOn(h, idx, today), 0) / due.length) * 100) : 0;
  const hour = new Date().getHours(), hi = hour >= 5 && hour < 12 ? 'Buenos días' : hour >= 12 && hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const waiting = due.filter((h) => !isMet(h, idx, today));
  return (
    <section className="card hero">
      <div className="hero-top"><div><p className="mono weekday">{formatDay(today, { weekday: 'long' })}</p>
        <h1 className="date"><span>{formatDay(today, { month: 'short' }).replace('.', '')}</span> {Number(today.slice(8))}</h1></div>
        <PctRing value={pct / 100} size={112}><strong>{pct}<sup>%</sup></strong><small>hoy</small></PctRing></div>
      <p className="hello"><b>{hi}{state.settings.name && `, ${state.settings.name}`}.</b> <span>{!due.length ? 'Agrega un hábito para empezar.' : waiting[0] ? `Sigue: ${waiting[0].name.toLocaleLowerCase('es')}` : 'Completaste todo lo de hoy.'}</span></p>
    </section>
  );
}

function GoalsCard() {
  const { state, idx, today } = useUi();
  const goals = state.goals.filter((g) => !g.archived).map((g) => ({ g, p: goalProgress(g, state.habits, idx, today) })).sort((a, b) => Number(a.p.done) - Number(b.p.done) || b.p.pct - a.p.pct).slice(0, 3);
  return (
    <Panel title="Metas" icon={Target} className="goals" meta={<Link tab="metas" sub="objetivos">ver todas</Link>}>
      {goals.length ? <ul>{goals.map(({ g, p }) => <li key={g.id}><b>{g.name}</b><span className="mono">{p.pct}%</span><span className="bar"><i style={{ width: `${p.pct}%` }} /></span></li>)}</ul>
        : <><p className="muted">Elige hacia dónde vas. Tus hábitos harán avanzar la meta.</p><Link tab="metas" sub="objetivos" className="btn">Crear una meta</Link></>}
    </Panel>
  );
}

function Countdown() {
  const { state, idx, today } = useUi();
  const next = state.goals.map((g) => ({ g, p: goalProgress(g, state.habits, idx, today) })).filter((x) => !x.p.done && x.p.daysLeft !== null && x.p.daysLeft >= 0).sort((a, b) => a.p.daysLeft! - b.p.daysLeft!)[0];
  return (
    <Panel title="Cuenta regresiva" icon={Hourglass}>{next ? <><p className="num">{next.p.daysLeft}<span>{next.p.daysLeft === 1 ? 'día' : 'días'}</span></p><p className="count-goal"><b>{next.g.name}</b><span className="mono">{next.p.pct}% · {formatDay(next.g.due!, { day: 'numeric', month: 'long', year: 'numeric' })}</span></p></>
      : <><p className="muted">Aquí verás los días que faltan para tu próxima meta con fecha.</p><Link tab="metas" sub="objetivos" className="btn">Ver mis metas</Link></>}</Panel>
  );
}

export function Home() {
  const { state, idx, today } = useUi();
  const active = state.habits.filter((h) => !h.archived);
  const due = habitsFor(active, idx, today, today), done = due.filter((h) => isMet(h, idx, today)).length;
  const fed = (id: string, W: (p: { h: Habit }) => ReactNode) => { const h = widgetHabit(id, state.habits); return h && <W h={h} />; };
  const part = (id: string): ReactNode => {
    switch (id) {
      case 'hero': return <Hero />;
      case 'quick': return <QuickLog />;
      case 'goals': return <GoalsCard />;
      case 'routines': return <RoutinesCard />;
      case 'vision': return <VisionCard />;
      case 'countdown': return <Countdown />;
      case 'habits': return active.length ? <Panel title="Hábitos" icon={Repeat2} meta={`${done}/${due.length} hoy`} className="grow"><DayList due={due} /></Panel> : <Starter />;
      case 'streaks': return <Streaks habits={active} />;
      case 'water': return fed(id, Water);
      case 'move': case 'calm': return fed(id, Move);
      case 'reading': return fed(id, Reading);
      case 'sleep': return <Sleep />;
      case 'checkin': return <CheckIn />;
      case 'line': return <OneLine />;
      case 'journal': return <JournalCard />;
      case 'map': return active.length > 0 && <Panel title="Mapa de constancia" className="map-panel" icon={Activity} meta="últimos 12 meses"><YearMap habits={active} idx={idx} today={today} /></Panel>;
      default: return null;
    }
  };
  if (state.widgets) return <div className="free">{state.widgets.map((w) => { const x = part(w.id); return x && <div key={w.id} data-size={w.size}>{x}</div>; })}{!state.widgets.length && <Panel title="Tu inicio está vacío"><Link tab="inicio" sub="widgets" className="btn accent">Elegir widgets</Link></Panel>}</div>;
  return (
    <div className="home">
      <div className="col">{part('hero')}{part('habits')}</div>
      <div className="col">{part('quick')}{part('water')}{part('goals')}</div>
      <Link tab="inicio" sub="widgets" className="linkish">Agregar más a tu inicio</Link>
    </div>
  );
}
