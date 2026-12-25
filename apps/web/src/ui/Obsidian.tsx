'use client';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useUi } from './context';
import { canConnect, connect, exportNotes, forget, importNotes, resume, vaultLink } from './vault';

export function useVault() { const { store } = useUi(), link = vaultLink(store); return { link, status: useSyncExternalStore(link.subscribe, () => link.status, () => link.status) }; }
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** Conexión del diario con Obsidian, dentro de Ajustes. */
export function Obsidian() {
  const { store, host, today, toast } = useUi(), { link, status: s } = useVault(), pick = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const folder = host.files && canConnect(), save = host.save;
  async function go(name: string, f: () => Promise<unknown>) {
    setError(''); setBusy(name);
    try { await f(); } catch (x) { if ((x as Error).name !== 'AbortError') setError((x as Error).name === 'NotAllowedError' || (x as Error).name === 'SecurityError' ? 'No se dio permiso para usar esa carpeta.' : (x as Error).message); }
    setBusy('');
  }
  const bring = (list: File[]) => go('in', async () => { const before = store.getState(), r = await importNotes(store, list); toast(r.got ? `${many(r.got, 'nota agregada', 'notas agregadas')} a tu diario` : 'Esas notas ya estaban en tu diario', r.got ? () => store.replace(before) : undefined); if (r.failed.length) setError(`No se pudo traer «${r.failed[0]!.split('/').pop()}»${r.failed.length > 1 ? ` y ${many(r.failed.length - 1, 'nota más', 'notas más')}` : ''}: es demasiado larga o tiene un dato que Habitos no admite.`); });
  const take = () => go('out', async () => { const { blob, count } = await exportNotes(store); if (!count) throw new Error('Tu diario todavía no tiene entradas.'); await save!(`Diario para Obsidian ${today}.zip`, blob); });
  return (
    <section><h2 className="inset-title">Obsidian</h2><div className="inset">
      {folder && s.on ? <>
        <div><b>{s.paused ? 'Conexión en pausa' : 'Conectado'}</b><small className="muted">{s.name}</small></div>
        {s.paused ? <button disabled={Boolean(busy)} onClick={() => void go('link', () => resume(link, true))}><b>Volver a conectar</b></button> : <button disabled={s.busy} onClick={() => void link.run()}><b>Sincronizar ahora</b><small className="muted" role="status">{s.busy ? 'Sincronizando…' : s.at && new Date(s.at).toLocaleTimeString('es-MX', { timeStyle: 'short' })}</small></button>}
        <button onClick={() => void forget(link)}><b>Desconectar</b></button></>
        : <>{folder && <button disabled={Boolean(busy)} onClick={() => void go('link', () => connect(link))}><b>Conectar mi carpeta de Obsidian</b>{busy === 'link' && <small className="muted">Conectando…</small>}</button>}
          {save && <button disabled={Boolean(busy)} onClick={() => void take()}><b>Llevar mi diario a Obsidian</b>{busy === 'out' && <small className="muted">Preparando…</small>}</button>}
          <button disabled={Boolean(busy)} onClick={() => pick.current?.click()}><b>Traer notas de Obsidian</b>{busy === 'in' && <small className="muted">Agregando…</small>}</button></>}</div>
      {/* Sin `accept`: el iPhone no reconoce los .md y los mostraría en gris. */}
      <input ref={pick} type="file" multiple hidden aria-label="Notas de Obsidian" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void bring(f); }} />
      <p className="inset-note">{folder && s.on ? 'Cada entrada es una nota en la carpeta «Habitos». Lo que cambies en un lado llega al otro. Eliminar en uno no borra en el otro.'
        : folder ? 'Elige la carpeta de tu bóveda. Habitos solo usa una carpeta «Habitos» dentro de ella. Las notas se guardan como texto normal, sin cifrar.'
          : `${save ? 'Recibes un ZIP: descomprímelo y pon la carpeta «Habitos» dentro de tu bóveda. ' : ''}Para traer notas, elige archivos .md o un ZIP. Este navegador no permite la conexión automática.`}</p>
      {s.on && s.failed.length > 0 && <p className="inset-note">{many(s.failed.length, 'nota no se pudo traer', 'notas no se pudieron traer')}: {s.failed.slice(0, 3).map((x) => x.split('/').pop()).join(', ')}.</p>}
      {(error || (s.on && s.error)) && <p className="error" role="alert">{error || s.error}</p>}</section>
  );
}
