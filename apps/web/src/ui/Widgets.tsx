'use client';
import { Plus, X } from 'lucide-react';
import { areaNames, DEFAULT_WIDGETS, shownWidgets, widgetHabit, WIDGETS } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';

/** Qué cuadros se pueden sumar al inicio. Los que esperan un hábito se quitan desde aquí, porque todavía no se ven. */
export function AddWidgets({ onClose }: { onClose: () => void }) {
  const { state, store, toast } = useUi(), list = state.widgets ?? DEFAULT_WIDGETS, set = store.setWidgets;
  const lacks = (id: string) => { const n = WIDGETS.find((w) => w.id === id)!.needs; return n && !widgetHabit(id, state.habits) ? `Aparecerá cuando tengas un hábito con cantidad en ${areaNames[n]}` : null; };
  const free = WIDGETS.filter((w) => !list.some((x) => x.id === w.id)), waiting = shownWidgets(list).filter((w) => lacks(w.id)), nameOf = (id: string) => WIDGETS.find((w) => w.id === id)!.name;
  return (
    <Sheet title="Agregar cuadros" onClose={onClose}>
      {free.length ? <ul className="places">{free.map((w) => <li key={w.id}><span className="place-name"><b>{w.name}</b><small>{lacks(w.id) ?? w.about}</small></span><button className="icon-btn" aria-label={`Agregar ${w.name}`} onClick={() => { set([...list, { id: w.id, size: w.size }]); toast(`${w.name} quedó al final de tu inicio`); }}><Plus size={20} strokeWidth={1.7} /></button></li>)}</ul> : <p className="muted">Ya tienes todos los cuadros en tu inicio.</p>}
      {waiting.length > 0 && <><h3 className="places-more">En espera</h3><ul className="places">{waiting.map((w) => <li key={w.id}><span className="place-name"><b>{nameOf(w.id)}</b><small>{lacks(w.id)}</small></span><button className="icon-btn" aria-label={`Quitar ${nameOf(w.id)}`} onClick={() => set(list.filter((y) => y.id !== w.id))}><X size={18} strokeWidth={1.7} /></button></li>)}</ul></>}
      {state.widgets && <button className="linkish" onClick={() => { set(undefined); toast('Volviste a la vista inicial', () => set(list)); onClose(); }}>Volver a la vista inicial</button>}
    </Sheet>
  );
}
