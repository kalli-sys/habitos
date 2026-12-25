'use client';
import { useRef, useState } from 'react';
import { GripVertical, Plus, X } from 'lucide-react';
import { DEFAULT_WIDGETS, moveItem, areaNames, sizeNames, widgetHabit, WIDGETS, type WidgetSize } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';

/** Qué se ve en el inicio y en qué orden. Cada cambio se guarda al momento. */
export function EditView({ onClose }: { onClose: () => void }) {
  const { state, store } = useUi();
  const list = (state.widgets ?? DEFAULT_WIDGETS).filter((w) => WIDGETS.some((x) => x.id === w.id));
  const set = store.setWidgets;
  const [held, setHeld] = useState<string | null>(null);
  const box = useRef<HTMLUListElement>(null);
  const info = (id: string) => WIDGETS.find((w) => w.id === id)!;
  const lacks = (id: string) => { const n = info(id).needs; return n && !widgetHabit(id, state.habits) ? `Aparecerá cuando tengas un hábito con cantidad en ${areaNames[n]}` : null; };
  const free = WIDGETS.filter((w) => !list.some((x) => x.id === w.id));
  function drag(e: React.PointerEvent) {
    if (!held || !box.current) return;
    const over = [...box.current.children].findIndex((c) => { const r = c.getBoundingClientRect(); return e.clientY >= r.top && e.clientY <= r.bottom; });
    const from = list.findIndex((w) => w.id === held);
    // Solo cambia al pasar la mitad del vecino: evita que dos tarjetas se alternen sin parar.
    if (over < 0 || over === from) return;
    const r = box.current.children[over]!.getBoundingClientRect(), mid = r.top + r.height / 2;
    if (over > from ? e.clientY > mid : e.clientY < mid) set(moveItem(list, from, over));
  }
  const nudge = (e: React.KeyboardEvent, i: number) => { const to = { ArrowUp: i - 1, ArrowDown: i + 1 }[e.key]; if (to === undefined) return; e.preventDefault(); set(moveItem(list, i, to)); };
  return (
    <Sheet title="Editar vista" onClose={onClose}>
      <ul className="places" ref={box}>{list.map((w, i) => { const x = info(w.id); return (
        <li key={w.id} data-held={held === w.id}>
          <button className="grip" aria-label={`Mover ${x.name}. Usa las flechas arriba y abajo`} onKeyDown={(e) => nudge(e, i)} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(w.id); }} onPointerMove={drag} onPointerUp={() => setHeld(null)} onPointerCancel={() => setHeld(null)}><GripVertical size={18} /></button>
          <span className="place-name"><b>{x.name}</b>{lacks(w.id) && <small>{lacks(w.id)}</small>}</span>
          <span className="sizes" role="group" aria-label={`Tamaño de ${x.name}`}>{(['s', 'm', 'l'] as WidgetSize[]).map((s) => <button key={s} aria-pressed={w.size === s} aria-label={sizeNames[s]} title={sizeNames[s]} onClick={() => set(list.map((y) => (y.id === w.id ? { ...y, size: s } : y)))}><i data-size={s} /></button>)}</span>
          <button className="icon-btn" aria-label={`Quitar ${x.name}`} onClick={() => set(list.filter((y) => y.id !== w.id))}><X size={18} strokeWidth={1.7} /></button>
        </li>); })}</ul>
      {!list.length && <p className="muted">Tu inicio está vacío. Agrega algo de la lista.</p>}
      {free.length > 0 && <><h3 className="places-more">Agregar</h3>
        <ul className="places">{free.map((w) => <li key={w.id}><span className="place-name"><b>{w.name}</b><small>{lacks(w.id) ?? w.about}</small></span><button className="icon-btn" aria-label={`Agregar ${w.name}`} onClick={() => set([...list, { id: w.id, size: w.size }])}><Plus size={20} strokeWidth={1.7} /></button></li>)}</ul></>}
      {state.widgets && <button className="linkish" onClick={() => set(undefined)}>Volver a la vista inicial</button>}
    </Sheet>
  );
}
