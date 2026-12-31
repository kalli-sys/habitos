'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Plus, Target, Trophy, UserPlus } from 'lucide-react';
import { addDays, ANY, diffDays, formatDay, goalPick, GOAL_SPANS, openGoals, pickedGoal, RACE_SPANS, raceInvites, raceOfGoal, raceOver, racesOf, raceText, raceTime, standings, type Goal, type Race, type RaceKind } from '@habitos/core';
import { useUi } from './context';
import { Face, firstName, FriendsSheet, useFriends, useTask } from './Friends';
import { Pages } from './Pages';

const short = (d: string) => formatDay(d, { day: 'numeric', month: 'long' });

const RaceIcon = ({ kind, size = 18 }: { kind: RaceKind; size?: number }) => { const I = kind === 'meta' ? Target : Flame; return <I size={size} strokeWidth={1.6} aria-hidden />; };
/** Con qué compito: un hábito o una meta. Los demás ven el resultado, no cuál elegí. */
function Pick({ kind, value, onChange }: { kind: RaceKind; value: string; onChange: (v: string) => void }) {
  const { state, today, editGoal } = useUi(), goals = kind === 'meta' ? openGoals(state, today) : [];
  if (kind === 'meta') return goals.length ? <label className="field"><span>Tu meta</span><select value={value} onChange={(e) => onChange(e.target.value)}><option value="">Elige una meta</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label> : <div className="rc-none"><p className="muted">No tienes metas por cumplir. Crea una para competir con ella.</p><button type="button" className="btn" onClick={() => editGoal(null)}><Plus size={17} strokeWidth={1.7} />Crear una meta</button></div>;
  return <label className="field"><span>Qué cuenta para tu racha</span><select value={value} onChange={(e) => onChange(e.target.value)}><option value={ANY}>Cualquier hábito del día</option>{state.habits.filter((h) => !h.archived).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>;
}
/** Los lugares, con la mejor racha de cada quien dentro del reto. */
function Places({ r, few }: { r: Race; few?: boolean }) {
  const { today } = useUi(), all = standings(r), max = Math.max(1, ...all.map((p) => p.score?.best ?? 0)), over = raceOver(r, today), mine = all.findIndex((p) => p.me), shown = few ? all.filter((_, i) => i < 3 || i === mine) : all;
  const row = (p: (typeof all)[number]) => { const n = p.score?.best ?? 0, old = p.score && !p.me && !over && p.score.day < addDays(today, -1); return <li key={p.id} data-me={p.me || undefined} data-first={(p.place === 1 && n > 0) || undefined}><span className="rc-place">{p.place}</span><div><span className="rc-name"><b>{p.me ? 'Tú' : p.name}</b><em>{n}<small>{r.kind === 'meta' ? '%' : n === 1 ? ' día' : ' días'}</small></em></span><i className="thin"><b style={{ width: `${r.kind === 'meta' ? n : (n / max) * 100}%` }} /></i>{!few && !over && p.score && n > 0 && (old || r.kind === 'racha') && <small>{old ? `Hasta el ${short(p.score.day)}` : p.score.run === n && n > 0 ? `Es ${p.me ? 'tu' : 'su'} racha de ahora` : `Ahora ${p.score.run === 1 ? '1 día' : `${p.score.run} días`}`}</small>}</div></li>; };
  return few ? <ol className="rc-list">{shown.map(row)}</ol> : <Pages items={all} label="participantes">{(part) => <ol className="rc-list">{part.map(row)}</ol>}</Pages>;
}

export function Races({ onPick, onNew }: { onPick: (id: string) => void; onNew: () => void }) {
  const { today } = useUi(), { status, friends } = useFriends(), list = racesOf(status.circle?.races ?? [], today);
  if (!list.length && !friends.length) return null;
  return <section><h3 className="inset-title">Competencias</h3><Pages items={list} label="competencias">{(shown) => <div className="inset">{shown.map((r) => <button key={r.id} onClick={() => onPick(r.id)}><span className="fr-face"><RaceIcon kind={r.kind} /></span><b>{r.name}<small>{r.joined ? `${raceText(r, today)}. ${raceTime(r, today)}.` : `${r.by} te invita`}</small></b>{!r.joined && <em className="rc-new">Nuevo</em>}<ChevronRight size={18} strokeWidth={1.7} aria-hidden /></button>)}{friends.length > 0 && <button onClick={onNew}><span className="fr-face"><Plus size={18} strokeWidth={1.7} aria-hidden /></span><b>Crear una competencia</b></button>}</div>}</Pages></section>;
}

/** `goal` abre la competencia de metas con esa ya elegida; vacío, para elegirla aquí. */
export function RaceForm({ to, goal, back, onDone, onFriends }: { to?: string; goal?: string; back: () => void; onDone: (id: string) => void; onFriends: () => void }) {
  const { state, today } = useUi(), { link, friends } = useFriends(), t = useTask(), [id] = useState(() => crypto.randomUUID()), [name, setName] = useState(''), [kind, setKind] = useState<RaceKind>(goal === undefined ? 'racha' : 'meta'), [span, setSpan] = useState(30), [habit, setHabit] = useState(ANY), [mine, setMine] = useState(goal ?? ''), [who, setWho] = useState<string[]>(to ? [to] : friends.length === 1 ? [friends[0]!.id] : []);
  const meta = kind === 'meta', g = meta ? openGoals(state, today).find((x) => x.id === mine) : undefined, left = g?.due ? diffDays(g.due, today) + 1 : 0, spans = [...(meta ? GOAL_SPANS : RACE_SPANS), ...(g?.due && left > 1 && left <= 366 ? [{ label: `Hasta el ${short(g.due)}`, days: left }] : [])], long = spans.some((s) => s.days === span) ? span : 30, ends = addDays(today, long - 1), full = who.length >= 20, title = name.trim() || (g ? g.name.slice(0, 60).trim() : meta ? 'Competencia de metas' : 'Reto de racha');
  if (!friends.length) return <><div className="between fr-bar"><button className="btn" onClick={back}><ChevronLeft size={18} strokeWidth={1.7} />Volver</button></div><div className="rc-none"><p>Para competir necesitas al menos un amigo. Se agregan en Ajustes, con su ID.</p><button className="btn accent" onClick={onFriends}><UserPlus size={18} strokeWidth={1.7} />Ir a Ajustes</button></div></>;
  return <><div className="between fr-bar"><button className="btn" onClick={back}><ChevronLeft size={18} strokeWidth={1.7} />Volver</button></div>
    <div className="form rc-form"><div className="seg" role="group" aria-label="En qué compiten"><button type="button" aria-pressed={meta} onClick={() => setKind('meta')}>Con una meta</button><button type="button" aria-pressed={!meta} onClick={() => setKind('racha')}>Con una racha</button></div>
      {meta ? <Pick kind="meta" value={g ? mine : ''} onChange={setMine} /> : <Pick kind="racha" value={habit} onChange={setHabit} />}
      <fieldset><legend>Con quién</legend><Pages items={friends} label="amigos">{(shown) => <div className="chips">{shown.map((f) => { const on = who.includes(f.id); return <button type="button" key={f.id} className="chip" aria-pressed={on} disabled={full && !on} onClick={() => setWho(on ? who.filter((x) => x !== f.id) : [...who, f.id])}>{f.name}</button>; })}</div>}</Pages></fieldset>
      <fieldset><legend>Cuánto dura</legend><div className="chips">{spans.map((s) => <button type="button" key={s.label} className="chip" aria-pressed={long === s.days} onClick={() => setSpan(s.days)}>{s.label}</button>)}</div></fieldset>
      <label className="field"><span>Nombre que verán tus amigos</span><input value={name} maxLength={60} placeholder={title} onChange={(e) => setName(e.target.value)} /></label>
      {t.error && <p className="error" role="alert">{t.error}</p>}
      <button className="btn accent" disabled={t.busy || !who.length || (meta && !g)} onClick={() => void t.run(() => link!.race({ id, kind, name: title, starts: today, ends, pick: g ? goalPick(state, g.id, today) : habit, people: who })).then((ok) => { if (ok) onDone(id); })}><Trophy size={18} strokeWidth={1.7} />{t.busy ? 'Creando…' : 'Competir'}</button>
      <p className="muted">Empieza hoy y termina el {short(ends)}. {meta ? 'Cada quien compite con una meta suya. Gana quien avance más de lo que le falta: 100% es cumplirla.' : 'Gana quien junte más días seguidos. Los descansos programados y las pausas no rompen la racha.'} Quienes acepten verán tu nombre y tu {meta ? 'porcentaje' : 'racha'}.</p></div></>;
}

export function RaceView({ r, back }: { r: Race; back: () => void }) {
  const { state, today } = useUi(), { link } = useFriends(), t = useTask(), meta = r.kind === 'meta', [pick, setPick] = useState(meta ? '' : ANY), [sure, setSure] = useState(false), over = raceOver(r, today), wait = r.people.filter((p) => !p.joined), mine = r.pick === ANY ? 'cualquier hábito del día' : (meta ? state.goals : state.habits).find((h) => h.id === (pickedGoal(r.pick) ?? r.pick))?.name, ready = !meta || openGoals(state, today).some((g) => g.id === pick);
  const leave = () => void t.run(() => link!.leaveRace(r.id)).then((ok) => { if (ok) back(); });
  return <><div className="between fr-bar"><button className="btn" onClick={back}><ChevronLeft size={18} strokeWidth={1.7} />Volver</button><span className="muted">{raceTime(r, today)}</span></div>
    {r.joined ? <><p className="rc-lead">{raceText(r, today)}</p><Places r={r} />
      <p className="muted">Del {short(r.starts)} al {short(r.ends)}. {mine ? `${meta ? 'Compites con' : 'Para ti cuenta'}: ${mine}.` : meta ? 'La meta que elegiste ya no existe, así que tu avance se queda como estaba.' : 'El hábito que elegiste ya no existe, así que tu racha se queda como estaba.'} {meta ? 'Se cuenta lo avanzado de lo que le faltaba a cada quien al entrar: 100% es meta cumplida.' : 'Los descansos y las pausas no rompen la racha.'}{!over && wait.length > 0 && ` Sin responder: ${wait.map((p) => p.name).join(', ')}.`}</p>
      {sure ? <div className="fr-sure"><p>{meta ? 'Tu avance' : 'Tu racha'} dejará de verse en esta competencia. ¿Salir?</p><div className="row"><button className="btn danger" disabled={t.busy} onClick={leave}>Sí, salir</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div></div> : <button className="linkish bad rc-out" onClick={() => (over ? leave() : setSure(true))}>{over ? 'Quitar de mi lista' : 'Salir de la competencia'}</button>}</>
      : <div className="form rc-form"><p><b>{r.by}</b> te invita a ver quién {meta ? 'avanza más en su meta' : 'junta más días seguidos'}, del {short(r.starts)} al {short(r.ends)}.</p><p className="rc-who">{r.people.filter((p) => !p.me).map((p) => <span key={p.id}><Face name={p.name} />{firstName(p.name)}</span>)}</p><Pick kind={r.kind} value={pick} onChange={setPick} /><div className="row"><button className="btn accent" disabled={t.busy || !ready} onClick={() => void t.run(() => link!.joinRace(r.id, meta ? goalPick(state, pick, today) : pick))}>Aceptar</button><button className="btn" disabled={t.busy} onClick={leave}>Rechazar</button></div><p className="muted">Si aceptas, quienes participan verán tu nombre y tu {meta ? 'porcentaje, no qué meta elegiste. Cuenta lo que avances desde hoy.' : 'racha, no qué hábito elegiste.'}</p></div>}
    {t.error && <p className="error" role="alert">{t.error}</p>}</>;
}

/** En Estadísticas: las competencias de racha en marcha. No aparece si no hay ninguna. */
export function RaceCards() {
  const { today } = useUi(), { status } = useFriends(), list = racesOf(status.circle?.races ?? [], today).filter((r) => r.kind === 'racha' && !raceOver(r, today)), [open, setOpen] = useState('');
  if (!list.length) return null;
  return <><section className="card rc-card"><h2>Competencias de racha</h2><Pages items={list} label="competencias">{(shown) => <ul>{shown.map((r) => <li key={r.id}><button onClick={() => setOpen(r.id)}><span className="between"><b>{r.name}</b><small>{r.joined ? raceTime(r, today) : 'Invitación'}</small></span>{r.joined ? <Places r={r} few /> : <span className="muted">{r.by} te invita. Toca para responder.</span>}</button></li>)}</ul>}</Pages></section>{open && <FriendsSheet race={open} onClose={() => setOpen('')} />}</>;
}

/** Arriba de Metas: solo las invitaciones sin responder. */
export function GoalInvites() {
  const { today } = useUi(), { status } = useFriends(), list = raceInvites(status.circle?.races ?? [], today).filter((r) => r.kind === 'meta'), [open, setOpen] = useState('');
  return <>{list.length > 0 && <Pages items={list} label="invitaciones">{(shown) => <div className="inset rc-ask">{shown.map((r) => <button key={r.id} onClick={() => setOpen(r.id)}><Trophy size={19} strokeWidth={1.6} aria-hidden /><b>{r.name}<small>{r.by} te invita a competir con una meta</small></b><ChevronRight size={18} strokeWidth={1.7} aria-hidden /></button>)}</div>}</Pages>}{open && <FriendsSheet race={open} onClose={() => setOpen('')} />}</>;
}
/** En la tarjeta de una meta: con quién compite y cómo va. */
export function GoalRaceLine({ goal }: { goal: string }) {
  const { today } = useUi(), { status } = useFriends(), r = raceOfGoal(status.circle?.races ?? [], goal, today);
  return r ? <span className="rc-line"><Trophy size={15} strokeWidth={1.7} aria-hidden />En competencia. {raceText(r, today)}</span> : null;
}
/** Dentro de una meta: cómo va la competencia, o el botón para empezar una. */
export function GoalRace({ goal, done }: { goal: Goal; done: boolean }) {
  const { today } = useUi(), { link, status } = useFriends(), r = raceOfGoal(status.circle?.races ?? [], goal.id, today), [open, setOpen] = useState(false);
  if (!link || (!r && done)) return null;
  return <>{r ? <section className="rc-goal"><header className="between"><h3>{r.name === goal.name ? 'Competencia' : r.name}</h3><span className="muted">{raceTime(r, today)}</span></header><Places r={r} few /><button className="linkish" onClick={() => setOpen(true)}>Ver competencia</button></section> : <button className="btn wide" onClick={() => setOpen(true)}><Trophy size={17} strokeWidth={1.7} />Competir con esta meta</button>}
    {open && <FriendsSheet {...(r ? { race: r.id } : { goal: goal.id })} onClose={() => setOpen(false)} />}</>;
}
