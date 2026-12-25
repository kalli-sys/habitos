'use client';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { pageButtons, pageCount, pageOf, pageText } from '@habitos/core';

/** Recuerda la hoja mientras la lista no está en pantalla. */
export interface Spot { key: string; n: number }

/**
 * Una lista dividida en hojas. Con una sola hoja no agrega nada.
 * `filter` identifica el filtro activo: al cambiar, vuelve a la primera hoja.
 * `follow` pasa a la última cuando se agrega un elemento al final.
 */
export function Pages<T>({ items, label, filter = '', spot, follow, children }: { items: readonly T[]; label: string; filter?: string; spot?: Spot; follow?: boolean; children: (shown: T[], from: number) => ReactNode }) {
  const [at, setAt] = useState<Spot>(() => ({ key: filter, n: spot?.key === filter ? spot.n : 0 })), [size, setSize] = useState(items.length), box = useRef<HTMLDivElement>(null), moved = useRef(false);
  if (size !== items.length) { setSize(items.length); if (follow && items.length > size) setAt({ key: filter, n: pageCount(items.length) - 1 }); }
  const { n, count, from, shown } = pageOf(items, at.key === filter ? at.n : 0);
  const go = (to: number) => { moved.current = true; const next = { key: filter, n: to }; if (spot) Object.assign(spot, next); setAt(next); };
  useLayoutEffect(() => { if (moved.current) { moved.current = false; box.current?.firstElementChild?.scrollIntoView({ block: 'start' }); } }, [n]);
  if (count === 1) return <>{children(shown, from)}</>;
  return (
    <div className="pages" ref={box}>{children(shown, from)}
      <nav className="pager" aria-label={`Hojas de ${label}`}><div>
        <button type="button" className="icon-btn" aria-label="Hoja anterior" disabled={!n} onClick={() => go(n - 1)}><ChevronLeft size={19} strokeWidth={1.7} /></button>
        {pageButtons(n, count).map((p, i) => p === null ? <span key={`s${i}`} aria-hidden>…</span> : <button type="button" key={p} aria-label={`Hoja ${p + 1} de ${count}`} aria-current={p === n ? 'page' : undefined} onClick={() => go(p)}>{p + 1}</button>)}
        <button type="button" className="icon-btn" aria-label="Hoja siguiente" disabled={n === count - 1} onClick={() => go(n + 1)}><ChevronRight size={19} strokeWidth={1.7} /></button></div>
        <small role="status">{pageText(from, shown.length, items.length)}</small></nav></div>
  );
}
