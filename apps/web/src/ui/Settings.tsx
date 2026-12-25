'use client';
import { useRef, useState } from 'react';
import { emptyState, readSheet, usedFiles, type AppState } from '@habitos/core';
import { useUi } from './context';
import { getPhoto, putPhoto } from './photos';

export function Settings() {
  const { state, store, host, today, toast } = useUi();
  const s = state.settings;
  const file = useRef<HTMLInputElement>(null);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');

  async function download() {
    const photos: Record<string, string> = {};
    for (const id of usedFiles(state)) { const p = await getPhoto(id); if (p) photos[id] = p; }
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...state, photos }, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `habitos-${today}.json` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function restore(f: File) {
    const before = state;
    try {
      const { photos = {}, ...copy } = JSON.parse(await f.text()) as AppState & { photos?: Record<string, string> };
      store.replace(copy as AppState);
      // Solo archivos y hojas incrustados: una copia alterada no puede hacer que la app pida nada a internet.
      for (const [id, url] of Object.entries(photos)) if (/^data:[\w.+-]+\/[\w.+-]+(;[\w-]+=[\w.,+-]+)*;base64,[\w+/=]*$/.test(url) || readSheet(url)) await putPhoto(url, id);
      setError(''); toast('Copia restaurada', () => store.replace(before)); }
    catch { setError('Ese archivo no es una copia válida de Habitos. Tus datos no cambiaron.'); }
  }
  const Choice = <K extends 'theme' | 'motion'>({ k, label, options }: { k: K; label: string; options: [typeof s[K], string][] }) => (
    <fieldset><legend>{label}</legend><div className="chips">{options.map(([v, l]) => <button key={v} className="chip" aria-pressed={s[k] === v} onClick={() => store.setSettings({ [k]: v })}>{l}</button>)}</div></fieldset>
  );
  const writing = state.habits.filter((h) => !h.archived && h.kind !== 'limit' && h.kind !== 'reduction' && h.kind !== 'abstain');
  return (
    <div className="stack narrow">
      <section className="card form"><h2>Perfil</h2>
        <label className="field">¿Cómo quieres que te llamemos?<input id="s-name" value={s.name} maxLength={60} autoComplete="given-name" onChange={(e) => store.setSettings({ name: e.target.value })} /></label></section>
      <section className="card form"><h2>Apariencia</h2>
        {Choice({ k: 'theme', label: 'Modo', options: [['dark', 'Oscuro'], ['light', 'Claro']] })}
        {Choice({ k: 'motion', label: 'Animaciones', options: [['system', 'Según el dispositivo'], ['reduced', 'Reducidas']] })}</section>
      {writing.length > 0 && <section className="card form"><h2>Diario</h2><label className="field">Hábito que se marca al escribir<select id="j-habit" value={writing.some((h) => h.id === s.writingHabit) ? s.writingHabit : ''} onChange={(e) => store.setSettings({ writingHabit: e.target.value || undefined })}><option value="">Ninguno</option>{writing.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label></section>}
      {host.account}
      <section className="card form"><h2>Tus datos</h2>
        <p className="muted">Tus registros se guardan solo en este dispositivo. Descarga una copia para no perderlos; incluye las fotos, los audios y los archivos.</p>
        {host.files && <div className="row"><button className="btn" onClick={() => void download()}>Descargar copia</button>
          <button className="btn" onClick={() => file.current?.click()}>Restaurar copia</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f); e.target.value = ''; }} /></div>}
        {error && <p className="error" role="alert">{error}</p>}
        {sure ? <div className="row"><span>¿Borrar todos los hábitos y registros?</span>
          <button className="btn danger" onClick={() => { const before = state; store.replace({ ...emptyState(), settings: s }); setSure(false); toast('Datos borrados', () => store.replace(before)); }}>Sí, borrar</button>
          <button className="btn" onClick={() => setSure(false)}>Cancelar</button></div>
          : <button className="btn danger" onClick={() => setSure(true)}>Borrar datos de este dispositivo</button>}
      </section>
    </div>
  );
}
