'use client';
import { useRef, useState } from 'react';
import { CircleDot, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { formatDay, formatNumber, latestWheel } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { Panel } from './panels';

export function Wheel() {
  const { state, store, today, editGoal } = useUi();
  const [compare, setCompare] = useState('');
  const [edit, setEdit] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const areas = state.areas, n = areas.length, now = latestWheel(state, today);
  const history = state.wheels.filter((w) => w !== now).sort((a, b) => (a.day < b.day ? 1 : -1));
  const old = history.find((w) => w.day === compare);
  const at = (i: number, r: number): [number, number] => { const t = (i / n) * 2 * Math.PI - Math.PI / 2; return [Math.cos(t) * r, Math.sin(t) * r]; };
  const R = 100, poly = (s?: Record<string, number>) => areas.map((a, i) => at(i, ((s?.[a.id] ?? 0) / 10) * R).join()).join(' ');
  const rated = areas.filter((a) => now?.scores[a.id]);
  const avg = rated.length ? rated.reduce((x, a) => x + now!.scores[a.id]!, 0) / rated.length : null;
  const low = rated.length === n ? [...rated].sort((a, b) => now!.scores[a.id]! - now!.scores[b.id]!)[0] : undefined;

  function drag(e: React.PointerEvent, axis: number | null) {
    const m = svg.current!.getScreenCTM()!.inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    const i = axis ?? (Math.round(((Math.atan2(p.y, p.x) + Math.PI / 2) / (2 * Math.PI)) * n) + n) % n;
    const [ux, uy] = at(i, 1);
    const v = Math.min(10, Math.max(1, Math.round(((p.x * ux + p.y * uy) / R) * 10)));
    if (now?.scores[areas[i]!.id] !== v || now.day !== today) store.setScore(today, areas[i]!.id, v);
    return i;
  }
  const held = useRef<number | null>(null);
  return (
    <div className="wheel">
      <Panel title="Tu equilibrio" icon={CircleDot} meta="desliza una barra o arrastra la rueda">
        <ul className="sliders">{areas.map((a) => { const v = now?.scores[a.id] ?? 0; return (
          <li key={a.id}><label htmlFor={`w-${a.id}`}>{a.name}</label><b>{v || '–'}</b>
            <span className="cells"><span aria-hidden>{Array.from({ length: 10 }, (_, i) => <i key={i} data-on={i < v} />)}</span>
              <input id={`w-${a.id}`} type="range" min={1} max={10} step={1} value={v || 1} aria-valuetext={v ? `${v} de 10` : 'sin calificar'} onChange={(e) => store.setScore(today, a.id, Number(e.target.value))} onPointerUp={(e) => { if (!v) store.setScore(today, a.id, Number(e.currentTarget.value)); }} /></span></li>); })}</ul>
        <div className="row"><button className="btn" onClick={() => setEdit(true)}><SlidersHorizontal size={16} />Cambiar áreas</button>
          {history.length > 0 && <label className="cmp"><span className="sr">Comparar con</span><select id="w-cmp" value={compare} onChange={(e) => setCompare(e.target.value)}><option value="">Comparar con…</option>{history.map((w) => <option key={w.day} value={w.day}>{formatDay(w.day, { day: 'numeric', month: 'long', year: 'numeric' })}</option>)}</select></label>}</div>
      </Panel>
      <Panel title="Rueda de la vida" icon={CircleDot} meta={avg ? `promedio ${formatNumber(avg)}` : undefined} className="radar">
        <svg ref={svg} viewBox="-160 -132 320 264" role="img" aria-label={`Rueda de la vida. ${areas.map((a) => `${a.name} ${now?.scores[a.id] ?? 'sin calificar'}`).join(', ')}`}
          onPointerDown={(e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); if (Math.hypot(p.x, p.y) > R + 12) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = drag(e, null); }}
          onPointerMove={(e) => { if (held.current !== null) drag(e, held.current); }} onPointerUp={() => { held.current = null; }} onPointerCancel={() => { held.current = null; }}>
          {[2, 4, 6, 8, 10].map((k) => <polygon key={k} points={areas.map((_, i) => at(i, k * 10).join()).join(' ')} className="web" />)}
          {areas.map((a, i) => { const [x, y] = at(i, R); return <line key={a.id} x2={x} y2={y} className="web" />; })}
          {old && <polygon points={poly(old.scores)} className="was" />}
          <polygon points={poly(now?.scores)} className="is" />
          {areas.map((a, i) => { const [x, y] = at(i, ((now?.scores[a.id] ?? 0) / 10) * R), [lx, ly] = at(i, R + 13); return <g key={a.id}><circle cx={x} cy={y} r="4.5" className="knob" data-low={a.id === low?.id} />
            <text x={lx} y={ly + 3} textAnchor={Math.abs(lx) < 12 ? 'middle' : lx > 0 ? 'start' : 'end'}>{a.name} {now?.scores[a.id] ?? ''}</text></g>; })}
        </svg>
        {low ? <div className="low"><p>La más baja ahora: <b>{low.name}</b>. Empieza por ahí.</p><button className="btn" onClick={() => editGoal(null, `Mejorar ${low.name.toLocaleLowerCase('es')}`)}>Crear una meta</button></div> : <p className="muted">Califica cada área del 1 al 10 para ver tu equilibrio.</p>}
        {now && <p className="mono">{now.day === today ? 'Evaluación de hoy' : `Última evaluación: ${formatDay(now.day, { day: 'numeric', month: 'long' })}`}{old && ' · la línea punteada es la anterior'}</p>}
      </Panel>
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
