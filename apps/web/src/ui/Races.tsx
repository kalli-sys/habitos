'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Plus } from 'lucide-react';
import { addDays, ANY, formatDay, RACE_SPANS, raceOver, racesOf, raceText, raceTime, standings, type Race } from '@habitos/core';
import { useUi } from './context';
import { Face, firstName, FriendsSheet, useFriends, useTask } from './Friends';
import { Pages } from './Pages';

const short = (d: string) => formatDay(d, { day: 'numeric', month: 'long' });

/** Qué hábito cuenta para mí. Los demás ven el resultado, no cuál elegí. */
function Pick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { state } = useUi();
  return <label className="field"><span>Qué cuenta para tu racha</span><select value={value} onChange={(e) => onChange(e.target.value)}><option value={ANY}>Cualquier hábito del día</option>{state.habits.filter((h) => !h.archived).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>;
}
/** Los lugares, con la mejor racha de cada quien dentro del reto. */
function Places({ r, few }: { r: Race; few?: boolean }) {
  const { today } = useUi(), all = standings(r), max = Math.max(1, ...all.map((p) => p.score?.best ?? 0)), over = raceOver(r, today), mine = all.findIndex((p) => p.me), shown = few ? all.filter((_, i) => i < 3 || i === mine) : all;
  const row = (p: (typeof all)[number]) => { const n = p.score?.best ?? 0, old = p.score && !p.me && !over && p.score.day < addDays(today, -1); return <li key={p.id} data-me={p.me || undefined} data-first={(p.place === 1 && n > 0) || undefined}><span className="rc-place">{p.place}</span><div><span className="rc-name"><b>{p.me ? 'Tú' : p.name}</b><em>{n}<small> {n === 1 ? 'día' : 'días'}</small></em></span><i className="thin"><b style={{ width: `${(n / max) * 100}%` }} /></i>{!few && !over && p.score && n > 0 && <small>{old ? `Hasta el ${short(p.score.day)}` : p.score.run === n && n > 0 ? `Es ${p.me ? 'tu' : 'su'} racha de ahora` : `Ahora ${p.score.run === 1 ? '1 día' : `${p.score.run} días`}`}</small>}</div></li>; };
  return few ? <ol className="rc-list">{shown.map(row)}</ol> : <Pages items={all} label="participantes">{(part) => <ol className="rc-list">{part.map(row)}</ol>}</Pages>;
}

export function Races({ onPick, onNew }: { onPick: (id: string) => void; onNew: () => void }) {
  const { today } = useUi(), { status, friends } = useFriends(), list = racesOf(status.circle?.races ?? [], today);
  if (!list.length && !friends.length) return null;
  return <section><h3 className="inset-title">Retos de racha</h3><Pages items={list} label="retos">{(shown) => <div className="inset">{shown.map((r) => <button key={r.id} onClick={() => onPick(r.id)}><span className="fr-face"><Flame size={18} strokeWidth={1.6} aria-hidden /></span><b>{r.name}<small>{r.joined ? `${raceText(r, today)}. ${raceTime(r, today)}.` : `${r.by} te invita`}</small></b>{!r.joined && <em className="rc-new">Nuevo</em>}<ChevronRight size={18} strokeWidth={1.7} aria-hidden /></button>)}{friends.length > 0 && <button onClick={onNew}><span className="fr-face"><Plus size={18} strokeWidth={1.7} aria-hidden /></span><b>Crear un reto</b></button>}</div>}</Pages></section>;
}

export function RaceForm({ to, back, onDone }: { to?: string; back: () => void; onDone: (id: string) => void }) {
  const { today } = useUi(), { link, friends } = useFriends(), t = useTask(), [id] = useState(() => crypto.randomUUID()), [name, setName] = useState(''), [span, setSpan] = useState(30), [pick, setPick] = useState(ANY), [who, setWho] = useState<string[]>(to ? [to] : friends.length === 1 ? [friends[0]!.id] : []);
  const ends = addDays(today, span - 1), full = who.length >= 20;
  return <><div className="between fr-bar"><button className="btn" onClick={back}><ChevronLeft size={18} strokeWidth={1.7} />Volver</button></div>
    <div className="form rc-form"><label className="field"><span>Nombre (opcional)</span><input value={name} maxLength={60} placeholder="Reto de racha" onChange={(e) => setName(e.target.value)} /></label>
      <fieldset><legend>Con quién</legend><Pages items={friends} label="amigos">{(shown) => <div className="chips">{shown.map((f) => { const on = who.includes(f.id); return <button type="button" key={f.id} className="chip" aria-pressed={on} disabled={full && !on} onClick={() => setWho(on ? who.filter((x) => x !== f.id) : [...who, f.id])}>{f.name}</button>; })}</div>}</Pages></fieldset>
      <fieldset><legend>Cuánto dura</legend><div className="chips">{RACE_SPANS.map((s) => <button type="button" key={s.days} className="chip" aria-pressed={span === s.days} onClick={() => setSpan(s.days)}>{s.label}</button>)}</div></fieldset>
      <Pick value={pick} onChange={setPick} />
      {t.error && <p className="error" role="alert">{t.error}</p>}
      <button className="btn accent" disabled={t.busy || !who.length} onClick={() => void t.run(() => link!.race({ id, name: name.trim() || 'Reto de racha', starts: today, ends, pick, people: who })).then((ok) => { if (ok) onDone(id); })}><Flame size={18} strokeWidth={1.7} />{t.busy ? 'Creando…' : 'Retar'}</button>
      <p className="muted">Empieza hoy y termina el {short(ends)}. Gana quien junte más días seguidos. Los descansos programados y las pausas no rompen la racha. Quienes acepten verán tu nombre y tu racha.</p></div></>;
}

export function RaceView({ r, back }: { r: Race; back: () => void }) {
  const { state, today } = useUi(), { link } = useFriends(), t = useTask(), [pick, setPick] = useState(ANY), [sure, setSure] = useState(false), over = raceOver(r, today), wait = r.people.filter((p) => !p.joined), mine = r.pick === ANY ? 'cualquier hábito del día' : state.habits.find((h) => h.id === r.pick)?.name;
  const leave = () => void t.run(() => link!.leaveRace(r.id)).then((ok) => { if (ok) back(); });
  return <><div className="between fr-bar"><button className="btn" onClick={back}><ChevronLeft size={18} strokeWidth={1.7} />Volver</button><span className="muted">{raceTime(r, today)}</span></div>
    {r.joined ? <><p className="rc-lead">{raceText(r, today)}</p><Places r={r} />
      <p className="muted">Del {short(r.starts)} al {short(r.ends)}. {mine ? `Para ti cuenta: ${mine}.` : 'El hábito que elegiste ya no existe, así que tu racha se queda como estaba.'} Los descansos y las pausas no rompen la racha.{!over && wait.length > 0 && ` Sin responder: ${wait.map((p) => p.name).join(', ')}.`}</p>
      {sure ? <div className="fr-sure"><p>Tu racha dejará de verse en este reto. ¿Salir?</p><div className="row"><button className="btn danger" disabled={t.busy} onClick={leave}>Sí, salir</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div></div> : <button className="linkish bad rc-out" onClick={() => (over ? leave() : setSure(true))}>{over ? 'Quitar de mi lista' : 'Salir del reto'}</button>}</>
      : <div className="form rc-form"><p><b>{r.by}</b> te invita a ver quién junta más días seguidos, del {short(r.starts)} al {short(r.ends)}.</p><p className="rc-who">{r.people.filter((p) => !p.me).map((p) => <span key={p.id}><Face name={p.name} />{firstName(p.name)}</span>)}</p><Pick value={pick} onChange={setPick} /><div className="row"><button className="btn accent" disabled={t.busy} onClick={() => void t.run(() => link!.joinRace(r.id, pick))}>Aceptar</button><button className="btn" disabled={t.busy} onClick={leave}>Rechazar</button></div><p className="muted">Si aceptas, quienes participan verán tu nombre y tu racha en este reto, no qué hábito elegiste.</p></div>}
    {t.error && <p className="error" role="alert">{t.error}</p>}</>;
}

/** En Estadísticas: los retos en marcha. No aparece si no hay ninguno. */
export function RaceCards() {
  const { today } = useUi(), { status } = useFriends(), list = racesOf(status.circle?.races ?? [], today).filter((r) => !raceOver(r, today)), [open, setOpen] = useState('');
  if (!list.length) return null;
  return <><section className="card rc-card"><h2>Retos de racha</h2><Pages items={list} label="retos">{(shown) => <ul>{shown.map((r) => <li key={r.id}><button onClick={() => setOpen(r.id)}><span className="between"><b>{r.name}</b><small>{r.joined ? raceTime(r, today) : 'Invitación'}</small></span>{r.joined ? <Places r={r} few /> : <span className="muted">{r.by} te invita. Toca para responder.</span>}</button></li>)}</ul>}</Pages></section>{open && <FriendsSheet race={open} onClose={() => setOpen('')} />}</>;
}
