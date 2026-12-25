'use client';
import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, LayoutGrid, Plus, X } from 'lucide-react';
import { DEFAULT_WIDGETS, moveItem, areaNames, sizeNames, widgetHabit, WIDGETS, type WidgetSize } from '@habitos/core';
import { useUi } from './context';
import { Panel } from './panels';

export function Widgets() {
  const { state, store, toast } = useUi();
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
  return (
    <div className="wheel">
      <Panel title="En tu inicio" icon={LayoutGrid} meta={`${list.length} widgets`}>
        <ul className="places" ref={box}>{list.map((w, i) => { const x = info(w.id); return (
          <li key={w.id} data-held={held === w.id}>
            <span className="grip" aria-hidden onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(w.id); }} onPointerMove={drag} onPointerUp={() => setHeld(null)} onPointerCancel={() => setHeld(null)}><GripVertical size={18} /></span>
            <span className="place-name"><b>{x.name}</b><small>{lacks(w.id) ?? x.about}</small></span>
            <span className="sizes" role="group" aria-label={`Tamaño de ${x.name}`}>{(['s', 'm', 'l'] as WidgetSize[]).map((s) => <button key={s} aria-pressed={w.size === s} aria-label={sizeNames[s]} title={sizeNames[s]} onClick={() => set(list.map((y) => (y.id === w.id ? { ...y, size: s } : y)))}><i data-size={s} /></button>)}</span>
            <span className="place-act"><button className="icon-btn" aria-label={`Subir ${x.name}`} disabled={!i} onClick={() => set(moveItem(list, i, i - 1))}><ArrowUp size={17} /></button><button className="icon-btn" aria-label={`Bajar ${x.name}`} disabled={i === list.length - 1} onClick={() => set(moveItem(list, i, i + 1))}><ArrowDown size={17} /></button>
              <button className="icon-btn" aria-label={`Quitar ${x.name}`} onClick={() => { const before = state.widgets; set(list.filter((y) => y.id !== w.id)); toast(`${x.name} quitado del inicio`, () => set(before)); }}><X size={17} /></button></span>
          </li>); })}</ul>
        {!list.length && <p className="muted">Tu inicio está vacío. Agrega un widget de la lista.</p>}
      </Panel>
      <div className="stack start">
        <Panel title="Disponibles" icon={Plus}>{free.length ? <ul className="places">{free.map((w) => <li key={w.id}><span className="place-name"><b>{w.name}</b><small>{lacks(w.id) ?? w.about}</small></span><button className="round lit" aria-label={`Agregar ${w.name}`} onClick={() => { set([...list, { id: w.id, size: w.size }]); toast(`${w.name} agregado al inicio`); }}><Plus size={18} /></button></li>)}</ul> : <p className="muted">Ya tienes todos en tu inicio.</p>}</Panel>
        <p className="muted">El tamaño se nota en iPad y computadora. En el teléfono cada widget ocupa todo el ancho.</p>
        {state.widgets && <button className="btn" onClick={() => { const before = state.widgets; set(undefined); toast('Inicio restablecido', () => set(before)); }}>Volver a la distribución inicial</button>}
      </div>
    </div>
  );
}
