'use client';
import { useRef, useState } from 'react';
import { CircleDot, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { formatDay, formatNumber, latestWheel } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { Fold, Panel } from './panels';

export function Wheel() {
  const { state, store, today, editGoal, toast } = useUi();
  const [compare, setCompare] = useState('');
  const [edit, setEdit] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const areas = state.areas, n = areas.length, now = latestWheel(state, today);
  const history = state.wheels.filter((w) => w !== now).sort((a, b) => (a.day < b.day ? 1 : -1));
  const old = history.find((w) => w.day === compare);
  const at = (i: number, r: number): [number, number] => { const t = (i / n) * 2 * Math.PI - Math.PI / 2; return [Math.cos(t) * r, Math.sin(t) * r]; };
  const R = 100, half = Math.PI / n;
  /** Porción de la rueda del área `i`, desde el centro hasta el radio `r`. */
  const slice = (i: number, r: number) => { const t = (i / n) * 2 * Math.PI - Math.PI / 2, a = t - half, b = t + half; return `M0 0L${Math.cos(a) * r} ${Math.sin(a) * r}A${r} ${r} 0 0 1 ${Math.cos(b) * r} ${Math.sin(b) * r}Z`; };
  const rated = areas.filter((a) => now?.scores[a.id]);
  const avg = rated.length ? rated.reduce((x, a) => x + now!.scores[a.id]!, 0) / rated.length : null;
  const low = rated.length === n ? [...rated].sort((a, b) => now!.scores[a.id]! - now!.scores[b.id]!)[0] : undefined;

  function tap(e: React.MouseEvent) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()), far = Math.hypot(p.x, p.y);
    if (far > R + 12) return;
    const a = areas[(Math.round(((Math.atan2(p.y, p.x) + Math.PI / 2) / (2 * Math.PI)) * n) + n) % n]!, v = Math.min(10, Math.max(1, Math.ceil((far / R) * 10)));
    store.setScore(today, a.id, v); toast(`${a.name}: ${v} de 10`);
  }
  return (
    <div className="wheel">
      <Panel title="Rueda de la vida" icon={CircleDot} meta={avg ? `promedio ${formatNumber(avg)}` : undefined} className="radar">
        <svg ref={svg} viewBox="-160 -140 320 278" role="img" aria-label={`Rueda de la vida. ${areas.map((a) => `${a.name} ${now?.scores[a.id] ?? 'sin calificar'}`).join(', ')}`} onClick={tap}>
          {areas.map((a, i) => <path key={a.id} d={slice(i, R)} className="wedge" />)}
          {areas.map((a, i) => { const v = now?.scores[a.id] ?? 0; return v > 0 && <path key={a.id} d={slice(i, v * 10)} className="wedge on" data-low={a.id === low?.id} />; })}
          {[2, 4, 6, 8].map((k) => <circle key={k} r={k * 10} className="web" />)}
          {old && areas.map((a, i) => { const v = old.scores[a.id] ?? 0, t = (i / n) * 2 * Math.PI - Math.PI / 2, r = v * 10; return v > 0 && <path key={a.id} className="was" d={`M${Math.cos(t - half) * r} ${Math.sin(t - half) * r}A${r} ${r} 0 0 1 ${Math.cos(t + half) * r} ${Math.sin(t + half) * r}`} />; })}
          {areas.map((a, i) => { const [lx, ly] = at(i, R + 13), name = a.name.length > 14 ? `${a.name.slice(0, 13)}…` : a.name; return <text key={a.id} x={lx} y={ly + (ly < -60 ? -13 : ly > 60 ? 6 : -2)} textAnchor={Math.abs(lx) < 12 ? 'middle' : lx > 0 ? 'start' : 'end'}><tspan>{name}</tspan><tspan x={lx} dy="13" className="score">{now?.scores[a.id] ?? '–'}</tspan></text>; })}
        </svg>
        {low ? <div className="low"><p>La más baja ahora: <b>{low.name}</b>. Empieza por ahí.</p><button className="btn" onClick={() => editGoal(null, `Mejorar ${low.name.toLocaleLowerCase('es')}`)}>Crear una meta</button></div> : <p className="muted">Califica cada área del 1 al 10 para ver tu equilibrio.</p>}
        {now && <p className="mono">{now.day === today ? 'Evaluación de hoy' : `Última evaluación: ${formatDay(now.day, { day: 'numeric', month: 'long' })}`}{old && ' · la línea punteada es la anterior'}</p>}
      </Panel>
      <section className="card">
        <Fold label="Calificar con barras"><ul className="sliders">{areas.map((a) => { const v = now?.scores[a.id] ?? 0; return (
          <li key={a.id}><label htmlFor={`w-${a.id}`}>{a.name}</label><b>{v || '–'}</b>
            <span className="cells"><span aria-hidden>{Array.from({ length: 10 }, (_, i) => <i key={i} data-on={i < v} />)}</span>
              <input id={`w-${a.id}`} type="range" min={1} max={10} step={1} value={v || 1} aria-valuetext={v ? `${v} de 10` : 'sin calificar'} onChange={(e) => store.setScore(today, a.id, Number(e.target.value))} onPointerUp={(e) => { if (!v) store.setScore(today, a.id, Number(e.currentTarget.value)); }} /></span></li>); })}</ul></Fold>
        <div className="row"><button className="btn" onClick={() => setEdit(true)}><SlidersHorizontal size={16} />Cambiar áreas</button>
          {history.length > 0 && <label className="cmp"><span className="sr">Comparar con</span><select id="w-cmp" value={compare} onChange={(e) => setCompare(e.target.value)}><option value="">Comparar con…</option>{history.map((w) => <option key={w.day} value={w.day}>{formatDay(w.day, { day: 'numeric', month: 'long', year: 'numeric' })}</option>)}</select></label>}</div>
      </section>
      {edit && <AreasSheet onClose={() => setEdit(false)} />}
    </div>
  );
}

function AreasSheet({ onClose }: { onClose: () => void }) {
  const { state, store, toast } = useUi();
  const [list, setList] = useState(state.areas), [error, setError] = useState('');
  return (
    <Sheet title="Áreas de tu rueda" onClose={onClose}><form className="form" onSubmit={(e) => { e.preventDefault(); try { store.setAreas(list); toast('Áreas guardadas'); onClose(); } catch (x) { setError((x as Error).message); } }}>
      <ul className="steps">{list.map((a, i) => <li key={a.id}><input id={`a-${a.id}`} aria-label={`Área ${i + 1}`} value={a.name} maxLength={24} onChange={(e) => setList(list.map((x) => (x.id === a.id ? { ...x, name: e.target.value } : x)))} /><button type="button" className="icon-btn" aria-label={`Quitar ${a.name}`} disabled={list.length <= 3} onClick={() => setList(list.filter((x) => x.id !== a.id))}><Trash2 size={17} /></button></li>)}</ul>
      {list.length < 12 && <button type="button" className="btn" onClick={() => setList([...list, { id: crypto.randomUUID(), name: '' }])}><Plus size={17} />Agregar área</button>}
      {error && <p className="error" role="alert">{error}</p>}<button className="btn accent wide">Guardar áreas</button></form></Sheet>
  );
}
