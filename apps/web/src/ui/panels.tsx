'use client';
import { useState, type ReactNode } from 'react';
import { Activity, Angry, BookOpen, Check, ChevronDown, Droplet, Flame, Frown, Hourglass, Laugh, Meh, Minus, Moon, PenLine, Plus, Repeat2, Smile, SlidersHorizontal, Sparkles, Target, Footprints, type LucideIcon } from 'lucide-react';
import { shownWidgets,
  activeDayStreak, addDays, amountText, consistency, dayProgress, monthStart, formatDay, formatNumber, goalProgress, hoursText, inGlasses, isBinary, isMet, logIndex, progressOn, ruleText, scheduleOn, stepText, streakOf,
  targetOn, valueOn, weekStart, widgetHabit, type Habit,
  shownEntries,
} from '@habitos/core';
import { DotChart, Gauge, PctRing, Ticks, YearMap } from './charts';
import { Link, useUi } from './context';
import { streakText } from './HabitDialogs';
import { HabitIcon } from './icons';
import { RoutinesCard } from './Routines';
import { QuickForm } from './Quick';
import { JournalCard } from './Journal';
import { VisionCard } from './Vision';
import { EditView } from './Widgets';
import { Pages } from './Pages';

export function Panel({ title, icon: I, meta, className = '', children, style }: { title: ReactNode; icon?: LucideIcon; meta?: ReactNode; className?: string; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <section className={`card ${className}`} style={style}>
      <header>{I && <span className="badge"><I size={15} strokeWidth={2.2} aria-hidden /></span>}<h2>{title}</h2>{meta && <span className="meta">{meta}</span>}</header>
      {children}
    </section>
  );
}

const vibrate = () => { try { navigator.vibrate?.(12); } catch { /* sin vibración */ } };

/** Registra en `day`, que por omisión es hoy. */
export function useLogging(on?: string) {
  const { store, today: now, toast, openHabit } = useUi(), today = on ?? now;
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

/** Fila de hábito: icono, avance y racha; el botón de la derecha dice cuánto suma y el nombre abre el detalle. */
export function HabitRow({ h, side, day }: { h: Habit; /** Sustituye la racha. */ side?: ReactNode; /** Día que se marca. */ day?: string }) {
  const { idx, today: now, openHabit } = useUi(), today = day ?? now;
  const log = useLogging(day);
  const met = isMet(h, idx, today), binary = isBinary(h.kind), ceiling = h.kind === 'limit' || h.kind === 'reduction';
  const s = streakOf(h, idx, now), p = progressOn(h, idx, today);
  const detail = binary ? ruleText(scheduleOn(h, today).rule) : amountText(h, valueOn(h, idx, today) ?? 0, targetOn(h, today));
  return (
    <li className="row-h" data-done={met}>
      <button className="name" onClick={() => openHabit(h.id)} aria-label={`${h.name}, ${detail}. Ver detalle`}><span className="orb"><svg viewBox="0 0 48 48" aria-hidden><circle cx="24" cy="24" r="22.5" className="track" />{p > 0 && !ceiling && <circle cx="24" cy="24" r="22.5" className="part" pathLength={100} strokeDasharray={`${Math.min(1, p) * 100} 100`} transform="rotate(-90 24 24)" />}</svg><HabitIcon name={h.icon} /></span>
        <span className="what"><b>{h.name}</b><small><span>{detail}</span>{!side && s.current > 1 && <span className="streak"><Flame size={14} aria-hidden />{streakText(s.current, s.unit)}</span>}</small></span></button>
      {side ?? <Ticks h={h} idx={idx} today={today} />}
      <button className="mark-it" data-add={!binary && !met} onClick={() => (met && !binary ? openHabit(h.id) : log(h))} {...(binary ? { role: 'checkbox', 'aria-checked': met } : {})}
        aria-label={binary ? `${h.name} completado` : met ? `${h.name} completado. Cambiar cantidad` : ceiling ? `Registrar ${h.name}` : `Sumar ${formatNumber(h.step)} ${h.unit} a ${h.name}`}>
        {binary || met ? <Check size={20} strokeWidth={2.4} /> : ceiling ? <Plus size={18} strokeWidth={2} /> : stepText(h)}</button>
    </li>
  );
}

/** Primero lo pendiente y después lo hecho, siempre a la vista: un toque marca o desmarca. */
export function DayList({ due, day }: { due: Habit[]; day?: string }) {
  const { idx, today } = useUi(), on = day ?? today;
  const list = [...due.filter((h) => !isMet(h, idx, on)), ...due.filter((h) => isMet(h, idx, on))];
  return list.length ? <Pages items={list} label="hábitos del día" filter={on}>{(shown) => <ul className="rows">{shown.map((h) => <HabitRow key={h.id} h={h} day={day} />)}</ul>}</Pages> : <p className="muted">Día de descanso.</p>;
}
/** Los últimos siete días. Elegir uno muestra sus hábitos para revisarlos o marcarlos. */
export function DayStrip({ day, onPick }: { day: string; onPick: (d: string) => void }) {
  const { state, idx, today } = useUi();
  return (
    <div className="strip-days" role="group" aria-label="Elegir día">{Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => { const { pct } = dayProgress(state.habits, idx, d, today); return (
      <button key={d} aria-pressed={d === day} aria-label={`${d === today ? 'Hoy, ' : ''}${formatDay(d)}, ${pct} por ciento`} onClick={() => onPick(d)}><small>{d === today ? 'Hoy' : formatDay(d, { weekday: 'short' }).replace('.', '')}</small>
        <span><svg viewBox="0 0 36 36" aria-hidden><circle cx="18" cy="18" r="16" className="track" />{pct > 0 && <circle cx="18" cy="18" r="16" className="part" pathLength={100} strokeDasharray={`${pct} 100`} transform="rotate(-90 18 18)" />}</svg>{Number(d.slice(8))}</span></button>); })}</div>
  );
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

/** Cada vaso se toca para llenarlo; tocar el último lleno lo vacía. */
export function Water({ h }: { h: Habit }) {
  const { idx, store, today } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), n = Math.max(1, Math.round(t / h.step)), glasses = inGlasses(h), full = Math.floor(v / h.step + 0.001);
  const fill = (i: number) => { vibrate(); store.setDay(h.id, today, full === i + 1 ? (i ? i * h.step : null) : (i + 1) * h.step); };
  const left = Math.max(0, n - full);
  return (
    <Panel title="Agua" icon={Droplet} className="water">
      <p className="lead-num"><b>{glasses ? formatNumber(v / 250) : formatNumber(v)}</b> de {glasses ? `${n} vasos` : `${formatNumber(t)} ${h.unit}`}<span>{left ? (glasses ? `Te ${left === 1 ? 'falta 1' : `faltan ${left}`}` : '') : 'Listo por hoy'}</span></p>
      {n <= 12 ? <div className="glasses">{Array.from({ length: n }, (_, i) => <button key={i} data-on={i < full} aria-pressed={i < full} aria-label={glasses ? `Vaso ${i + 1}` : `${formatNumber((i + 1) * h.step)} ${h.unit}`} onClick={() => fill(i)} />)}</div>
        : <><span className="bar"><i style={{ width: `${Math.min(100, (v / t) * 100)}%` }} /></span><PlusMinus canLess={v > 0} less={`Restar ${h.step} ${h.unit}`} more={`Sumar ${h.step} ${h.unit}`} onLess={() => log(h, -h.step)} onMore={() => log(h)} /></>}
    </Panel>
  );
}

export function Sleep() {
  const { state, store, today } = useUi();
  const [day, setDay] = useState(today), [half, setHalf] = useState<{ from?: string; to?: string }>({});
  const by = new Map(state.sleep.map((s) => [s.day, s])), night = by.get(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const known = days.flatMap((d) => by.get(d)?.hours ?? []);
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0, max = Math.max(9, ...known);
  const at = { from: night?.from ?? half.from ?? '', to: night?.to ?? half.to ?? '' };
  // Se guarda cuando están las dos horas; mientras falta una, la otra espera aquí.
  const set = (p: { from?: string; to?: string }) => { const n = { ...at, ...p }; if (n.from && n.to) { store.setSleepTimes(day, n.from, n.to); setHalf({}); } else setHalf(n); };
  const text = (d: string) => (by.has(d) ? hoursText(by.get(d)!.hours) : 'sin registro');
  return (
    <Panel title="Sueño" icon={Moon} className="sleep" meta={avg ? `promedio ${hoursText(avg)}` : undefined}>
      <Gauge value={night?.hours ?? 0}><Hours value={night?.hours} /><span className="muted">{day === today ? 'anoche' : `noche del ${formatDay(addDays(day, -1), { weekday: 'long' })}`}</span></Gauge>
      <div className="bedtimes"><label><span>Me dormí</span><input type="time" value={at.from} onChange={(e) => set({ from: e.target.value })} /></label><label><span>Desperté</span><input type="time" value={at.to} onChange={(e) => set({ to: e.target.value })} /></label></div>
      <div className="bars" role="group" aria-label="Elegir otra noche">{days.map((d) => <button key={d} data-today={d === day} aria-pressed={d === day} aria-label={`${formatDay(d)}: ${text(d)}`} onClick={() => { setDay(d); setHalf({}); }}><b style={{ height: `${((by.get(d)?.hours ?? 0) / max) * 100}%` }} /><small>{formatDay(d, { weekday: 'narrow' })}</small></button>)}</div>
    </Panel>
  );
}
/** «7 h 30 min» con las cifras grandes. */
function Hours({ value }: { value?: number }) {
  return <strong className="num">{value === undefined ? '–' : hoursText(value).split(' ').map((x, i) => (i % 2 ? <span key={i}>{x}</span> : x))}</strong>;
}

export function Move({ h }: { h: Habit }) {
  const { idx, today } = useUi();
  const log = useLogging();
  const v = valueOn(h, idx, today) ?? 0, t = targetOn(h, today), a = h.step;
  return (
    <Panel title={h.name} icon={Footprints} className="move">
      <div className="move-in"><PctRing value={v / t} size={92} width={3}><HabitIcon name={h.icon} /></PctRing>
        <div><p className="lead-num"><b>{formatNumber(v)}</b> de {formatNumber(t)} {h.unit}</p>
          <div className="pads">{[-a, a, a * 2].map((n) => <button key={n} className="pad" disabled={n < 0 && !v} aria-label={`${n > 0 ? 'Sumar' : 'Restar'} ${formatNumber(Math.abs(n))} ${h.unit}`} onClick={() => log(h, n)}>{n > 0 ? '+' : '−'}{formatNumber(Math.abs(n))}</button>)}</div></div></div>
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

const faces = [Angry, Frown, Meh, Smile, Laugh];
export function MoodPicker() {
  const { state, store, today } = useUi();
  const mood = state.checkins.find((x) => x.day === today)?.mood;
  return <div className="faces">{MOODS.map((n, i) => { const I = faces[i]!; return <button key={n} aria-pressed={mood === i + 1} onClick={() => { vibrate(); store.setCheckin(today, { mood: mood === i + 1 ? undefined : i + 1 }); }}><span><I size={30} strokeWidth={1.4} aria-hidden /></span><small>{n}</small></button>; })}</div>;
}
export function CheckIn({ energy = true }: { energy?: boolean }) {
  const { state, store, today } = useUi();
  const e = state.checkins.find((x) => x.day === today)?.energy;
  return <Panel title="¿Cómo te sientes?" icon={Activity} className="checkin"><MoodPicker />{energy && <fieldset className="scale5"><legend>Energía</legend><div>{ENERGY.map((n, i) => <button key={n} aria-pressed={e === i + 1} onClick={() => { vibrate(); store.setCheckin(today, { energy: e === i + 1 ? undefined : i + 1 }); }}>{n}</button>)}</div></fieldset>}</Panel>;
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
  const past = shownEntries(state).filter((l) => l.line && l.day < today).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 3);
  return (
    <Panel title="Una línea al día" icon={PenLine} className="line" meta={text ? 'guardada' : undefined}>
      <textarea id="line-today" rows={2} maxLength={2000} value={text} onChange={(e) => store.setLine(today, e.target.value)} placeholder="¿Qué vale la pena recordar de hoy?" aria-label="¿Qué vale la pena recordar de hoy?" />
      {past.length > 0 && <ul className="past">{past.map((l) => <li key={l.id}><span className="mono">{formatDay(l.day, { weekday: 'short', day: 'numeric' })}</span> {l.text}</li>)}</ul>}
    </Panel>
  );
}

function Hero({ day, onPick }: { day: string; onPick: (d: string) => void }) {
  const { state, idx, today } = useUi(), log = useLogging(day);
  const live = state.habits.filter((h) => !h.archived), { due, done, pct } = dayProgress(live, idx, day, today), wait = due.find((h) => !isMet(h, idx, day)), run = activeDayStreak(live, idx, today);
  const month = live.map((h) => consistency(h, idx, monthStart(today), today, today)).reduce((a, r) => ({ done: a.done + r.done, due: a.due + r.due }), { done: 0, due: 0 });
  const ceiling = wait && (wait.kind === 'limit' || wait.kind === 'reduction');
  if (!live.length) return null;
  return (
    <section className="card hero">
      <div className="hero-stat"><h2>{day === today ? 'Hoy' : <span className="cap">{formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}</span>}</h2>
        <p className="hero-num"><b>{done}</b><span>de {due.length} {due.length === 1 ? 'hábito' : 'hábitos'}</span></p>
        {run.current > 1 && <p className="run"><em>{run.current} días</em>seguidos</p>}
        <dl><div><dt>Avance</dt><dd>{pct}%</dd></div>{month.due > 0 && <div><dt>Este mes</dt><dd>{Math.round((month.done / month.due) * 100)}%</dd></div>}<div><dt>Mejor racha</dt><dd>{run.best}</dd></div></dl></div>
      <DotChart habits={live} idx={idx} today={today} day={day} onPick={onPick} />
      <div className="insight"><span>{wait ? <HabitIcon name={wait.icon} /> : <Check size={18} aria-hidden />}</span><p>{wait ? <><b>Sigue: {wait.name}</b> <small>{isBinary(wait.kind) ? ruleText(scheduleOn(wait, day).rule) : amountText(wait, valueOn(wait, idx, day) ?? 0, targetOn(wait, day))}</small></> : <b>{due.length ? (day === today ? 'Completaste tu día' : 'Día completo') : 'Día de descanso'}</b>}</p>
        {wait && <button className="btn accent" onClick={() => log(wait)}>{isBinary(wait.kind) ? 'Completar' : ceiling ? 'Registrar' : stepText(wait)}</button>}</div>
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
  const [day, setDay] = useState(today), { due, done } = dayProgress(active, idx, day, today), [editing, setEditing] = useState(false);
  const fed = (id: string, W: (p: { h: Habit }) => ReactNode) => { const h = widgetHabit(id, state.habits); return h && <W h={h} />; };
  const part = (id: string): ReactNode => {
    switch (id) {
      case 'hero': return <Hero day={day} onPick={setDay} />;
      case 'quick': return <Panel title="Cuéntame tu día" icon={Sparkles} className="quick"><QuickForm /></Panel>;
      case 'goals': return <GoalsCard />;
      case 'routines': return <RoutinesCard />;
      case 'vision': return <VisionCard />;
      case 'countdown': return <Countdown />;
      case 'habits': return active.length ? <Panel title={day === today ? 'Hábitos de hoy' : <span className="cap">{formatDay(day)}</span>} icon={Repeat2} meta={`${done} de ${due.length}`} className="grow"><DayList due={due} day={day} /></Panel> : <Starter />;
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
  const strip = active.length > 0 && state.widgets && !shownWidgets(state.widgets).some((w) => w.id === 'hero') && <DayStrip day={day} onPick={setDay} />;
  const editor = <><button className="btn edit-view" onClick={() => setEditing(true)}><SlidersHorizontal size={16} strokeWidth={1.7} />Editar vista</button>{editing && <EditView onClose={() => setEditing(false)} />}</>;
  if (state.widgets) return <div className="free">{strip}{shownWidgets(state.widgets).map((w) => { const x = part(w.id); return x && <div key={w.id} data-size={w.size}>{x}</div>; })}{!shownWidgets(state.widgets).length && <p className="muted">Tu inicio está vacío. Agrega lo que quieras ver.</p>}{editor}</div>;
  return (
    <div className="home">{part('hero')}
      <div className="col">{part('habits')}</div>
      <div className="col">{part('water')}<CheckIn energy={false} />{part('goals')}</div>
      {editor}
    </div>
  );
}
