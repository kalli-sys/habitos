'use client';
import { useRef, useState } from 'react';
import { paletteNames, paletteOf, type PaletteName, emptyState, readSheet, usedFiles, type AppState } from '@habitos/core';
import { ChevronRight } from 'lucide-react';
import { useUi } from './context';
import { AsksDot, FriendsSheet, useFriends } from './Friends';
import { LetterForm } from './Letters';
import { Obsidian } from './Obsidian';
import { getPhoto, putPhoto } from './photos';
import { PlaceSwitch } from './Places';

/** Aquí se agregan los amigos, se elige qué ven y se les escribe. */
function FriendsBox() {
  const { host } = useUi(), { friends, asks } = useFriends(), [open, setOpen] = useState(false), [to, setTo] = useState('');
  if (host.friends === undefined) return null;
  return <section><h2 className="inset-title">Amigos</h2><div className="inset"><button className="to-friends" onClick={() => setOpen(true)}><b>Tus amigos y tu ID</b><span>{asks.length ? (asks.length === 1 ? '1 solicitud' : `${asks.length} solicitudes`) : friends.length || 'Agregar'}<AsksDot /></span><ChevronRight size={18} strokeWidth={1.7} aria-hidden /></button></div><p className="inset-note">Agrégalos con su ID, elige qué pueden ver de ti y compite con ellos.</p>
    {open && <FriendsSheet onClose={() => setOpen(false)} onWrite={(id) => { setOpen(false); setTo(id); }} />}{to && <LetterForm to={to} onClose={() => setTo('')} />}</section>;
}

export function Settings() {
  const { state, store, host, today, toast } = useUi();
  const s = state.settings;
  const file = useRef<HTMLInputElement>(null);
  const [sure, setSure] = useState(false), [leaving, setLeaving] = useState(false);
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
    <div><b>{label}</b><div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} aria-pressed={s[k] === v} onClick={() => store.setSettings({ [k]: v })}>{l}</button>)}</div></div>
  );
  const writing = state.habits.filter((h) => !h.archived && h.kind !== 'limit' && h.kind !== 'reduction' && h.kind !== 'abstain');
  return (
    <div className="narrow inset-stack settings">
      <section><div className="inset"><label htmlFor="s-name"><b>Tu nombre</b><input id="s-name" value={s.name} maxLength={60} autoComplete="given-name" placeholder="Escríbelo aquí" onChange={(e) => store.setSettings({ name: e.target.value })} /></label></div></section>
      <FriendsBox />
      <section><h2 className="inset-title">Apariencia</h2><div className="inset"><div><b>Colores</b><div className="seg" role="group" aria-label="Colores">{(Object.keys(paletteNames) as PaletteName[]).map((p) => <button key={p} aria-pressed={paletteOf(s) === p} onClick={() => store.setSettings({ palette: p })}>{paletteNames[p]}</button>)}</div></div>{Choice({ k: 'theme', label: 'Modo', options: [['dark', 'Oscuro'], ['light', 'Claro']] })}{Choice({ k: 'motion', label: 'Animaciones', options: [['system', 'Normales'], ['reduced', 'Reducidas']] })}</div></section>
      {writing.length > 0 && <section><h2 className="inset-title">Diario</h2><div className="inset"><label htmlFor="j-habit"><b>Al escribir se marca</b><select id="j-habit" className="inset-select" value={writing.some((h) => h.id === s.writingHabit) ? s.writingHabit : ''} onChange={(e) => store.setSettings({ writingHabit: e.target.value || undefined })}><option value="">Ninguno</option>{writing.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label></div><p className="inset-note">Ese hábito se completa solo cada día que escribas una entrada.</p></section>}
      <section><h2 className="inset-title">Mapa</h2><PlaceSwitch /><p className="inset-note">Las calles se descargan de OpenFreeMap, que recibe la zona que miras, no tus entradas.</p></section>
      <Obsidian />
      {host.account}
      <section><h2 className="inset-title">Tus datos</h2><div className="inset">
        {host.files && <><button onClick={() => void download()}><b>Descargar una copia</b></button><button onClick={() => file.current?.click()}><b>Restaurar una copia</b></button></>}
        {host.leave ? <button className="bad" disabled={leaving} onClick={() => { setError(''); setLeaving(true); void host.leave!().catch((x: Error) => { setError(x.message); setLeaving(false); }); }}><b>{leaving ? 'Guardando en tu cuenta…' : 'Cerrar sesión y quitar mis datos de aquí'}</b></button>
          : sure ? <><button className="bad" onClick={() => { const before = state; store.replace({ ...emptyState(), settings: s }); setSure(false); toast('Datos borrados', () => store.replace(before)); }}><b>Sí, borrar todos los hábitos y registros</b></button><button onClick={() => setSure(false)}><b>Cancelar</b></button></>
          : <button className="bad" onClick={() => setSure(true)}><b>Borrar datos de este dispositivo</b></button>}</div>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f); e.target.value = ''; }} />
        <p className="inset-note">{host.leave ? 'Tus registros se guardan en este dispositivo y en tu cuenta.' : 'Tus registros se guardan solo en este dispositivo.'}{host.files && ' La copia incluye las fotos, los audios y los archivos.'}</p>
        {error && <p className="error" role="alert">{error}</p>}</section>
    </div>
  );
}
