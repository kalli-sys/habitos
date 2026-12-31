'use client';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronLeft, ChevronRight, Copy, PenLine, Share2, Trophy, UserPlus } from 'lucide-react';
import { askText, formatDay, formatNumber, inviteText, NOTHING, noteDay, ownShared, readCode, sharesNothing, showCode, twin, withMine, type Choice, type Friend, type FriendNote, type FriendStatus, type Shared } from '@habitos/core';
import { useUi } from './context';
import { Sheet, streakText } from './HabitDialogs';
import { HabitIcon } from './icons';
import { Pages } from './Pages';
import { RaceForm, Races, RaceView } from './Races';

const OFF: FriendStatus = { on: false, busy: false, circle: null }, none = () => () => {};
/** null cuando no hay cuenta con la que tener amigos. */
export function useFriends() {
  const { host, state, today } = useUi(), link = host.friends ?? null, raw = useSyncExternalStore(link?.subscribe ?? none, () => link?.status ?? OFF, () => OFF);
  const status = useMemo<FriendStatus>(() => (raw.circle ? { ...raw, circle: { ...raw.circle, races: withMine(raw.circle.races, state, today) } } : raw), [raw, state, today]);
  return { link: status.on ? link : null, status, friends: status.circle?.friends.filter((f) => f.state === 'friend') ?? [], asks: status.circle?.friends.filter((f) => f.state === 'asks') ?? [] };
}
const long = (d: string) => formatDay(d, { day: 'numeric', month: 'long', year: 'numeric' });
/** Corre algo que habla con el servidor y muestra su error donde se pidió. */
export function useTask() { const [busy, setBusy] = useState(false), [error, setError] = useState(''); return { busy, error, setError, run: async (f: () => Promise<unknown>): Promise<boolean> => { setBusy(true); setError(''); try { await f(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); } } }; }
export const Face = ({ name }: { name: string }) => <span className="fr-face" aria-hidden>{[...name][0]?.toLocaleUpperCase('es')}</span>;

/** Amigos y competencias en una sola hoja. Con `race` o `goal` se abre ahí mismo y «Volver» la cierra. */
export function FriendsSheet({ race: first, goal, onClose, onWrite }: { race?: string; /** Para competir con una meta; vacío, para elegirla. */ goal?: string; onClose: () => void; onWrite?: (id: string) => void }) {
  const { host } = useUi(), { link, status, friends } = useFriends(), [at, setAt] = useState<{ friend?: string; race?: string; dare?: string }>({ race: first, dare: goal === undefined ? undefined : '' }), direct = first !== undefined || goal !== undefined, f = friends.find((x) => x.id === at.friend), r = status.circle?.races.find((x) => x.id === at.race), top = useRef<HTMLDivElement>(null);
  useEffect(() => { void link?.refresh(); }, [link]);
  const go = (to: typeof at) => { setAt(to); requestAnimationFrame(() => { top.current?.closest('dialog')?.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }); };
  return <Sheet title={r ? r.name : at.dare !== undefined ? 'Nueva competencia' : f ? f.name : 'Amigos'} onClose={onClose}><div className="fr" ref={top} tabIndex={-1}>
    {!link ? <p className="muted">{host.friends ? 'Para tener tu ID y agregar amigos, entra a tu cuenta desde Ajustes.' : 'Tu ID y tus amigos aparecerán aquí cuando esta app esté conectada a la nube. Mientras tanto, todo lo tuyo se queda en este dispositivo.'}</p>
      : r ? <RaceView key={r.id} r={r} back={() => (direct ? onClose() : go({}))} /> : at.dare !== undefined ? <RaceForm to={at.dare} goal={goal} onFriends={() => { onClose(); host.go('ajustes'); }} back={() => (direct ? onClose() : go(at.dare ? { friend: at.dare } : {}))} onDone={(id) => go({ race: id })} />
        : f ? <FriendView key={f.id} f={f} back={() => go({})} onDare={() => go({ dare: f.id })} onWrite={onWrite && (() => onWrite(f.id))} /> : <Circle onPick={(id) => go({ friend: id })} onRace={(id) => go({ race: id })} onNew={() => go({ dare: '' })} />}
    {status.error && <p className="error" role="alert">{status.error}</p>}
  </div></Sheet>;
}

/** Cuántas solicitudes de amistad esperan respuesta. */
export function AsksDot() { const n = useFriends().asks.length; return n ? <em className="news"><span className="sr">{n === 1 ? ', 1 solicitud de amistad' : `, ${n} solicitudes de amistad`}</span></em> : null; }

function Circle({ onPick, onRace, onNew }: { onPick: (id: string) => void; onRace: (id: string) => void; onNew: () => void }) {
  const { host } = useUi(), { link, status, friends, asks } = useFriends(), [text, setText] = useState(''), [note, setNote] = useState(''), [sure, setSure] = useState(false), t = useTask(), me = status.circle?.me, sent = status.circle?.friends.filter((f) => f.state === 'sent') ?? [];
  if (!me) return status.error ? null : <p className="muted" role="status">Preparando tu ID…</p>;
  async function add(e: React.FormEvent) { e.preventDefault(); setNote(''); const code = readCode(text); if (!code) { t.setError('Escribe el ID completo: son ocho letras y números.'); return; } await t.run(async () => { const r = await link!.ask(code); if (r === 'sent' || r === 'friend' || r === 'already') { setNote(askText[r]); setText(''); } else throw new Error(askText[r]); }); }
  async function copy() { try { await navigator.clipboard.writeText(showCode(me!.code)); setNote('ID copiado.'); } catch { setNote('No se pudo copiar. Mantén presionado el ID para seleccionarlo.'); } }
  return <>
    {host.friendsNote && <p className="fr-demo">{host.friendsNote}</p>}
    <section className="fr-id"><small>Tu ID</small><strong>{showCode(me.code)}</strong><div className="row"><button className="btn accent" onClick={() => void copy()}><Copy size={17} strokeWidth={1.7} />Copiar</button>{typeof navigator.share === 'function' && host.files && <button className="btn" onClick={() => void navigator.share({ text: inviteText(me.code) }).catch(() => {})}><Share2 size={17} strokeWidth={1.7} />Compartir</button>}</div></section>
    <form className="fr-add" onSubmit={add}><label className="field"><span>ID de tu amigo</span><input value={text} maxLength={80} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX" onChange={(e) => { setText(e.target.value); t.setError(''); }} /></label><button className="btn" disabled={t.busy || !text.trim()}><UserPlus size={18} strokeWidth={1.7} />Agregar</button></form>
    {t.error && <p className="error" role="alert">{t.error}</p>}<p className="fr-note" role="status">{note}</p>
    {asks.length > 0 && <section><h3 className="inset-title">Quieren ser tus amigos</h3><Pages items={asks} label="solicitudes">{(shown) => <div className="inset">{shown.map((f) => <div key={f.id} className="fr-ask"><Face name={f.name} /><b>{f.name}</b><span><button className="btn small accent" disabled={t.busy} aria-label={`Aceptar a ${f.name}`} onClick={() => void t.run(() => link!.answer(f.id, true))}>Aceptar</button><button className="btn small" disabled={t.busy} aria-label={`Rechazar a ${f.name}`} onClick={() => void t.run(() => link!.answer(f.id, false))}>Rechazar</button></span></div>)}</div>}</Pages></section>}
    <section><h3 className="inset-title">Tus amigos</h3>{friends.length ? <Pages items={friends} label="amigos">{(shown) => <div className="inset">{shown.map((f) => <button key={f.id} onClick={() => onPick(f.id)}><Face name={f.name} /><b>{f.name}<small>{f.shares ? 'Comparte contigo' : 'Todavía no comparte nada'}</small></b><ChevronRight size={18} strokeWidth={1.7} aria-hidden /></button>)}</div>}</Pages> : <p className="muted fr-empty">Comparte tu ID con alguien, o escribe el suyo arriba.</p>}</section>
    <Races onPick={onRace} onNew={onNew} />
    {sent.length > 0 && <section><h3 className="inset-title">Solicitudes que enviaste</h3><Pages items={sent} label="solicitudes enviadas">{(shown) => <div className="inset">{shown.map((f) => <div key={f.id}><Face name={f.name} /><b>{f.name}</b><button className="btn small" disabled={t.busy} aria-label={`Cancelar la solicitud a ${f.name}`} onClick={() => void t.run(() => link!.leave(f.id))}>Cancelar</button></div>)}</div>}</Pages></section>}
    <section>{sure ? <div className="fr-sure"><p>Tu ID actual dejará de servir para agregarte. Tus amigos se quedan.</p><div className="row"><button className="btn" disabled={t.busy} onClick={() => void t.run(() => link!.newCode()).then((ok) => { if (ok) { setSure(false); setNote('Tienes un ID nuevo.'); } })}>Cambiar ID</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div></div> : <button className="linkish" onClick={() => setSure(true)}>Cambiar mi ID</button>}</section>
  </>;
}

function Pair({ label, me, them, name, unit, max }: { label: string; me: number | null; them: number | null; name: string; unit: string; max: number }) {
  const row = (who: string, v: number | null, mine = false) => <div data-mine={mine || undefined}><span>{who}</span><i className="thin"><b style={{ width: `${v === null || !max ? 0 : Math.min(100, (v / max) * 100)}%` }} /></i><em>{v === null ? '–' : `${formatNumber(v)}${unit}`}</em></div>;
  return <div className="fr-pair"><b>{label}</b>{row(name, them)}{row('Tú', me, true)}</div>;
}
const Days = ({ week }: { week: number[] }) => <span className="week-line" aria-hidden>{week.map((p, i) => <i key={i} data-s={p < 0 ? 'rest' : p >= 1 ? 'completed' : 'partial'} data-today={i === 6 || undefined}><b style={{ '--p': Math.max(0, p) } as React.CSSProperties} /></i>)}</span>;
export const firstName = (n: string) => n.split(/\s+/)[0]!;

/** Lo suyo junto a lo propio. Sin ganadores ni regaños: solo los números. */
function Compare({ s, name }: { s: Shared; name: string }) {
  const { state, today } = useUi(), me = ownShared(state, today), who = firstName(name);
  return <div className="fr-compare">
    {s.day !== today && <p className="muted">Lo de {who} es del {long(s.day)}.</p>}
    {s.summary && <><Pair label="Constancia, últimos 30 días" name={who} me={me.summary!.pct} them={s.summary.pct} unit="%" max={100} /><Pair label="Racha de días" name={who} me={me.summary!.streak} them={s.summary.streak} unit="" max={Math.max(me.summary!.streak, s.summary.streak)} /></>}
    {s.sleep !== undefined && <Pair label="Sueño, promedio de la semana" name={who} me={me.sleep ?? null} them={s.sleep} unit=" h" max={10} />}
    {s.habits.length > 0 && <section><h3 className="inset-title">Hábitos</h3><Pages items={s.habits} label="hábitos">{(shown) => <ul>{shown.map((h, i) => { const mine = twin(me.habits, h); return <li key={i}><span className="fr-icon"><HabitIcon name={h.icon} /></span><div><b>{h.name}</b><small>{[h.pct !== null && `${h.pct}%`, h.streak > 1 && streakText(h.streak, h.unit)].filter(Boolean).join(' · ') || 'Sin registros'}</small><Days week={h.week} />{mine && <><small className="fr-you">Tú: {[mine.pct !== null && `${mine.pct}%`, mine.streak > 1 && streakText(mine.streak, mine.unit)].filter(Boolean).join(' · ') || 'sin registros'}</small><Days week={mine.week} /></>}</div></li>; })}</ul>}</Pages></section>}
    {s.goals.length > 0 && <section><h3 className="inset-title">Metas</h3><Pages items={s.goals} label="metas">{(shown) => <div className="fr-goals">{shown.map((g, i) => { const mine = twin(me.goals, g); return mine ? <Pair key={i} label={g.name} name={who} me={mine.pct} them={g.pct} unit="%" max={100} /> : <div key={i} className="fr-pair"><b>{g.name}</b><div><span>{who}</span><i className="thin"><b style={{ width: `${g.pct}%` }} /></i><em>{g.pct}%</em></div></div>; })}</div>}</Pages></section>}
  </div>;
}

function Sharing({ f }: { f: Friend }) {
  const { state } = useUi(), { link } = useFriends(), t = useTask(), [c, setC] = useState<Choice>(f.mine), latest = useRef(c), habits = state.habits.filter((h) => !h.archived);
  const set = (next: Choice) => { latest.current = next; setC(next); void t.run(() => link!.share(f.id, next)).then((ok) => { if (!ok) { const now = link?.status.circle?.friends.find((x) => x.id === f.id)?.mine ?? NOTHING; latest.current = now; setC(now); } }); };
  const flip = (k: 'habits' | 'goals', id: string) => { const l = latest.current; set({ ...l, [k]: l[k].includes(id) ? l[k].filter((x) => x !== id) : [...l[k], id] }); };
  const Row = (key: string, label: string, on: boolean, run: () => void) => <div key={key}><b id={`sh-${key}`}>{label}</b><button className="switch" role="switch" aria-checked={on} aria-labelledby={`sh-${key}`} onClick={run}><i /></button></div>;
  return <section className="fr-share"><h3 className="inset-title">Lo que {firstName(f.name)} puede ver de ti</h3>
    <div className="inset">{Row('s', 'Constancia y racha', c.summary, () => set({ ...latest.current, summary: !latest.current.summary }))}{Row('z', 'Promedio de sueño', c.sleep, () => set({ ...latest.current, sleep: !latest.current.sleep }))}</div>
    {habits.length > 0 && <Pages items={habits} label="hábitos para compartir">{(shown) => <div className="inset">{shown.map((h) => Row(h.id, h.name, c.habits.includes(h.id), () => flip('habits', h.id)))}</div>}</Pages>}
    {state.goals.length > 0 && <Pages items={state.goals} label="metas para compartir">{(shown) => <div className="inset">{shown.map((g) => Row(g.id, `Meta: ${g.name}`, c.goals.includes(g.id), () => flip('goals', g.id)))}</div>}</Pages>}
    {t.error && <p className="error" role="alert">{t.error}</p>}
    <p className="inset-note">{sharesNothing(c) ? 'Ahora no ve nada.' : 'Ve solo lo encendido, con su avance.'} Tu diario, tu ánimo y tus cartas nunca se comparten.</p></section>;
}

function FriendView({ f, back, onDare, onWrite }: { f: Friend; back: () => void; onDare: () => void; onWrite?: () => void }) {
  const { link, status } = useFriends(), [sure, setSure] = useState(false), t = useTask(), sent = status.circle?.notes.filter((n) => n.mine && n.with === f.id) ?? [], who = firstName(f.name);
  return <>
    <div className="between fr-bar"><button className="btn" onClick={back}><ChevronLeft size={18} strokeWidth={1.7} />Amigos</button><span className="lt-do"><button className="btn" onClick={onDare}><Trophy size={17} strokeWidth={1.7} />Competir</button>{onWrite && <button className="btn accent" onClick={onWrite}><PenLine size={17} strokeWidth={1.7} />Escribirle</button>}</span></div>
    {f.shares && (f.shares.summary || f.shares.sleep !== undefined || f.shares.habits.length > 0 || f.shares.goals.length > 0) ? <Compare s={f.shares} name={f.name} /> : <p className="muted">{who} todavía no comparte nada contigo.</p>}
    <Sharing f={f} />
    {sent.length > 0 && <section><h3 className="inset-title">Notas que le enviaste</h3><Pages items={sent} label="notas enviadas">{(shown) => <div className="inset">{shown.map((n) => <SentNote key={n.id} n={n} />)}</div>}</Pages></section>}
    <section>{sure ? <div className="fr-sure"><p>Dejarán de verse lo que comparten, y se retiran las notas sin abrir de los dos y cada quien sale de las competencias que creó el otro. ¿Quitar a {f.name}?</p><div className="row"><button className="btn danger" disabled={t.busy} onClick={() => void t.run(() => link!.leave(f.id)).then((ok) => { if (ok) back(); })}>Sí, quitar</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div>{t.error && <p className="error" role="alert">{t.error}</p>}</div> : <button className="linkish bad" onClick={() => setSure(true)}>Quitar de mis amigos</button>}</section>
  </>;
}
function SentNote({ n }: { n: FriendNote }) {
  const { link } = useFriends(), [open, setOpen] = useState(false), [text, setText] = useState(''), t = useTask();
  return <div className="fr-sent"><button aria-expanded={open} onClick={() => { setOpen(!open); if (!open && !text) void t.run(async () => setText(await link!.read(n.id))); }}><b>{n.title || 'Nota sin título'}<small>{n.ready ? `Enviada el ${long(noteDay({ opens: n.sent }))}` : `La podrá abrir el ${long(noteDay(n))}`}</small></b></button>
    {open && <div>{text && <p className="fr-text">{text}</p>}{t.error && <p className="error" role="alert">{t.error}</p>}<button className="linkish bad" disabled={t.busy} onClick={() => void t.run(() => link!.drop(n.id))}>{n.ready ? 'Quitar de mi lista' : 'Retirar antes de que la abra'}</button></div>}</div>;
}
