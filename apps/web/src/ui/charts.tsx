'use client';
import { useEffect, useRef, useState } from 'react';
import {
  addDays, dayIntensity, formatDay, progressOn, statusNames, statusOn, weekStart, weekday,
  type AreaId, type DayStatus, type Habit, type LogIndex,
} from '@habitos/core';

export const areaVar = (a: AreaId) => `var(--a-${a})`;

/** Anillo del día: un segmento por hábito, con el color de su categoría. */
export function DayRing({ habits, idx, day, size = 240, children }: { habits: Habit[]; idx: LogIndex; day: string; size?: number; children?: React.ReactNode }) {
  const r = 86, c = 2 * Math.PI * r, n = Math.max(habits.length, 1);
  const gap = n === 1 ? 0 : 22, len = c / n - gap;
  return (
    <div className="ring" style={{ width: size }}>
      <svg viewBox="0 0 200 200" aria-hidden>
        <g fill="none" strokeWidth="13" strokeLinecap="round" transform="rotate(-90 100 100)">
          {habits.length === 0 && <circle cx="100" cy="100" r={r} stroke="var(--track)" />}
          {habits.map((h, i) => {
            const p = progressOn(h, idx, day);
            const at = { strokeDashoffset: -(i * (c / n) + gap / 2) };
            return (
              <g key={h.id}>
                <circle cx="100" cy="100" r={r} stroke="var(--track)" strokeDasharray={`${len} ${c}`} style={at} />
                <circle className="seg" cx="100" cy="100" r={r} stroke={areaVar(h.area)} style={{ ...at, strokeDasharray: `${len * p} ${c}`, opacity: p ? 1 : 0, color: areaVar(h.area) }} />
              </g>
            );
          })}
        </g>
      </svg>
      <div className="ring-text">{children}</div>
    </div>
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
export function YearMap({ habits, idx, today, area = 'habits', onPick }: { habits: Habit[]; idx: LogIndex; today: string; area?: AreaId; onPick?: (day: string) => void }) {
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
    <div className="yearmap" style={{ '--map': areaVar(area) } as React.CSSProperties}>
      <div className="scroll" ref={box} tabIndex={0} role="slider" aria-label="Mapa de constancia, últimos doce meses" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={Math.round((v ?? 0) * 100)} aria-valuetext={`${formatDay(sel)}: ${text}`}
        onKeyDown={(e) => {
          const n = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
          if (n) { e.preventDefault(); move(n); } else if (e.key === 'Enter') onPick?.(sel);
        }}>
        <svg width={WEEKS * cell} height={18 + 7 * cell} onClick={(e) => { const d = (e.target as SVGElement).dataset?.day; if (d) { setSel(d); onPick?.(d); } }}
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
