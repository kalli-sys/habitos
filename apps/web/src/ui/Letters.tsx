'use client';
import { useEffect, useRef, useState } from 'react';
import { BookHeart, Mail, MailOpen, PenLine, X } from 'lucide-react';
import { addDays, formatDay, letterDates, letterEntry, letterEntryId, letterState, lettersOf, readyLetters, waitText, type Letter } from '@habitos/core';
import { useUi } from './context';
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

export function LetterForm({ opens, onClose }: { opens?: string; onClose: () => void }) {
  const { store, today, toast } = useUi(), dates = letterDates(today), tomorrow = addDays(today, 1);
  const [d, setD] = useState<Draft>(() => { const old = draft.get(), day = opens ?? (old && old.opens > today ? old.opens : dates[2]!.day); return { title: old?.title ?? '', text: old?.text ?? '', opens: day }; });
  const [error, setError] = useState('');
  const set = (p: Partial<Draft>) => { const next = { ...d, ...p }; setD(next); setError(''); draft.set(next.title.trim() || next.text.trim() ? next : null); };
  function seal() {
    try { const old = store.getState(); store.sealLetter({ id: crypto.randomUUID(), ...d }); draft.set(null); toast(`Carta sellada. Se abre el ${long(d.opens)}`, () => { draft.set(d); store.replace(old); }); onClose(); } catch (e) { setError((e as Error).message); }
  }
  return (
    <Sheet title="Carta a tu yo del futuro" onClose={onClose}><div className="form letter-form">
      <input aria-label="Título (opcional)" className="letter-title" value={d.title} maxLength={120} placeholder="Título (opcional)" onChange={(e) => set({ title: e.target.value })} />
      <textarea aria-label="Tu carta" value={d.text} maxLength={50_000} rows={9} placeholder={'¿Cómo estás hoy?\n¿Qué esperas que haya pasado cuando leas esto?'} onChange={(e) => set({ text: e.target.value })} />
      <fieldset><legend>Se abre</legend><div className="chips">{dates.map((x) => <button type="button" key={x.day} className="chip" aria-pressed={d.opens === x.day} onClick={() => set({ opens: x.day })}>{x.label}</button>)}</div></fieldset>
      <label className="field"><span>{d.opens > today ? `El ${long(d.opens)}` : 'Otra fecha'}</span><input type="date" min={tomorrow} max="2200-12-31" value={d.opens} onChange={(e) => { if (e.target.value) set({ opens: e.target.value }); }} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn accent" disabled={!d.text.trim() || d.opens <= today} onClick={seal}><Mail size={18} strokeWidth={1.7} />Sellar carta</button>
      <p className="muted">Una vez sellada no podrás leerla ni cambiarla hasta ese día. Tampoco pasa a Obsidian.</p>
    </div></Sheet>
  );
}

/** La carta abierta, a pantalla completa. */
function Reading({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, store, today, toast, openEntry } = useUi(), box = useRef<HTMLDialogElement>(null), l = state.letters.find((x) => x.id === id);
  const [open, setOpen] = useState(() => Boolean(l?.opened));
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); }, []);
  if (!l) return null;
  const kept = state.entries.some((e) => e.id === letterEntryId(l.id));
  return (
    <dialog ref={box} className="story letter" aria-label={l.title || 'Carta de tu yo del pasado'} onClose={onClose}><div className="lt-box">
      <button className="icon-btn lt-x" aria-label="Cerrar" onClick={() => box.current?.close()}><X size={21} strokeWidth={1.7} /></button>
      {open ? <article className="lt-paper"><p className="muted">Escrita el {long(l.written)}</p>{l.title && <h2>{l.title}</h2>}<div className="lt-text">{l.text}</div>
        <div className="row">{kept ? <button className="btn" onClick={() => { onClose(); openEntry(letterEntryId(l.id)); }}><BookHeart size={18} strokeWidth={1.6} />Ver en el diario</button> : <button className="btn accent" onClick={() => { store.saveEntry(letterEntry(l)); toast('Guardada en tu diario, en el día en que la escribiste', () => store.removeEntry(letterEntryId(l.id))); }}><BookHeart size={18} strokeWidth={1.6} />Guardar en el diario</button>}</div></article>
        : <button className="lt-env" onClick={() => { try { store.openLetter(l.id); setOpen(true); } catch (e) { toast((e as Error).message); } }}><Envelope /><b>Tienes una carta</b><span>La escribiste el {long(l.written)}{l.opens < today ? ` para el ${long(l.opens)}` : ' para hoy'}.</span><em className="btn accent">Abrir</em></button>}
    </div></dialog>
  );
}
const Envelope = () => <svg className="env" viewBox="0 0 120 84" aria-hidden><rect x="1" y="1" width="118" height="82" rx="10" /><path d="M3 6l57 42L117 6" /><circle cx="60" cy="47" r="9" /></svg>;

function Sealed({ l, onClose }: { l: Letter; onClose: () => void }) {
  const { store, today, toast } = useUi(), [sure, setSure] = useState(false);
  return <Sheet title={l.title || 'Carta sellada'} onClose={onClose}><div className="form lt-sealed"><Envelope /><p><b>{waitText(l.opens, today)}</b><br />Se abre el {long(l.opens)}. La escribiste el {long(l.written)}.</p>
    {sure ? <><p>¿Eliminar esta carta sin leerla?</p><div className="row"><button className="btn danger" onClick={() => { const old = store.getState(); store.removeLetter(l.id); toast('Carta eliminada', () => store.replace(old)); onClose(); }}>Sí, eliminar</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div></> : <button className="btn danger" onClick={() => setSure(true)}>Eliminar</button>}</div></Sheet>;
}

export function Letters({ onWrite }: { onWrite: () => void }) {
  const { state, today } = useUi(), list = lettersOf(state.letters, today), [pick, setPick] = useState<Letter | null>(null);
  return (
    <section className="letters"><div className="between"><h2>Cartas a tu yo del futuro</h2>{list.length > 0 && <button className="btn" onClick={onWrite}><PenLine size={17} strokeWidth={1.7} />Escribir</button>}</div>
      {list.length ? <Pages items={list} label="cartas">{(shown) => <ul>{shown.map((l) => { const s = letterState(l, today), I = s === 'opened' ? MailOpen : Mail; return <li key={l.id}><button data-s={s} onClick={() => setPick(l)}><I size={24} strokeWidth={1.4} aria-hidden /><span><b>{l.title || (s === 'opened' ? 'Carta leída' : 'Carta sellada')}</b><small>{s === 'opened' ? `Escrita el ${long(l.written)}` : s === 'ready' ? 'Ya puedes abrirla' : `${waitText(l.opens, today)}, se abre el ${long(l.opens)}`}</small></span></button></li>; })}</ul>}</Pages>
        : <button className="card lt-first" onClick={onWrite}><Envelope /><span><b>Escribe hoy, léela después</b><small>Elige el día en que se abrirá. Mientras tanto queda sellada.</small></span></button>}
      {pick && (letterState(pick, today) === 'sealed' ? <Sealed l={pick} onClose={() => setPick(null)} /> : <Reading id={pick.id} onClose={() => setPick(null)} />)}
    </section>
  );
}
/** En Inicio aparece solo el día en que una carta se puede abrir. */
export function LetterNotice() {
  const { state, today } = useUi(), l = readyLetters(state.letters, today)[0], [id, setId] = useState('');
  return <>{l && !id && <button className="card lt-notice" onClick={() => setId(l.id)}><Envelope /><span><b>Tienes una carta tuya</b><small>La escribiste el {long(l.written)}</small></span><em className="btn accent">Abrir</em></button>}{id && <Reading id={id} onClose={() => setId('')} />}</>;
}
