'use client';
import { useMemo, useState } from 'react';
import { Play, SlidersHorizontal } from 'lucide-react';
import { entryName, formatDay, memoriesOf, onThisDay, plainText, recapParts, storyOf, yearsOf, yearStory, type Entry, type Memory, type RecapPart, type Slide } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { LetterForm, Letters } from './Letters';
import { Pages, type Spot } from './Pages';
import { Panel } from './panels';
import { usePhoto } from './photos';
import { Story } from './Story';

const Cover = ({ id, className = 'mem-pic' }: { id?: string; className?: string }) => { const url = usePhoto(id); return <span className={className} style={url ? { backgroundImage: `url("${url}")` } : undefined} />; };

/** Lo de esta misma fecha, un mes o varios años atrás. */
function ThisDay({ onOpen }: { onOpen: (id: string) => void }) {
  const { state, today } = useUi(), list = onThisDay(state, today);
  return (
    <section className="mem-day"><h2>Un día como hoy</h2>
      {list.length ? <ul>{list.slice(0, 6).flatMap((m) => m.entries.slice(0, 4).map((e) => <li key={e.id}><button className="card" data-photo={e.photos.length > 0} onClick={() => onOpen(e.id)}>{e.photos[0] && <Cover id={e.photos[0]} />}<span className="mem-words"><small>{m.ago}, {formatDay(m.day, { day: 'numeric', month: 'long', year: 'numeric' })}</small><b className="serif">{entryName(e)}</b>{e.title.trim() && plainText(e.text) && <span className="clip">{plainText(e.text)}</span>}{e.place && <small>{e.place}</small>}</span></button></li>))}</ul>
        : <p className="muted">Cuando tengas algo escrito en esta fecha, de hace un mes o de hace años, aparecerá aquí.</p>}
    </section>
  );
}

export function Memories({ spot, onOpen }: { spot: Spot; onOpen: (id: string) => void }) {
  const { state, store, idx, today, host } = useUi();
  const [show, setShow] = useState<{ name: string; slides: Slide[]; year?: number } | null>(null), [pick, setPick] = useState(false), [letter, setLetter] = useState<{ opens?: string; to?: string } | null>(null);
  const list = useMemo(() => memoriesOf(state, today), [state, today]), years = useMemo(() => yearsOf(state, today), [state, today]), skip = state.settings.recapSkip ?? [];
  const year = years[0], playYear = (y: number) => setShow({ name: `Tu año ${y}`, year: y, slides: yearStory(state, idx, y, today, skip) });
  const open = (m: Memory) => setShow({ name: m.kind === 'month' ? `${m.title} ${m.note}` : m.title, slides: storyOf(m, state, idx, today) });
  return (
    <div className="memories">
      <ThisDay onOpen={onOpen} />
      {year && <section className="card mem-year"><div><p className="muted">{today.slice(5) < '12-15' && year === Number(today.slice(0, 4)) ? 'Lo que llevas de' : 'Tu año'}</p><h2>{year}</h2></div>
        <div className="mem-year-do"><button className="btn accent" onClick={() => playYear(year)}><Play size={17} fill="currentColor" strokeWidth={0} aria-hidden />Ver resumen</button><button className="btn" onClick={() => setPick(true)}><SlidersHorizontal size={17} strokeWidth={1.7} aria-hidden />Qué incluir</button></div>
        {years.length > 1 && <div className="chips" role="group" aria-label="Años anteriores">{years.slice(1, 13).map((y) => <button key={y} className="chip" onClick={() => playYear(y)}>{y}</button>)}</div>}</section>}
      <Letters onWrite={(to) => setLetter({ to })} />
      <section className="mem-all"><h2>Meses y salidas</h2>
        {list.length ? <Pages items={list} label="recopilaciones" filter="recuerdos" spot={spot}>{(shown) => <ul className="mem-grid">{shown.map((m) => <li key={m.kind + m.id}><button data-photo={m.photos.length > 0} onClick={() => open(m)}><Cover id={m.photos[0]} /><span><b>{m.title}</b><small>{m.note}</small></span><i aria-hidden><Play size={15} fill="currentColor" strokeWidth={0} /></i></button></li>)}</ul>}</Pages>
          : <p className="muted">Con dos entradas en un mes, o una con foto, se arma aquí su recopilación.</p>}
      </section>
      {show && <Story slides={show.slides} name={show.name} onClose={() => setShow(null)} onEntry={(id) => { setShow(null); onOpen(id); }} end={<div className="row"><button className="btn accent" onClick={() => { const y = show.year!; setShow(null); setLetter(`${y + 1}-12-31` > today ? { opens: `${y + 1}-12-31` } : {}); }}>Escribir a mi yo de {show.year! + 1}</button><button className="btn" onClick={() => { setShow(null); host.go('metas', 'objetivos'); }}>Ver mis metas</button></div>} />}
      {letter && <LetterForm opens={letter.opens} to={letter.to} onClose={() => setLetter(null)} />}
      {pick && <Sheet title="Qué incluir en tu resumen" onClose={() => setPick(false)}><div className="form"><p className="muted">Lo que apagues no aparece en ningún año, ni en las tarjetas que guardes. Los cuadernos privados nunca se incluyen.</p>
        <div className="inset">{(Object.keys(recapParts) as RecapPart[]).map((p) => { const on = !skip.includes(p); return <div key={p}><b id={`rp-${p}`}>{recapParts[p]}</b><button className="switch" role="switch" aria-checked={on} aria-labelledby={`rp-${p}`} onClick={() => store.setSettings({ recapSkip: on ? [...skip, p] : skip.filter((x) => x !== p) })}><i /></button></div>; })}</div></div></Sheet>}
    </div>
  );
}

/** Cuadro de Inicio. */
export function MemoryCard() {
  const { state, today, host } = useUi(), m = onThisDay(state, today)[0], e: Entry | undefined = m?.entries[0];
  const go = (x: React.MouseEvent) => { x.preventDefault(); host.go('diario', 'recuerdos'); };
  return <Panel title="Un día como hoy" meta={<a href={host.href('diario', 'recuerdos')} onClick={go}>ver</a>}>{m && e ? <div className="last-entry">{e.photos[0] && <Cover id={e.photos[0]} className="thumb" />}<div><small className="mono">{m.ago}</small><b>{entryName(e)}</b>{e.title.trim() && <p className="clip muted">{plainText(e.text)}</p>}</div></div> : <p className="muted">Lo que escribas hoy volverá aquí dentro de un mes y cada año.</p>}</Panel>;
}
