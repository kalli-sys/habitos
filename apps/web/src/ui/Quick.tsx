'use client';
import { useState } from 'react';
import { ArrowRight, BookHeart, Droplet, Repeat2, Signature, Target, X } from 'lucide-react';
import { INK_READY, formatDay, formatNumber, hoursText, inGlasses, isBinary, parseQuick, timeText, widgetHabit, type QuickItem } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { MoodPicker, MOODS, useLogging } from './panels';
import { Pages } from './Pages';

const describe = (i: QuickItem, today: string) => {
  const when = i.type === 'unknown' || i.day === today ? '' : ` · ${formatDay(i.day, { weekday: 'long', day: 'numeric' })}`;
  if (i.type === 'habit') return [i.habit.name, `${isBinary(i.habit.kind) ? 'completado' : `+${formatNumber(i.value)} ${i.habit.unit}`}${when}`];
  if (i.type === 'sleep') return ['Sueño', `${hoursText(i.hours)}${i.from ? `, de ${timeText(i.from)} a ${timeText(i.to!)}` : ''}${when}`];
  if (i.type === 'mood') return ['Ánimo', `${MOODS[i.mood - 1]}${when}`];
  return [i.text, 'no lo reconocí'];
};

/** Texto libre que se convierte en registros, siempre con confirmación. */
export function QuickForm({ onSaved }: { onSaved?: () => void }) {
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
      else if (i.type === 'sleep') { if (i.from && i.to) store.setSleepTimes(i.day, i.from, i.to); else store.setSleep(i.day, i.hours); }
      else if (i.type === 'mood') store.setCheckin(i.day, { mood: i.mood });
    }
    const n = good.length;
    setItems(null); setText(''); setOpen(false); onSaved?.();
    toast(`${n} ${n === 1 ? 'registro guardado' : 'registros guardados'}`, () => store.replace(before));
  }
  const examples = ['leí 20 páginas', 'dormí 7 horas y media', 'tomé 2 vasos de agua'];
  return (
    <>
      {items ? <>
        <Pages items={items} label="registros">{(shown, from) => <ul className="found">{shown.map((i, k) => { const n = from + k; const [a, b] = describe(i, today); return <li key={n} data-bad={i.type === 'unknown'}><b>{a}</b><span className="mono">{b}</span><button className="icon-btn" aria-label={`Quitar ${a}`} onClick={() => { const l = items.filter((_, x) => x !== n); setItems(l.length ? l : null); }}><X size={16} /></button></li>; })}</ul>}</Pages>
        <div className="row"><button className="btn accent" disabled={!good.length} onClick={save}>Guardar {good.length || ''}</button><button className="btn" onClick={() => setItems(null)}>Corregir</button></div>
      </> : <form className="quick-form" onSubmit={(e) => { e.preventDefault(); if (text.trim()) sort(); }}>
        <textarea id="quick" data-open={open} rows={open ? 3 : 1} value={text} onFocus={() => setOpen(true)} maxLength={1000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim()) sort(); }} placeholder={open ? 'leí 20 páginas\ntomé dos vasos de agua' : 'Escribe lo que hiciste hoy'} aria-label="Cuéntame tu día" />
        {open && <div className="quick-foot"><div className="chips">{examples.map((x) => <button type="button" key={x} className="eg" onClick={() => setText((t) => (t.trim() ? `${t.trimEnd()}\n${x}` : x))}>{x}</button>)}</div>
          <button className="btn accent pillish" disabled={!text.trim()}>Ordenar<ArrowRight size={16} /></button></div>}
      </form>}
    </>
  );
}

/** Todo lo que se puede registrar o crear, en un solo lugar y desde cualquier pantalla. */
export function QuickSheet({ onClose }: { onClose: () => void }) {
  const { state, editHabit, editGoal, startEntry } = useUi();
  const log = useLogging(), water = widgetHabit('water', state.habits);
  const then = (f: () => void) => () => { onClose(); f(); };
  return (
    <Sheet title="¿Qué quieres registrar?" onClose={onClose}><div className="quick-sheet">
      <QuickForm onSaved={onClose} />
      <section><h3>¿Cómo te sientes?</h3><MoodPicker /></section>
      <div className="actions">{water && <button onClick={then(() => log(water))}><Droplet size={22} aria-hidden /><b>{inGlasses(water) ? 'Un vaso de agua' : `${formatNumber(water.step)} ${water.unit} de agua`}</b></button>}
        <button onClick={then(() => startEntry())}><BookHeart size={22} aria-hidden /><b>Entrada del diario</b></button>{INK_READY && <button onClick={then(() => startEntry('ink'))}><Signature size={22} aria-hidden /><b>Escribir a mano</b></button>}<button onClick={then(() => editHabit(null))}><Repeat2 size={22} aria-hidden /><b>Nuevo hábito</b></button><button onClick={then(() => editGoal(null))}><Target size={22} aria-hidden /><b>Nueva meta</b></button></div></div></Sheet>
  );
}
