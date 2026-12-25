'use client';
import { useState } from 'react';
import { Activity, NotebookPen } from 'lucide-react';
import { addDays, formatDay, isBinary } from '@habitos/core';
import { useUi } from './context';
import { CheckIn, ENERGY, MOODS, Move, OneLine, Panel, Sleep, Water } from './panels';

export function Health() {
  const { state } = useUi();
  const list = state.habits.filter((h) => !h.archived && !isBinary(h.kind) && h.kind !== 'limit' && h.kind !== 'reduction');
  return <div className="mosaic">{list.filter((h) => h.area === 'water').map((h) => <Water key={h.id} h={h} />)}<Sleep />{list.filter((h) => h.area === 'health' || h.area === 'wellness').map((h) => <Move key={h.id} h={h} />)}</div>;
}

export function Emotions() {
  const { state, today } = useUi();
  const [pick, setPick] = useState(today);
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const by = new Map(state.checkins.map((c) => [c.day, c]));
  const sel = by.get(pick);
  const W = 600, H = 150, x = (i: number) => 14 + (i / 29) * (W - 28), y = (v: number) => H - 14 - ((v - 1) / 4) * (H - 28);
  // Un día sin registro corta la línea: no se inventa lo que pasó en medio.
  const runs: string[] = []; let run = '';
  days.forEach((d, i) => { const m = by.get(d)?.mood; if (m) run += `${run ? 'L' : 'M'}${x(i)} ${y(m)}`; else if (run) { runs.push(run); run = ''; } }); if (run) runs.push(run);
  return (
    <div className="stack"><CheckIn />
      <Panel title="Últimos 30 días" icon={Activity} meta="ánimo">
        <div className="moodchart"><span className="mono">{MOODS[4]}</span><svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Ánimo de los últimos 30 días">
          {[1, 2, 3, 4, 5].map((v) => <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} className="web" />)}{runs.map((r) => <path key={r} d={r} vectorEffect="non-scaling-stroke" />)}</svg>
          <div className="hits">{days.map((d) => { const m = by.get(d)?.mood; return <button key={d} aria-pressed={d === pick} aria-label={`${formatDay(d)}: ${m ? MOODS[m - 1] : 'sin registro'}`} onClick={() => setPick(d)} onPointerEnter={() => setPick(d)}>{m && <i style={{ top: `${(y(m) / H) * 100}%` }} />}</button>; })}</div><span className="mono">{MOODS[0]}</span></div>
        <p><b className="cap inline">{formatDay(pick)}</b> <span className="muted">{sel?.mood ? `Ánimo: ${MOODS[sel.mood - 1]?.toLowerCase()}` : 'Sin registro de ánimo'}{sel?.energy ? ` · Energía: ${ENERGY[sel.energy - 1]?.toLowerCase()}` : ''}</span></p>
      </Panel></div>
  );
}

export function Entries() {
  const { state } = useUi();
  const list = [...state.lines].sort((a, b) => (a.day < b.day ? 1 : -1));
  return <div className="stack"><OneLine /><Panel title="Tus líneas" icon={NotebookPen} meta={String(list.length)}>{list.length ? <ul className="entries">{list.map((l) => <li key={l.day}><b className="day-num">{Number(l.day.slice(8))}<small className="mono">{formatDay(l.day, { month: 'short' }).replace('.', '')}</small></b><p>{l.text}</p></li>)}</ul> : <p className="muted">Escribe la primera arriba. Se guarda sola.</p>}
    <p className="muted">Por ahora el diario guarda una nota de texto por día. Fotografías, audio, lugares y Apple Pencil llegan en las fases 10 a 13.</p></Panel></div>;
}
