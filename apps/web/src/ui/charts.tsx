'use client';
import { useEffect, useRef, useState } from 'react';
import {
  addDays, dayColumns, dayIntensity, formatDay, statusNames, statusOn, weekStart, weekday,
  type DayStatus, type Habit, type LogIndex,
  progressOn,
} from '@habitos/core';

/** Anillo de avance con la cifra al centro. */
export function PctRing({ value, size = 104, width = 4, children }: { value: number; size?: number; width?: number; children?: React.ReactNode }) {
  const r = 50 - width / 2 - 1;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--track)" strokeWidth={width} />
        <circle className="arc" cx="50" cy="50" r={r} fill="none" stroke="var(--glow)" strokeWidth={width} strokeLinecap="round" pathLength={100}
          strokeDasharray={`${Math.min(1, value) * 100} 100`} opacity={value > 0 ? 1 : 0} transform="rotate(-90 50 50)" />
      </svg>
      <div className="ring-text">{children}</div>
    </div>
  );
}

/** Gráfica de puntos: una columna por día y un punto por hábito. Tocar una columna elige el día. */
export function DotChart({ habits, idx, today, day, onPick }: { habits: Habit[]; idx: LogIndex; today: string; day: string; onPick: (d: string) => void }) {
  const cols = dayColumns(habits, idx, addDays(today, -20), addDays(today, 7), today), top = Math.max(1, ...cols.map((c) => c.due)), rows = Math.min(10, Math.max(5, top)), each = Math.max(1, top / 10);
  return (
    <div className="dotchart" role="group" aria-label="Elegir día">{cols.map((c, i) => {
      const done = c.done ? Math.max(1, Math.round(c.done / each)) : 0, due = Math.max(done, Math.round(c.due / each)), on = c.day === day, label = c.day === today ? 'Hoy' : formatDay(c.day, { weekday: 'short', day: 'numeric' }).replace(/[.,]/g, '');
      return <button key={c.day} data-far={i < 9 || i > 23 || undefined} data-side={i > 24 ? 'end' : undefined} aria-pressed={on} disabled={c.ahead} onClick={() => onPick(c.day)} aria-label={`${c.day === today ? 'Hoy, ' : ''}${formatDay(c.day)}, ${c.ahead ? `${c.due} programados` : `${c.done} de ${c.due}`}`}>
        {on && <em aria-hidden>{label}</em>}<span aria-hidden>{Array.from({ length: rows }, (_, k) => <i key={k} data-d={k < done ? 'done' : k < due ? (c.ahead || c.day === today ? 'next' : 'left') : undefined} />)}</span><small aria-hidden>{(i - 20) % 3 === 0 ? Number(c.day.slice(8)) : ''}</small></button>;
    })}</div>
  );
}

/** Los últimos siete días en una línea: cada tramo se llena según lo que se cumplió y el último es el día elegido. */
export function Week({ h, idx, today }: { h: Habit; idx: LogIndex; today: string }) {
  return <span className="week-line" aria-hidden>{Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d, i) => { const st = statusOn(h, idx, d, today), p = st === 'completed' ? 1 : progressOn(h, idx, d); return <i key={i} data-s={st} data-today={i === 6 || undefined}><b style={{ '--p': p } as React.CSSProperties} /></i>; })}</span>;
}
/** Corona de rayitas que se llena con el avance. */
export const Dial = ({ pct }: { pct: number }) => <svg className="dial" viewBox="0 0 160 160" aria-hidden>{Array.from({ length: 60 }, (_, i) => <line key={i} x1="80" y1="3" x2="80" y2="13" transform={`rotate(${i * 6} 80 80)`} data-on={(i + 0.5) / 60 <= pct / 100} style={{ transitionDelay: `${i * 9}ms` }} />)}</svg>;

/** Medio reloj de rayitas, de cero a doce horas. */
export function Gauge({ value, children }: { value: number; children?: React.ReactNode }) {
  return (
    <div className="gauge"><svg viewBox="0 0 200 108" aria-hidden>{Array.from({ length: 49 }, (_, i) => <line key={i} x1="8" x2={i % 4 ? 20 : 25} y1="100" y2="100" data-on={i / 4 <= value && value > 0} transform={`rotate(${(i / 48) * 180} 100 100)`} />)}</svg><div>{children}</div></div>
  );
}

/** Semana en curso, de lunes a domingo; hoy va dentro de un aro. */
export function WeekDots({ h, idx, today }: { h: Habit; idx: LogIndex; today: string }) {
  const first = weekStart(today);
  return (
    <span className="dots" aria-hidden>{Array.from({ length: 7 }, (_, i) => addDays(first, i)).map((d) =>
      <i key={d} data-s={statusOn(h, idx, d, today)} data-today={d === today} />)}</span>
  );
}

/** Estado de un día. La forma lo distingue, no solo el color. */
export function DayMark({ status, size = 14 }: { status: DayStatus; size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 16 16" aria-hidden>
      {status === 'completed' && <circle cx="8" cy="8" r="7" fill="currentColor" />}
      {status === 'partial' && <><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M8 1.8a6.2 6.2 0 0 0 0 12.4z" fill="currentColor" /></>}
      {status === 'pending' && <circle cx="8" cy="8" r="6.2" fill="none" stroke="var(--ink3)" strokeWidth="1.6" />}
      {status === 'missed' && <path d="M5 5l6 6M11 5l-6 6" stroke="var(--ink3)" strokeWidth="1.8" strokeLinecap="round" />}
      {status === 'paused' && <path d="M6 5v6M10 5v6" stroke="var(--ink3)" strokeWidth="1.8" strokeLinecap="round" />}
      {status === 'rest' && <path d="M5 8h6" stroke="var(--ink3)" strokeWidth="1.8" strokeLinecap="round" />}
    </svg>
  );
}

export function StatusKey({ only }: { only: DayStatus[] }) {
  return <ul className="key" style={{ color: 'var(--ink2)' }}>{only.map((s) => <li key={s}><DayMark status={s} />{statusNames[s]}</li>)}</ul>;
}

const WEEKS = 53;
/** Últimos doce meses. Tocar un día muestra su detalle; con el teclado se avanza día por día. */
export function YearMap({ habits, idx, today, onPick }: { habits: Habit[]; idx: LogIndex; today: string; onPick?: (day: string) => void }) {
  const [sel, setSel] = useState(today);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollLeft = box.current.scrollWidth; }, []);
  const first = addDays(weekStart(today), -(WEEKS - 1) * 7);
  const cell = 15;
  const cells = [], months = [];
  let lastMonth = '';
  for (let w = 0; w < WEEKS; w++) {
    const monday = addDays(first, w * 7);
    const m = monday.slice(0, 7);
    if (m !== lastMonth) {
      if (w === 0 ? weekday(`${m}-01`) >= 0 && monday.slice(8) <= '14' : true) months.push(<text key={m} x={w * cell} y="10">{formatDay(monday, { month: 'short' })}</text>);
      lastMonth = m;
    }
    for (let d = 0; d < 7; d++) {
      const day = addDays(monday, d);
      if (day > today) break;
      const v = dayIntensity(habits, idx, day, today);
      const level = !v ? 0 : Math.max(1, Math.ceil(v * 4));
      cells.push(<rect key={day} data-day={day} className={`lv${level}`} x={w * cell} y={18 + d * cell} width="12" height="12" rx="3.5" aria-hidden />);
      if (day === sel) cells.push(<rect key="sel" className="sel" x={w * cell - 1.5} y={16.5 + d * cell} width="15" height="15" rx="5" />);
    }
  }
  const v = dayIntensity(habits, idx, sel, today);
  const done = habits.filter((h) => statusOn(h, idx, sel, today) === 'completed').length;
  const text = v === null ? 'nada programado' : `${done} ${done === 1 ? 'hábito completado' : 'hábitos completados'} (${Math.round(v * 100)}%)`;
  const move = (n: number) => setSel((s) => { const d = addDays(s, n); return d > today || d < first ? s : d; });
  return (
    <div className="yearmap">
      <div className="scroll" ref={box} tabIndex={0} role="slider" aria-label="Mapa de constancia, últimos doce meses" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={Math.round((v ?? 0) * 100)} aria-valuetext={`${formatDay(sel)}: ${text}`}
        onKeyDown={(e) => {
          const n = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
          if (n) { e.preventDefault(); move(n); } else if (e.key === 'Enter') onPick?.(sel);
        }}>
        <svg viewBox={`-2 0 ${WEEKS * cell + 1} ${20 + 7 * cell}`} onClick={(e) => { const d = (e.target as SVGElement).dataset?.day; if (d) { setSel(d); onPick?.(d); } }}
          onPointerMove={(e) => { const d = (e.target as SVGElement).dataset?.day; if (d && e.pointerType === 'mouse') setSel(d); }}>
          {months}{cells}
        </svg>
      </div>
      <div className="map-foot">
        <span><b>{formatDay(sel, { day: 'numeric', month: 'long', year: 'numeric' })}</b> {text}</span>
        <span className="scale">Menor actividad <i className="lv0" /><i className="lv1" /><i className="lv2" /><i className="lv3" /><i className="lv4" /> Mayor actividad</span>
      </div>
    </div>
  );
}
