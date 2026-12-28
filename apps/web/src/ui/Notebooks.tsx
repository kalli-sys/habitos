'use client';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { PAGE_ICONS, PAPERS, paperNames, TEMPLATES, type Notebook } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';

/** Crear o cambiar un cuaderno. */
export function NotebookSheet({ notebook, onSaved, onClose }: { notebook: Notebook | null; onSaved?: (id: string) => void; onClose: () => void }) {
  const { store, toast } = useUi(), [n, setN] = useState<Notebook>(() => notebook ?? { id: crypto.randomUUID(), name: '', icon: '📝', updatedAt: '' }), [error, setError] = useState(''), [icons, setIcons] = useState(false);
  const set = (p: Partial<Notebook>) => { setN({ ...n, ...p }); setError(''); };
  function save() { try { store.saveNotebook(n); onSaved?.(n.id); onClose(); } catch (x) { setError((x as Error).message); } }
  function drop() { const old = store.getState(), had = new Set(old.entries.filter((e) => e.notebook === n.id).map((e) => e.id)); store.removeNotebook(n.id); onClose(); toast('Cuaderno eliminado. Sus entradas siguen en tu diario.', () => { store.saveNotebook(notebook!); const s = store.getState(); s.entries.filter((e) => had.has(e.id)).forEach((e) => store.saveEntry({ ...e, notebook: n.id })); }); }
  return (
    <Sheet title={notebook ? 'Cambiar cuaderno' : 'Nuevo cuaderno'} onClose={onClose}><form className="inset-stack notebook-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="notebook-name"><button type="button" aria-label="Cambiar icono" aria-expanded={icons} onClick={() => setIcons(!icons)}>{n.icon}</button><input id="n-name" aria-label="Nombre del cuaderno" value={n.name} maxLength={40} placeholder="Nombre" autoFocus={!notebook} onChange={(e) => set({ name: e.target.value })} /></div>
      {icons && <div className="emoji-grid">{PAGE_ICONS.map((i) => <button type="button" key={i} aria-label={i} aria-pressed={n.icon === i} onClick={() => { set({ icon: i }); setIcons(false); }}>{i}</button>)}</div>}
      <label className="field">Sus entradas empiezan con<select id="n-start" value={n.template ?? ''} onChange={(e) => set({ template: e.target.value || undefined })}><option value="">Una página en blanco</option>{TEMPLATES.map((t) => <option key={t.name}>{t.name}</option>)}</select></label>
      <label className="field">Papel para escribir a mano<select id="n-paper" value={n.paper ?? 'dots'} onChange={(e) => set({ paper: e.target.value as Notebook['paper'] })}>{PAPERS.map((p) => <option key={p} value={p}>{paperNames[p]}</option>)}</select></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn accent">Guardar</button>
      {notebook && <div className="inset"><button type="button" className="bad" onClick={drop}><Trash2 size={20} strokeWidth={1.6} aria-hidden /><b>Eliminar cuaderno</b></button></div>}
    </form></Sheet>
  );
}
