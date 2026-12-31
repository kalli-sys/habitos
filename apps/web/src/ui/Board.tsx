'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Plus, SlidersHorizontal, X } from 'lucide-react';
import { BOARD_HEIGHT, BOARD_TWO, canHalve, colsOf, dropOrder, orderBoard, packBoard, resizeTo, spanAt, spanWidth, WIDGETS, type Piece, type WidgetPlace } from '@habitos/core';
import { useUi } from './context';
import { AddWidgets } from './Widgets';

interface Tile { place: WidgetPlace; node: ReactNode }
/** Lo que se está moviendo: posición de su esquina superior dentro del tablero y punto por donde se tomó. */
interface Held { id: string; x: number; y: number; dx: number; dy: number }
const nameOf = (id: string) => WIDGETS.find((w) => w.id === id)?.name ?? '', useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const same = (a: Record<string, number>, b: Record<string, number>) => Object.keys(b).every((k) => Math.abs((a[k] ?? -9) - b[k]!) < 1) && Object.keys(a).length === Object.keys(b).length;

/** Los cuadros de Inicio. Al editar se arrastran, los demás se apartan y encajan; la esquina cambia su tamaño. */
export function Board({ all, tiles }: { all: WidgetPlace[]; tiles: Tile[] }) {
  const { state, store, toast } = useUi(), box = useRef<HTMLDivElement>(null), els = useRef(new Map<string, HTMLDivElement>());
  const [width, setWidth] = useState(0), [heights, setHeights] = useState<Record<string, number>>({}), [ready, setReady] = useState(false), [editing, setEditing] = useState(false), [adding, setAdding] = useState(false), [said, setSaid] = useState('');
  const [order, setOrder] = useState<string[] | null>(null), [held, setHeld] = useState<Held | null>(null), [sizing, setSizing] = useState<WidgetPlace | null>(null), before = useRef<WidgetPlace[] | undefined>(undefined);
  const gap = width < BOARD_TWO ? 14 : 18, tall = width >= BOARD_TWO, by = new Map(tiles.map((t) => [t.place.id, t]));
  const placeOf = (id: string) => (sizing?.id === id ? sizing : by.get(id)!.place), ids = [...(order ?? []).filter((id) => by.has(id)), ...tiles.map((t) => t.place.id).filter((id) => !order?.includes(id))];
  const pieces: Piece[] = ids.map((id) => ({ id, span: spanAt(placeOf(id), width), h: (tall && placeOf(id).height) || heights[id] || 0 })), { slots, height } = packBoard(pieces, width, gap), slotOf = new Map(slots.map((s) => [s.id, s]));
  // Los oyentes de la ventana leen siempre lo último que se dibujó.
  const live = useRef({ pieces, width, gap, ids, all }); useLayout(() => { live.current = { pieces, width, gap, ids, all }; });

  /** Alto propio de cada cuadro, sin contar el que haya elegido la persona. */
  const measure = useCallback(() => {
    if (!box.current) return; setWidth(box.current.clientWidth); const next: Record<string, number> = {};
    for (const [id, el] of els.current) { const set = el.style.height; if (set) el.style.height = ''; next[id] = el.offsetHeight; if (set) el.style.height = set; }
    setHeights((old) => (same(old, next) ? old : next));
  }, []);
  useLayout(measure);
  useEffect(() => { const o = new ResizeObserver(measure); o.observe(box.current!); els.current.forEach((el) => o.observe(el.firstElementChild!)); return () => o.disconnect(); }, [measure, tiles.length]);
  useEffect(() => { const t = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true))); return () => cancelAnimationFrame(t); }, []);

  const save = (next: WidgetPlace[]) => store.setWidgets(next);
  function start() { before.current = state.widgets; setEditing(true); }
  const finish = useCallback(() => { const old = before.current; setEditing(false); if (store.getState().widgets !== old) toast('Tu inicio quedó guardado', () => store.setWidgets(old)); }, [store, toast]);
  useEffect(() => { if (!editing || adding) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) finish(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [editing, adding, finish]);

  /** Sigue el puntero hasta soltarlo. Cerca de la orilla, la página avanza sola. */
  function follow(e: React.PointerEvent, move: (x: number, y: number) => void, end: (kept: boolean) => void) {
    const id = e.pointerId; let x = e.clientX, y = e.clientY, frame = 0, dead = false;
    const place = () => { const r = box.current!.getBoundingClientRect(); move(x - r.left, y - r.top); };
    const tick = () => { const low = innerHeight - 130, by = y < 80 ? y - 80 : y > low ? y - low : 0; if (by) { scrollBy(0, by / 7); place(); } frame = requestAnimationFrame(tick); };
    const on = (n: PointerEvent) => { if (n.pointerId === id) { x = n.clientX; y = n.clientY; place(); } }, still = (n: TouchEvent) => n.preventDefault();
    const stop = (kept: boolean) => { if (dead) return; dead = true; cancelAnimationFrame(frame); removeEventListener('pointermove', on); removeEventListener('pointerup', up); removeEventListener('pointercancel', off); removeEventListener('touchmove', still); removeEventListener('keydown', esc, true); end(kept); };
    const up = (n: PointerEvent) => { if (n.pointerId === id) stop(true); }, off = (n: PointerEvent) => { if (n.pointerId === id) stop(false); }, esc = (n: KeyboardEvent) => { if (n.key === 'Escape') { n.stopPropagation(); stop(false); } };
    addEventListener('pointermove', on); addEventListener('pointerup', up); addEventListener('pointercancel', off); addEventListener('touchmove', still, { passive: false }); addEventListener('keydown', esc, true); frame = requestAnimationFrame(tick);
  }
  function lift(e: React.PointerEvent, id: string) {
    const r = box.current!.getBoundingClientRect(), s = slotOf.get(id)!, dx = e.clientX - r.left - s.x, dy = e.clientY - r.top - s.y; let now: string[] = ids;
    setHeld({ id, x: s.x, y: s.y, dx, dy }); setOrder(ids); try { navigator.vibrate?.(10); } catch { /* sin vibración */ }
    follow(e, (x, y) => { const at = { x: x - dx, y: y - dy }, l = live.current; setHeld({ id, ...at, dx, dy }); now = dropOrder(l.pieces, id, at, l.width, l.gap); setOrder((o) => (o && o.join() === now.join() ? o : now)); },
      (kept) => { setHeld(null); setOrder(null); if (kept && now.join() !== ids.join()) { save(orderBoard(live.current.all, now)); setSaid(`${nameOf(id)}, lugar ${now.indexOf(id) + 1} de ${now.length}`); } });
  }
  /** Con el ratón se toma al momento. Con el dedo hay que sostener un instante, para poder seguir recorriendo la página. */
  function press(e: React.PointerEvent, id: string) {
    if (e.button) return; if (e.pointerType === 'mouse') { lift(e, id); return; }
    const x = e.clientX, y = e.clientY, pid = e.pointerId, keep = { ...e, clientX: x, clientY: y, pointerId: pid } as React.PointerEvent;
    const clear = () => { clearTimeout(t); removeEventListener('pointermove', far); removeEventListener('pointerup', clear); removeEventListener('pointercancel', clear); }, far = (n: PointerEvent) => { if (Math.hypot(n.clientX - x, n.clientY - y) > 9) clear(); };
    const t = setTimeout(() => { clear(); lift(keep, id); }, 170); addEventListener('pointermove', far); addEventListener('pointerup', clear); addEventListener('pointercancel', clear);
  }
  function stretch(e: React.PointerEvent, id: string) {
    if (e.button) return; e.stopPropagation(); const r = box.current!.getBoundingClientRect(), s = slotOf.get(id)!, p = by.get(id)!.place, w0 = e.clientX - r.left - s.x - s.w, h0 = e.clientY - r.top - s.y - s.h; let next = p;
    setOrder(ids); setSizing(p);
    follow(e, (x, y) => {
      const l = live.current, at = packBoard(l.pieces, l.width, l.gap).slots.find((q) => q.id === id)!; next = resizeTo(p, x - w0 - at.x, l.width, l.gap);
      if (tall) { const own = els.current.get(id)?.dataset.own, h = Math.round(Math.max(BOARD_HEIGHT.min, Math.min(BOARD_HEIGHT.max, y - h0 - at.y))); next = { ...next, height: Math.abs(h - Number(own)) < 18 ? undefined : h }; }
      setSizing(next);
    }, (kept) => { setSizing(null); setOrder(null); if (kept) resize(p, next); });
  }
  function resize(p: WidgetPlace, next: WidgetPlace) { if (next === p) return; save(live.current.all.map((w) => (w.id === p.id ? next : w))); setSaid(`${nameOf(p.id)}, ${sizeText(next)}`); }
  const sizeText = (p: WidgetPlace) => (width < BOARD_TWO ? (p.half ? 'medio ancho' : 'ancho completo') : `${spanAt(p, width)} de 12 columnas${p.height ? `, ${p.height} píxeles de alto` : ''}`);
  function nudge(e: React.KeyboardEvent, id: string) {
    const d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault();
    const i = ids.indexOf(id), to = i + d; if (to < 0 || to >= ids.length) return; const next = ids.filter((x) => x !== id); next.splice(to, 0, id); save(orderBoard(all, next)); setSaid(`${nameOf(id)}, lugar ${to + 1} de ${ids.length}`);
  }
  function scale(e: React.KeyboardEvent, id: string) {
    const p = by.get(id)!.place, side = { ArrowLeft: -1, ArrowRight: 1 }[e.key], up = { ArrowUp: -40, ArrowDown: 40 }[e.key]; if (!side && !up) return; e.preventDefault();
    if (side) { const step = width >= 880 ? 1 : 6; resize(p, resizeTo(p, spanWidth(Math.max(1, spanAt(p, width) + side * step), width, gap), width, gap)); }
    else if (tall) { const h = Math.max(BOARD_HEIGHT.min, Math.min(BOARD_HEIGHT.max, (p.height ?? heights[id] ?? 200) + up!)); resize(p, { ...p, height: Math.abs(h - (heights[id] ?? 0)) < 18 ? undefined : h }); }
  }
  const active = held?.id ?? sizing?.id, spot = active ? slotOf.get(active) : undefined;
  return (
    <>
      <div className="board-free" ref={box} data-editing={editing} data-ready={ready} data-busy={Boolean(active)} style={{ height: width ? height : undefined }}>
        {editing && active && <div className="board-cols" aria-hidden>{Array.from({ length: width >= 880 ? 12 : 2 }, (_, i) => <i key={i} />)}</div>}
        {spot && <div className="board-spot" aria-hidden style={{ width: spot.w, height: spot.h, transform: `translate(${spot.x}px,${spot.y}px)` }} />}
        {tiles.map(({ place, node }) => { const id = place.id, p = placeOf(id), s = slotOf.get(id)!, up = held?.id === id, name = nameOf(id), fixed = tall && p.height; return (
          <div key={id} className="sq" ref={(el) => { if (el) els.current.set(id, el); else els.current.delete(id); }} data-own={heights[id]} data-held={up} data-sizing={sizing?.id === id} data-slim={s.w < 250} style={{ width: width ? s.w : undefined, height: fixed || undefined, transform: `translate(${up ? held.x : s.x}px,${up ? held.y : s.y}px)` }}>
            <div className="sq-in" inert={editing}>{node}</div>
            {editing && <>
              <button className="sq-grip" aria-label={`Mover ${name}. Usa las flechas`} onPointerDown={(e) => press(e, id)} onKeyDown={(e) => nudge(e, id)} onContextMenu={(e) => e.preventDefault()} />
              <button className="sq-out" aria-label={`Quitar ${name}`} onClick={() => save(all.filter((w) => w.id !== id))}><X size={16} strokeWidth={2.2} /></button>
              {(tall || canHalve(id)) && <button className="sq-corner" aria-label={`Tamaño de ${name}: ${sizeText(p)}. Usa las flechas`} onPointerDown={(e) => stretch(e, id)} onKeyDown={(e) => scale(e, id)}><svg viewBox="0 0 20 20" aria-hidden><path d="M17 6v5a6 6 0 0 1-6 6H6" /></svg></button>}
              {sizing?.id === id && <span className="sq-size" aria-hidden>{width < BOARD_TWO ? (p.half ? '½' : '1/1') : `${width >= 880 ? colsOf(p) : spanAt(p, width)} / 12`}</span>}</>}
          </div>); })}
      </div>
      {!tiles.length && <p className="muted">Tu inicio está vacío. Agrega lo que quieras ver.</p>}
      <span className="sr" role="status">{said}</span>
      {editing ? <div className="board-bar"><p>{tall ? 'Arrastra los cuadros. Jala la esquina para cambiar su tamaño.' : 'Sostén un cuadro y arrástralo. La esquina cambia su tamaño.'}</p><button className="btn" onClick={() => setAdding(true)}><Plus size={17} />Agregar</button><button className="btn accent" onClick={finish}><Check size={17} />Listo</button></div>
        : <button className="btn edit-view" onClick={start}><SlidersHorizontal size={16} strokeWidth={1.7} />Editar vista</button>}
      {adding && <AddWidgets onClose={() => setAdding(false)} />}
    </>
  );
}
