'use client';
import { useRef, useState } from 'react';
import { ImagePlus, KeyRound, Lock, Trash2, X } from 'lucide-react';
import { BOOK_COLORS, PAGE_ICONS, PAPERS, paperNames, TEMPLATES, type Notebook } from '@habitos/core';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { importPhoto, usePhoto } from './photos';
import { PinCreate } from './Pin';

/** La portada del cuaderno: su foto o su color. */
export function BookCover({ n, children }: { n: Notebook; children?: React.ReactNode }) {
  const url = usePhoto(n.cover);
  return <div className="book-cover" style={{ '--book': n.color ?? BOOK_COLORS[0]!.hex } as React.CSSProperties} data-photo={Boolean(url)}>{url && <span aria-hidden style={{ backgroundImage: `url("${url}")` }} />}<div><span className="page-icon" aria-hidden>{n.icon}</span><b className="serif">{n.name || 'Nuevo cuaderno'}</b></div>{children}</div>;
}
/** Crear o cambiar un cuaderno. */
export function NotebookSheet({ notebook, onSaved, onClose }: { notebook: Notebook | null; onSaved?: (id: string) => void; onClose: () => void }) {
  const { store, state, toast } = useUi(), [n, setN] = useState<Notebook>(() => notebook ?? { id: crypto.randomUUID(), name: '', icon: '📝', color: BOOK_COLORS[state.notebooks.length % BOOK_COLORS.length]!.hex, updatedAt: '' }), [error, setError] = useState(''), [icons, setIcons] = useState(false), [pin, setPin] = useState<'' | 'save' | 'change'>(''), pick = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Notebook>) => { setN({ ...n, ...p }); setError(''); };
  function save() { try { store.saveNotebook(n); onSaved?.(n.id); onClose(); } catch (x) { setError((x as Error).message); setPin(''); } }
  const submit = () => { if (n.hidden && !state.settings.lock && n.name.trim()) setPin('save'); else save(); };
  function drop() { const old = store.getState(), had = new Set(old.entries.filter((e) => e.notebook === n.id).map((e) => e.id)); store.removeNotebook(n.id); onClose(); toast(notebook?.hidden ? 'Cuaderno eliminado. Sus entradas ya no son privadas.' : 'Cuaderno eliminado. Sus entradas siguen en tu diario.', () => { store.saveNotebook(notebook!); const s = store.getState(); s.entries.filter((e) => had.has(e.id)).forEach((e) => store.saveEntry({ ...e, notebook: n.id })); }); }
  return (
    <Sheet title={pin ? 'PIN' : notebook ? 'Cambiar cuaderno' : 'Nuevo cuaderno'} onClose={onClose}>{pin ? <PinCreate onDone={() => { if (pin === 'save') save(); else { setPin(''); toast('PIN cambiado'); } }} /> : <form className="inset-stack notebook-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <BookCover n={n} />
      <div className="notebook-name"><button type="button" aria-label="Cambiar icono" aria-expanded={icons} onClick={() => setIcons(!icons)}>{n.icon}</button><input id="n-name" aria-label="Nombre del cuaderno" value={n.name} maxLength={40} placeholder="Nombre" autoFocus={!notebook} onChange={(e) => set({ name: e.target.value })} /></div>
      {icons && <div className="emoji-grid">{PAGE_ICONS.map((i) => <button type="button" key={i} aria-label={i} aria-pressed={n.icon === i} onClick={() => { set({ icon: i }); setIcons(false); }}>{i}</button>)}</div>}
      <div className="book-colors" role="group" aria-label="Color">{BOOK_COLORS.map((c) => <button type="button" key={c.hex} aria-label={c.name} title={c.name} aria-pressed={(n.color ?? BOOK_COLORS[0]!.hex) === c.hex} style={{ background: c.hex }} onClick={() => set({ color: c.hex })} />)}
        {n.cover ? <button type="button" className="book-photo" onClick={() => set({ cover: undefined })}><X size={17} aria-hidden />Quitar foto</button> : <button type="button" className="book-photo" onClick={() => pick.current?.click()}><ImagePlus size={17} strokeWidth={1.7} aria-hidden />Foto</button>}</div>
      <input ref={pick} type="file" accept="image/*" hidden onChange={(x) => { const f = x.target.files?.[0]; x.target.value = ''; if (f) void importPhoto(f).then((p) => setN((o) => ({ ...o, cover: p.id })), (y: Error) => setError(y.message)); }} />
      <label className="field">Sus entradas empiezan con<select id="n-start" value={n.template ?? ''} onChange={(e) => set({ template: e.target.value || undefined })}><option value="">Una página en blanco</option>{TEMPLATES.map((t) => <option key={t.name}>{t.name}</option>)}</select></label>
      <label className="field">Papel para escribir a mano<select id="n-paper" value={state.papers.some((p) => p.id === n.own) ? n.own : n.paper ?? 'dots'} onChange={(e) => { const own = state.papers.find((p) => p.id === e.target.value); set(own ? { own: own.id } : { own: undefined, paper: e.target.value as Notebook['paper'] }); }}>{PAPERS.map((p) => <option key={p} value={p}>{paperNames[p]}</option>)}{state.papers.length > 0 && <optgroup label="Mis papeles">{state.papers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}</select></label>
      <div className="inset"><button type="button" className="switch" role="switch" aria-checked={Boolean(n.hidden)} onClick={() => set({ hidden: !n.hidden || undefined })}><span><b>Privado</b><small>Pide un PIN, y sus entradas solo se ven aquí dentro. No pasan a Obsidian.</small></span><i aria-hidden /></button>
        {n.hidden && state.settings.lock && <button type="button" onClick={() => setPin('change')}><KeyRound size={20} strokeWidth={1.6} aria-hidden /><b>Cambiar PIN</b></button>}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn accent">Guardar</button>
      {notebook && <div className="inset"><button type="button" className="bad" onClick={drop}><Trash2 size={20} strokeWidth={1.6} aria-hidden /><b>Eliminar cuaderno</b></button></div>}
    </form>}</Sheet>
  );
}
export const BookLock = () => <Lock size={13} strokeWidth={2} aria-label="privado" />;
