'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useUi } from './context';
import { connectDesktop, findVaults, plainError, resumeDesktop, type VaultPlace } from './desktop';
import { Pages } from './Pages';
import { canConnect, connect, exportNotes, forget, importNotes, resume, vaultLink } from './vault';

export function useVault() { const { store } = useUi(), link = vaultLink(store); return { link, status: useSyncExternalStore(link.subscribe, () => link.status, () => link.status) }; }
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** Conexión con Obsidian, dentro de Ajustes. */
export function Obsidian() {
  const { store, host, today, toast } = useUi(), { link, status: s } = useVault(), pick = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [step, setStep] = useState<'' | 'sample' | 'vault'>(''), [found, setFound] = useState<VaultPlace[]>([]), [path, setPath] = useState('');
  const desktop = host.desktop?.fs ? host.desktop : null, folder = Boolean(desktop) || (host.files && canConnect()), save = host.save, install = host.desktop?.install, [app, setApp] = useState('');
  useEffect(() => { let on = true; if (!desktop) void install?.state().then((x) => { if (on) setApp(x); }).catch(() => {}); return () => { on = false; }; }, [desktop, install]);
  async function go(name: string, f: () => Promise<unknown>) {
    setError(''); setBusy(name);
    try { await f(); } catch (x) { if ((x as Error).name !== 'AbortError') setError((x as Error).name === 'NotAllowedError' || (x as Error).name === 'SecurityError' ? 'No se dio permiso para usar esa carpeta.' : plainError(x)); }
    setBusy('');
  }
  const bring = (list: File[]) => go('in', async () => { const before = store.getState(), r = await importNotes(store, list); toast(r.got ? `${many(r.got, 'nota agregada', 'notas agregadas')} a tu diario` : 'No hay notas nuevas para tu diario', r.got ? () => store.replace(before) : undefined); if (r.failed.length) setError(`No se pudo traer «${r.failed[0]!.split('/').pop()}»${r.failed.length > 1 ? ` y ${many(r.failed.length - 1, 'nota más', 'notas más')}` : ''}: es demasiado larga o tiene un dato que Habitos no admite.`); });
  const take = () => go('out', async () => { const { blob, count } = await exportNotes(store, s.record); if (!count) throw new Error('Todavía no hay nada que llevar.'); await save!(`Habitos para Obsidian ${today}.zip`, blob); });
  const choose = () => go('link', async () => { if (!desktop) { await connect(link); setStep(''); return; } setFound(await findVaults(desktop)); setStep('vault'); });
  const use = (p: string) => go('link', async () => { await connectDesktop(link, desktop!, p); setStep(''); });
  const wait = Boolean(busy), record = <button className="switch" role="switch" aria-checked={s.record} disabled={wait || s.busy} onClick={() => void link.setRecord(!s.record)}><span><b>Incluir todo mi registro</b><small>Hábitos, metas, mapa, agua, sueño y ánimo, con una nota por día.</small></span><i aria-hidden /></button>;
  return (
    <section><h2 className="inset-title">Obsidian</h2><div className="inset">
      {folder && s.on ? <>
        <div><b>{s.paused ? 'Conexión en pausa' : 'Conectado'}</b><small className="muted">{s.name}</small></div>
        {s.paused ? <button disabled={wait} onClick={() => void go('link', () => (desktop ? resumeDesktop(link, desktop, true) : resume(link, true)))}><b>Volver a conectar</b></button> : <button disabled={s.busy} onClick={() => void link.run()}><b>Sincronizar ahora</b><small className="muted" role="status">{s.busy ? 'Sincronizando…' : s.at && new Date(s.at).toLocaleTimeString('es-MX', { timeStyle: 'short' })}</small></button>}
        {record}
        <button onClick={() => void forget(link)}><b>Desconectar</b></button></>
        : step === 'sample' ? <>
          <div><b>Tienes datos de ejemplo</b></div>
          <button onClick={() => { const before = store.getState(); host.blank!(); toast('Listo, empezaste en blanco', () => store.replace(before)); setStep(''); void choose(); }}><b>Empezar en blanco y conectar</b></button>
          <button onClick={() => { setStep(''); void choose(); }}><b>Conectar con los ejemplos</b></button>
          <button onClick={() => setStep('')}><b>Cancelar</b></button></>
        : step === 'vault' ? <>
          <div><b>{found.length ? 'Elige tu bóveda' : 'Escribe dónde está tu bóveda'}</b></div>
          <Pages items={found} label="bóvedas">{(shown) => shown.map((v) => <button key={v.path} disabled={wait} onClick={() => void use(v.path)}><b>{v.name}</b><small className="muted vault-path">{v.path}</small></button>)}</Pages>
          <form className="vault-form" onSubmit={(e) => { e.preventDefault(); void use(path); }}><input aria-label="Ruta de la bóveda" placeholder={found.length ? 'Otra carpeta: pega su ruta' : 'Pega la ruta de la carpeta'} value={path} onChange={(e) => setPath(e.target.value)} /><button className="btn" disabled={wait || !path.trim()}>Conectar</button></form>
          <button onClick={() => setStep('')}><b>Cancelar</b></button></>
        : <>{folder && <button disabled={wait} onClick={() => { if (host.blank) setStep('sample'); else void choose(); }}><b>Conectar mi bóveda de Obsidian</b>{busy === 'link' && <small className="muted">Conectando…</small>}</button>}
          {!folder && app === 'available' && <button disabled={wait} onClick={() => void go('app', async () => { if ((await install!.request()) === 'installed') setApp('installed'); })}><b>Instalar Habitos para conectar mi bóveda</b></button>}
          {!folder && app === 'installed' && install?.open && <button disabled={wait} onClick={() => void go('app', () => install.open!())}><b>Abrir la app instalada</b></button>}
          {save && <button disabled={wait} onClick={() => void take()}><b>{s.record ? 'Llevar todo a Obsidian' : 'Llevar mi diario a Obsidian'}</b>{busy === 'out' && <small className="muted">Preparando…</small>}</button>}
          {(folder || save) && record}
          <button disabled={wait} onClick={() => pick.current?.click()}><b>Traer notas de Obsidian</b>{busy === 'in' && <small className="muted">Agregando…</small>}</button></>}</div>
      {/* Sin `accept`: el iPhone no reconoce los .md y los mostraría en gris. */}
      <input ref={pick} type="file" multiple hidden aria-label="Notas de Obsidian" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void bring(f); }} />
      <p className="inset-note">{step === 'sample' ? 'Si los conservas, esos hábitos y entradas inventados se escribirán en tu bóveda.'
        : folder && s.on ? `Todo queda en la carpeta «Habitos» de tu bóveda. El diario cambia en los dos lados.${s.record ? ' El registro, en «Registro», se escribe solo desde aquí; empieza por la nota «Resumen». Lo que agregues al final de esas notas se conserva. Actívalo en un solo dispositivo.' : ''} Eliminar en un lado no borra en el otro.`
        : folder ? `Habitos solo escribe en una carpeta «Habitos» dentro de tu bóveda. Las notas se guardan como texto normal, sin cifrar.${desktop ? ' El permiso que pide Claude es más amplio que eso y vuelve a pedirse con cada versión nueva.' : ''}`
          : `${app === 'available' || app === 'installed' ? 'Instalada en tu computadora, Habitos se conecta con tu bóveda y la mantiene al día. ' : ''}${save ? 'También puedes recibir un ZIP: descomprímelo y pon la carpeta «Habitos» dentro de tu bóveda. ' : ''}Para traer notas al diario, elige archivos .md o un ZIP.${app === 'available' || app === 'installed' ? '' : ' Aquí no se puede conectar de forma automática.'}`}</p>
      {s.on && s.failed.length > 0 && <p className="inset-note">{many(s.failed.length, 'nota no se pudo traer', 'notas no se pudieron traer')}: {s.failed.slice(0, 3).map((x) => x.split('/').pop()).join(', ')}.</p>}
      {(error || (s.on && s.error)) && <p className="error" role="alert">{error || s.error}</p>}</section>
  );
}
