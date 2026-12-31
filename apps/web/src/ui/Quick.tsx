'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookHeart, Droplet, Mic, Minus, Plus, Repeat2, Signature, Square, Target, X } from 'lucide-react';
import { ASKS, entryName, formatDay, formatNumber, habitFrom, INK_READY, inGlasses, interpret, isBinary, itemText, newEntry, quickItem, repeated, saveItems, widgetHabit, type QuickItem, type Reply } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { MoodPicker, useLogging } from './panels';
import { Pages } from './Pages';

interface Ear { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
const earOf = () => { const w = window as unknown as { SpeechRecognition?: new () => Ear; webkitSpeechRecognition?: new () => Ear }; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };
const VOICE = 'habitos.voz';
/** Dictado del navegador. El navegador puede enviar el audio a su proveedor, así que se avisa y se pide permiso antes de la primera vez. */
function Dictate({ onStart, onText }: { onStart: () => void; onText: (t: string) => void }) {
  const { toast } = useUi(), ear = useRef<Ear | null>(null), [on, setOn] = useState(false), [ask, setAsk] = useState(false);
  useEffect(() => () => ear.current?.abort(), []);
  function start() {
    const E = earOf(); if (!E) return;
    const r = new E(); r.lang = 'es-MX'; r.continuous = true; r.interimResults = true; ear.current = r;
    r.onresult = (e) => onText(Array.from(e.results, (x) => x[0]!.transcript.trim()).join(', '));
    r.onerror = (e) => { if (e.error !== 'aborted' && e.error !== 'no-speech') toast(e.error === 'not-allowed' ? 'Sin permiso para usar el micrófono. Puedes darlo en los ajustes del navegador.' : 'No se pudo escuchar. Inténtalo de nuevo o escríbelo.'); };
    r.onend = () => setOn(false);
    try { r.start(); onStart(); setOn(true); } catch { toast('No se pudo usar el micrófono.'); }
  }
  const tap = () => { if (on) { ear.current?.stop(); return; } let ok = false; try { ok = localStorage.getItem(VOICE) === 'si'; } catch { /* se pregunta otra vez */ } if (ok) start(); else setAsk(true); };
  return <><button type="button" className="icon-btn mic" aria-label={on ? 'Terminar de dictar' : 'Dictar'} title={on ? 'Terminar de dictar' : 'Dictar'} aria-pressed={on} onClick={tap}>{on ? <Square size={16} fill="currentColor" /> : <Mic size={20} strokeWidth={1.7} />}</button>
    {ask && <div className="mic-ask" role="group" aria-label="Permiso para dictar"><p>Tu navegador convierte la voz en texto y puede enviar el audio a su propio servicio. Habitos no guarda el audio.</p><div className="row"><button type="button" className="btn accent" onClick={() => { try { localStorage.setItem(VOICE, 'si'); } catch { /* vale por esta vez */ } setAsk(false); start(); }}>Usar el micrófono</button><button type="button" className="btn" onClick={() => setAsk(false)}>Ahora no</button></div></div>}</>;
}

/** Asistente: entiende una frase, muestra lo que entendió y solo guarda cuando la persona lo confirma. */
export function QuickForm({ onSaved, onReply }: { onSaved?: () => void; onReply?: (on: boolean) => void }) {
  const { state, store, idx, today, toast, host, editGoal, openEntry } = useUi();
  const [text, setText] = useState(''), [reply, setNow] = useState<Reply | null>(null), [open, setOpen] = useState(false), before = useRef('');
  const setReply = (r: Reply | null) => { setNow(r); onReply?.(Boolean(r)); };
  const send = (t = text) => { if (t.trim()) setReply(interpret(t, state, idx, today)); };
  const done = () => { setReply(null); setText(''); setOpen(false); onSaved?.(); };
  const [voice] = useState(() => host.files && Boolean(earOf())), [touch] = useState(() => matchMedia('(pointer: coarse)').matches);
  const undo = (msg: string) => { const old = store.getState(); return () => toast(msg, () => store.replace(old)); };
  function keep(t: string) { const say = undo('Guardado en tu diario'); store.saveEntry(newEntry(crypto.randomUUID(), today, { text: t })); say(); }
  if (!reply) return (
    <form className="quick-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div className="quick-box"><textarea id="quick" data-open={open} rows={open ? 3 : 1} value={text} onFocus={() => setOpen(true)} maxLength={1000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !touch) { e.preventDefault(); send(); } }} placeholder={open ? 'leí 20 páginas y tomé dos vasos de agua' : 'Cuéntame qué hiciste, o pregúntame'} aria-label="Cuéntame tu día o pregúntame algo" />
        {voice && <Dictate onStart={() => { before.current = text; setOpen(true); }} onText={(t) => { setText([before.current, t].filter(Boolean).join(' ')); }} />}</div>
      {open && <><div className="quick-foot"><div className="chips">{ASKS.map((x) => <button type="button" key={x} className="eg" onClick={() => { setText(x); send(x); }}>{x}</button>)}</div>
        <button className="btn accent pillish" disabled={!text.trim()}>Enviar<ArrowRight size={16} /></button></div>
        {!voice && touch && <p className="muted">Para dictar, toca el micrófono de tu teclado.</p>}</>}
    </form>
  );
  return (
    <div className="reply"><p className="said">{text}</p>
      {reply.type === 'records' && <Records items={reply.items} onChange={(items) => (items.length ? setReply({ type: 'records', items }) : setReply(null))} onKeep={keep} onEmpty={done} onDone={(n, say) => { say(`${n} ${n === 1 ? 'registro guardado' : 'registros guardados'}`); done(); }} />}
      {reply.type === 'answer' && <div role="status" className="said-back"><h3>{reply.title}</h3>{reply.text && <p>{reply.text}</p>}{reply.rows && reply.rows.length > 0 && <ul className="st-rows">{reply.rows.map((r) => <li key={r.label}><span>{r.label}</span><em>{r.value}</em>{r.share !== undefined && <span className="bar"><i style={{ width: `${r.share * 100}%` }} /></span>}</li>)}</ul>}</div>}
      {reply.type === 'entries' && <div role="status" className="said-back"><h3>{reply.entries.length ? `${reply.entries.length} ${reply.entries.length === 1 ? 'entrada' : 'entradas'} con «${reply.q}»` : `Nada con «${reply.q}»`}</h3>{reply.entries.length > 0 && <Pages items={reply.entries} label="entradas encontradas">{(shown) => <ul className="reply-list">{shown.map((e) => <li key={e.id}><button onClick={() => { done(); openEntry(e.id); }}><b>{entryName(e)}</b><small>{formatDay(e.day, { day: 'numeric', month: 'long', year: 'numeric' })}</small></button></li>)}</ul>}</Pages>}{state.notebooks.some((n) => n.hidden) && <p>No busco en tus cuadernos privados.</p>}</div>}
      {reply.type === 'note' && <div className="said-back"><h3>¿La guardo en tu diario?</h3><blockquote>{reply.text}</blockquote></div>}
      {reply.type === 'propose' && <div role="status" className="said-back"><h3>{reply.habit.name}</h3><p>{reply.text}</p></div>}
      <div className="row">
        {reply.type === 'note' && <button className="btn accent" onClick={() => { keep(reply.text); done(); }}>Guardar</button>}
        {reply.type === 'propose' && <><button className="btn accent" onClick={() => { const say = undo(`Hábito creado: ${reply.habit.name}`); store.saveHabit(habitFrom(reply.habit, crypto.randomUUID(), today)); say(); done(); }}>Crear hábito</button>{reply.goal && <button className="btn" onClick={() => { const g = reply.goal; done(); editGoal(null, g); }}>Crear meta</button>}</>}
        {reply.type === 'answer' && reply.go && <button className="btn accent" onClick={() => { const g = reply.go!; done(); host.go(g.tab, g.sub); }}>{reply.go.label}</button>}
        {reply.type !== 'records' && <button className="btn" onClick={() => { setReply(null); setText(''); }}>Otra cosa</button>}
        {reply.type === 'records' && <button className="btn" onClick={() => setReply(null)}>Corregir</button>}
      </div>
    </div>
  );
}

/** Lo entendido, para revisar: se elige, se ajusta o se quita antes de guardar. */
function Records({ items, onChange, onKeep, onDone, onEmpty }: { onEmpty: () => void; items: QuickItem[]; onChange: (l: QuickItem[]) => void; onKeep: (t: string) => void; onDone: (n: number, say: (m: string) => void) => void }) {
  const { state, store, idx, today, toast } = useUi();
  const odd = items.filter((i) => i.type === 'unknown'), good = items.filter((i) => i.type !== 'unknown' && i.type !== 'ask');
  const set = (n: number, i: QuickItem | null) => onChange(items.flatMap((x, k) => (k === n ? (i ? [i] : []) : [x])));
  return (
    <><p className="sr" role="status">{good.length} {good.length === 1 ? 'registro listo' : 'registros listos'} para confirmar</p>
      <Pages items={items} label="registros">{(shown, from) => <ul className="found">{shown.map((i, k) => {
        const n = from + k, [a, b] = itemText(i, today), again = repeated(i, state, idx), h = i.type === 'habit' && !isBinary(i.habit.kind) ? i.habit : null;
        return <li key={n} data-bad={i.type === 'unknown'}><span className="found-what"><b>{a}</b><span className="mono">{b}</span>{again && <small>{again}</small>}{i.type === 'ask' && <span className="chips">{i.options.map((o) => <button key={o.id} className="chip" onClick={() => set(n, quickItem(i.text, o, i.day))}>{o.name}</button>)}</span>}</span>
          {h && i.type === 'habit' && <span className="found-by"><button className="icon-btn" aria-label={`Menos ${a}`} disabled={i.value <= h.step} onClick={() => set(n, { ...i, value: Math.max(h.step, i.value - h.step) })}><Minus size={17} /></button><button className="icon-btn" aria-label={`Más ${a}`} onClick={() => set(n, { ...i, value: i.value + h.step })}><Plus size={17} /></button></span>}
          <button className="icon-btn" aria-label={`Quitar ${a}`} onClick={() => set(n, null)}><X size={17} /></button></li>;
      })}</ul>}</Pages>
      <div className="row">{good.length > 0 && <button className="btn accent" onClick={() => { const old = store.getState(), n = saveItems(store, good); if (odd.length || items.some((i) => i.type === 'ask')) { toast(`${n} ${n === 1 ? 'registro guardado' : 'registros guardados'}`, () => store.replace(old)); onChange(items.filter((i) => i.type === 'unknown' || i.type === 'ask')); } else onDone(n, (m) => toast(m, () => store.replace(old))); }}>Guardar {good.length}</button>}
        {odd.length > 0 && <button className={good.length ? 'btn' : 'btn accent'} onClick={() => { onKeep(odd.map((i) => i.text.charAt(0).toLocaleUpperCase('es') + i.text.slice(1)).join('\n')); const left = items.filter((i) => i.type !== 'unknown'); if (left.length) onChange(left); else onEmpty(); }}>{odd.length === 1 ? 'Anotarlo en el diario' : 'Anotar lo demás en el diario'}</button>}</div></>
  );
}

/** Todo lo que se puede registrar o crear, en un solo lugar y desde cualquier pantalla. */
export function QuickSheet({ onClose }: { onClose: () => void }) {
  const { state, editHabit, editGoal, startEntry } = useUi();
  const log = useLogging(), water = widgetHabit('water', state.habits);
  const [busy, setBusy] = useState(false);
  const then = (f: () => void) => () => { onClose(); f(); };
  return (
    <Sheet title="¿Qué quieres registrar?" onClose={onClose}><div className="quick-sheet">
      <QuickForm onSaved={onClose} onReply={setBusy} />
      {!busy && <>      <section><h3>¿Cómo te sientes?</h3><MoodPicker /></section>
      <div className="actions">{water && <button onClick={then(() => log(water))}><Droplet size={22} aria-hidden /><b>{inGlasses(water) ? 'Un vaso de agua' : `${formatNumber(water.step)} ${water.unit} de agua`}</b></button>}
        <button onClick={then(() => startEntry())}><BookHeart size={22} aria-hidden /><b>Entrada del diario</b></button>{INK_READY && <button onClick={then(() => startEntry('ink'))}><Signature size={22} aria-hidden /><b>Escribir a mano</b></button>}<button onClick={then(() => editHabit(null))}><Repeat2 size={22} aria-hidden /><b>Nuevo hábito</b></button><button onClick={then(() => editGoal(null))}><Target size={22} aria-hidden /><b>Nueva meta</b></button></div></>}</div></Sheet>
  );
}
