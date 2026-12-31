'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BookHeart, Mail, MailOpen, PenLine, Send, X } from 'lucide-react';
import { addDays, formatDay, friendNoteEntry, letterDates, letterEntry, letterEntryId, letterState, lettersOf, noteDay, notesIn, opensAt, readyLetters, waitText, type Entry, type FriendNote, type Letter } from '@habitos/core';
import { useUi } from './context';
import { useFriends } from './Friends';
import { Sheet } from './HabitDialogs';
import { Pages } from './Pages';

const long = (d: string) => formatDay(d, { day: 'numeric', month: 'long', year: 'numeric' });
const DRAFT = 'habitos.carta';
interface Draft { title: string; text: string; opens: string }
/** El borrador se queda en este dispositivo hasta sellar la carta. */
const draft = {
  get(): Draft | null { try { return JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as Draft | null; } catch { return null; } },
  set(d: Draft | null) { try { if (d) localStorage.setItem(DRAFT, JSON.stringify(d)); else localStorage.removeItem(DRAFT); } catch { /* sin espacio: el texto sigue en pantalla */ } },
};

/** `to` vacío es para uno mismo; si no, el identificador de un amigo. */
export function LetterForm({ opens, to: first = '', onClose }: { opens?: string; to?: string; onClose: () => void }) {
  const { host, store, today, toast } = useUi(), { link, friends } = useFriends(), dates = letterDates(today), tomorrow = addDays(today, 1);
  const [d, setD] = useState<Draft>(() => { const old = draft.get(), day = opens ?? (old && old.opens > today ? old.opens : dates[2]!.day); return { title: old?.title ?? '', text: old?.text ?? '', opens: day }; });
  const [to, setTo] = useState(first), [now, setNow] = useState(first !== ''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [id] = useState(() => crypto.randomUUID()), friend = friends.find((f) => f.id === to), soon = Boolean(friend) && now;
  const set = (p: Partial<Draft>) => { const next = { ...d, ...p }; setD(next); setError(''); draft.set(next.title.trim() || next.text.trim() ? next : null); };
  const aim = (x: string) => { setTo(x); setError(''); if (x && !to) setNow(true); };
  async function seal() {
    try {
      if (friend) { setBusy(true); await link!.send({ id, to: friend.id, title: d.title, text: d.text, opens: soon ? undefined : opensAt(d.opens) }); draft.set(null); toast(soon ? `Nota enviada a ${friend.name}` : `Nota enviada. ${friend.name} la podrá abrir el ${long(d.opens)}`); onClose(); return; }
      const old = store.getState(); store.sealLetter({ id: crypto.randomUUID(), ...d }); draft.set(null); toast(`Carta sellada. Se abre el ${long(d.opens)}`, () => { draft.set(d); store.replace(old); }); onClose();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return (
    <Sheet title={friend ? `Nota para ${friend.name}` : 'Carta a tu yo del futuro'} onClose={onClose}><div className="form letter-form">
      {friends.length > 0 && <fieldset><legend>Para</legend><div className="chips"><button type="button" className="chip" aria-pressed={!friend} onClick={() => aim('')}>Mi yo del futuro</button>{friends.length <= 8 ? friends.map((f) => <button type="button" key={f.id} className="chip" aria-pressed={to === f.id} onClick={() => aim(f.id)}>{f.name}</button>) : <select aria-label="Un amigo" className="chip" value={to} onChange={(e) => aim(e.target.value)}><option value="">Un amigo…</option>{friends.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>}</div></fieldset>}
      {!friends.length && link && <p className="muted lt-hint">También puedes escribirle a un amigo. Se agregan en <button type="button" className="linkish" onClick={() => { onClose(); host.go('ajustes'); }}>Ajustes</button></p>}
      <input aria-label="Título (opcional)" className="letter-title" value={d.title} maxLength={120} placeholder="Título (opcional)" onChange={(e) => set({ title: e.target.value })} />
      <textarea aria-label={friend ? 'Tu nota' : 'Tu carta'} value={d.text} maxLength={50_000} rows={9} placeholder={friend ? `¿Qué le quieres decir a ${friend.name}?` : '¿Cómo estás hoy?\n¿Qué esperas que haya pasado cuando leas esto?'} onChange={(e) => set({ text: e.target.value })} />
      <fieldset><legend>{friend ? 'La puede abrir' : 'Se abre'}</legend><div className="chips">{friend && <button type="button" className="chip" aria-pressed={now} onClick={() => setNow(true)}>Al recibirla</button>}{dates.map((x) => <button type="button" key={x.day} className="chip" aria-pressed={!soon && d.opens === x.day} onClick={() => { setNow(false); set({ opens: x.day }); }}>{x.label}</button>)}</div></fieldset>
      <label className="field"><span>{!soon && d.opens > today ? `El ${long(d.opens)}` : 'Otra fecha'}</span><input type="date" min={tomorrow} max="2120-12-31" value={soon ? '' : d.opens} onChange={(e) => { if (e.target.value) { setNow(false); set({ opens: e.target.value }); } }} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn accent" disabled={busy || !d.text.trim() || (!soon && d.opens <= today)} onClick={() => void seal()}>{friend ? <Send size={18} strokeWidth={1.7} /> : <Mail size={18} strokeWidth={1.7} />}{friend ? (busy ? 'Enviando…' : 'Enviar nota') : 'Sellar carta'}</button>
      <p className="muted">{friend ? (soon ? 'Solo esa persona la podrá leer.' : 'Solo esa persona la podrá leer. Hasta ese día sabrá que tiene una nota tuya, pero no qué dice. Puedes retirarla antes de que la abra.') : 'Una vez sellada no podrás leerla ni cambiarla hasta ese día. Tampoco pasa a Obsidian.'}{friend && host.friendsNote ? ' En esta vista previa no se envía de verdad.' : ''}</p>
    </div></Sheet>
  );
}

/** Una carta o nota a pantalla completa: primero el sobre y luego el papel. */
function Paper({ label, head, lead, meta, title, text, onOpen, error, foot, onClose }: { label: string; head: string; lead: string; meta: string; title: string; text: string | null; onOpen: () => void; error?: string; foot: React.ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={box} className="story letter" aria-label={label} onClose={onClose}><div className="lt-box">
      <button className="icon-btn lt-x" aria-label="Cerrar" onClick={() => box.current?.close()}><X size={21} strokeWidth={1.7} /></button>
      {text !== null ? <article className="lt-paper"><p className="muted">{meta}</p>{title && <h2>{title}</h2>}<div className="lt-text">{text}</div><div className="row">{foot}</div></article>
        : <button className="lt-env" onClick={onOpen}><Envelope /><b>{head}</b><span>{lead}</span>{error && <span className="error" role="alert">{error}</span>}<em className="btn accent">Abrir</em></button>}
    </div></dialog>
  );
}
function Keep({ entry, done, onClose }: { entry: Entry; done: string; onClose: () => void }) {
  const { state, store, toast, openEntry } = useUi(), kept = state.entries.some((e) => e.id === entry.id);
  return kept ? <button className="btn" onClick={() => { onClose(); openEntry(entry.id); }}><BookHeart size={18} strokeWidth={1.6} />Ver en el diario</button> : <button className="btn accent" onClick={() => { store.saveEntry(entry); toast(done, () => store.removeEntry(entry.id)); }}><BookHeart size={18} strokeWidth={1.6} />Guardar en el diario</button>;
}
function Reading({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, store, today, toast } = useUi(), l = state.letters.find((x) => x.id === id), [open, setOpen] = useState(() => Boolean(l?.opened));
  if (!l) return null;
  return <Paper label={l.title || 'Carta de tu yo del pasado'} head="Tienes una carta" lead={`La escribiste el ${long(l.written)}${l.opens < today ? ` para el ${long(l.opens)}` : ' para hoy'}.`} meta={`Escrita el ${long(l.written)}`} title={l.title} text={open ? l.text : null} onOpen={() => { try { store.openLetter(l.id); setOpen(true); } catch (e) { toast((e as Error).message); } }} foot={<Keep entry={letterEntry(l)} done="Guardada en tu diario, en el día en que la escribiste" onClose={onClose} />} onClose={onClose} />;
}
/** La nota de un amigo. El texto se pide al abrirla. */
function FriendReading({ n, onClose }: { n: FriendNote; onClose: () => void }) {
  const { today } = useUi(), { link } = useFriends(), [text, setText] = useState<string | null>(null), [error, setError] = useState(''), sent = long(noteDay({ opens: n.sent }));
  const read = useCallback(async () => { setError(''); try { if (!link) throw new Error('Entra a tu cuenta para leerla.'); setText(await link.read(n.id)); } catch (e) { setError((e as Error).message); } }, [link, n.id]);
  const first = useRef(Boolean(n.opened)); useEffect(() => { if (first.current) { first.current = false; void read(); } }, [read]);
  return <Paper label={`Nota de ${n.name}`} head={`Nota de ${n.name}`} lead={`La escribió el ${sent}.`} meta={`De ${n.name}, ${sent}`} title={n.title} text={text} error={error} onOpen={() => void read()} foot={text !== null && <><Keep entry={friendNoteEntry(n, text, today)} done="Guardada en tu diario, en el día de hoy" onClose={onClose} /><button className="btn" onClick={() => { void link?.drop(n.id).then(onClose, (e: Error) => setError(e.message)); }}>Eliminar</button>{error && <p className="error" role="alert">{error}</p>}</>} onClose={onClose} />;
}
const Envelope = () => <svg className="env" viewBox="0 0 120 84" aria-hidden><rect x="1" y="1" width="118" height="82" rx="10" /><path d="M3 6l57 42L117 6" /><circle cx="60" cy="47" r="9" /></svg>;

function Sealed({ l, onClose }: { l: Letter; onClose: () => void }) {
  const { store, today, toast } = useUi(), [sure, setSure] = useState(false);
  return <Sheet title={l.title || 'Carta sellada'} onClose={onClose}><div className="form lt-sealed"><Envelope /><p><b>{waitText(l.opens, today)}</b><br />Se abre el {long(l.opens)}. La escribiste el {long(l.written)}.</p>
    {sure ? <><p>¿Eliminar esta carta sin leerla?</p><div className="row"><button className="btn danger" onClick={() => { const old = store.getState(); store.removeLetter(l.id); toast('Carta eliminada', () => store.replace(old)); onClose(); }}>Sí, eliminar</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div></> : <button className="btn danger" onClick={() => setSure(true)}>Eliminar</button>}</div></Sheet>;
}

/** Lo que falta por leer: cartas que ya llegaron a su fecha y notas de amigos. */
const useUnread = () => { const { state, today } = useUi(), { status } = useFriends(); return readyLetters(state.letters, today).length + (status.circle?.notes ?? []).filter((n) => !n.mine && n.ready && !n.opened).length; };
function LetterList({ onWrite, onPick, onNote }: { onWrite: () => void; onPick: (l: Letter) => void; onNote: (n: FriendNote) => void }) {
  const { state, today } = useUi(), { status } = useFriends(), list = lettersOf(state.letters, today), notes = notesIn(status.circle?.notes ?? []);
  return <div className="letters"><button className="btn accent" onClick={onWrite}><PenLine size={17} strokeWidth={1.7} />Escribir</button>
      {list.length ? <Pages items={list} label="cartas">{(shown) => <ul>{shown.map((l) => { const s = letterState(l, today), I = s === 'opened' ? MailOpen : Mail; return <li key={l.id}><button data-s={s} onClick={() => onPick(l)}><I size={24} strokeWidth={1.4} aria-hidden /><span><b>{l.title || (s === 'opened' ? 'Carta leída' : 'Carta sellada')}</b><small>{s === 'opened' ? `Escrita el ${long(l.written)}` : s === 'ready' ? 'Ya puedes abrirla' : `${waitText(l.opens, today)}, se abre el ${long(l.opens)}`}</small></span></button></li>; })}</ul>}</Pages>
        : <button className="card lt-first" onClick={onWrite}><Envelope /><span><b>Escribe hoy, léela después</b><small>Elige el día en que se abrirá. Mientras tanto queda sellada.</small></span></button>}
      {notes.length > 0 && <div className="lt-friends"><h3 className="inset-title">De tus amigos</h3><Pages items={notes} label="notas de amigos">{(shown) => <ul>{shown.map((n) => { const s = n.opened ? 'opened' : n.ready ? 'ready' : 'sealed', I = n.opened ? MailOpen : Mail, body = <><I size={24} strokeWidth={1.4} aria-hidden /><span><b>{n.title || `Nota de ${n.name}`}</b><small>{s === 'sealed' ? `${waitText(noteDay(n), today)}, se abre el ${long(noteDay(n))}` : `${n.title ? `De ${n.name}. ` : ''}${s === 'ready' ? 'Ya puedes abrirla' : `Escrita el ${long(noteDay({ opens: n.sent }))}`}`}</small></span></>; return <li key={n.id}>{s === 'sealed' ? <div data-s={s}>{body}</div> : <button data-s={s} onClick={() => onNote(n)}>{body}</button>}</li>; })}</ul>}</Pages></div>}</div>;
}
/** Arriba del diario, junto al título: no ocupa un renglón. Abre todas las cartas y deja escribir una. */
export function LettersButton() {
  const { today } = useUi(), n = useUnread(), [open, setOpen] = useState<'' | 'list' | 'write'>(''), [pick, setPick] = useState<Letter | null>(null), [note, setNote] = useState<FriendNote | null>(null);
  return <><button className="lt-top" onClick={() => setOpen('list')}><Mail size={18} strokeWidth={1.6} aria-hidden />Cartas{n > 0 && <i aria-label={`${n} sin abrir`}>{n}</i>}</button>
    {open === 'list' && <Sheet title="Cartas" onClose={() => setOpen((x) => (x === 'list' ? '' : x))}><LetterList onWrite={() => setOpen('write')} onPick={setPick} onNote={setNote} /></Sheet>}
    {open === 'write' && <LetterForm onClose={() => setOpen('')} />}
    {pick && (letterState(pick, today) === 'sealed' ? <Sealed l={pick} onClose={() => setPick(null)} /> : <Reading id={pick.id} onClose={() => setPick(null)} />)}{note && <FriendReading n={note} onClose={() => setNote(null)} />}</>;
}
/** En Inicio aparece solo el día en que una carta se puede abrir, o cuando llega la nota de un amigo. */
export function LetterNotice() {
  const { state, today } = useUi(), { status } = useFriends(), l = readyLetters(state.letters, today)[0], n = notesIn(status.circle?.notes ?? []).find((x) => x.ready && !x.opened), [id, setId] = useState(''), [note, setNote] = useState<FriendNote | null>(null);
  return <>{l && !id && <button className="card lt-notice" onClick={() => setId(l.id)}><Envelope /><span><b>Tienes una carta tuya</b><small>La escribiste el {long(l.written)}</small></span><em className="btn accent">Abrir</em></button>}
    {!l && n && !note && !id && <button className="card lt-notice" onClick={() => setNote(n)}><Envelope /><span><b>Tienes una nota de {n.name}</b><small>La escribió el {long(noteDay({ opens: n.sent }))}</small></span><em className="btn accent">Abrir</em></button>}
    {id && <Reading id={id} onClose={() => setId('')} />}{note && <FriendReading n={note} onClose={() => setNote(null)} />}</>;
}
