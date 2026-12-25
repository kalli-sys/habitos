'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Store } from '@habitos/core';
import { clearDevice, useCloud } from './cloud';
import { authMessage, browserClient } from '@/lib/supabase';

/** Sesión, sincronización y verificación en dos pasos. */
export function AccountPanel({ store }: { store: Store }) {
  const { link, status: s } = useCloud(store);
  const [sb] = useState(browserClient);
  const [email, setEmail] = useState('');
  const [factor, setFactor] = useState<string | null>(null);
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const [{ data: u }, { data: f }] = await Promise.all([sb.auth.getUser(), sb.auth.mfa.listFactors()]);
    setEmail(u.user?.email ?? ''); setFactor(f?.totp[0]?.id ?? null);
  }, [sb]);
  useEffect(() => { void load(); }, [load]);

  async function begin() {
    // Un intento sin terminar bloquearía el siguiente.
    const { data: all } = await sb.auth.mfa.listFactors();
    for (const f of all?.all ?? []) if (f.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Habitos' });
    if (error) setMsg(authMessage(error)); else { setMsg(''); setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }); }
  }
  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: setup!.id, code });
    if (error) { setMsg(authMessage(error)); return; }
    setSetup(null); setCode(''); setMsg('Verificación en dos pasos activada.'); await load();
  }
  async function out(scope: 'local' | 'others') {
    const { error } = await sb.auth.signOut({ scope });
    if (error) setMsg(authMessage(error)); else if (scope === 'local') location.assign('/acceso'); else setMsg('Se cerró la sesión en tus otros dispositivos.');
  }
  return (
    <section><h2 className="inset-title">Cuenta</h2>
      <div className="inset">
        <div><b>Correo</b><small className="muted">{email}</small></div>
        {s.foreign ? <button className="bad" onClick={() => void clearDevice(store, false).then(() => location.reload())}><b>Quitar esos datos y usar mi cuenta</b></button>
          : <button disabled={s.busy} onClick={() => void link.run()}><b>Sincronizar ahora</b><small className="muted" role="status">{s.busy ? 'Sincronizando…' : s.at && new Date(s.at).toLocaleTimeString('es-MX', { timeStyle: 'short' })}</small></button>}
        {factor ? <button onClick={async () => { const { error } = await sb.auth.mfa.unenroll({ factorId: factor }); setMsg(error ? authMessage(error) : 'Verificación en dos pasos desactivada.'); await load(); }}><b>Desactivar verificación en dos pasos</b></button>
          : !setup && <button onClick={() => void begin()}><b>Activar verificación en dos pasos</b></button>}
        <button onClick={() => void out('others')}><b>Cerrar mis otras sesiones</b></button><button onClick={() => void out('local')}><b>Cerrar sesión</b></button></div>
      {setup && <form className="form mfa" onSubmit={confirm}>
        <p>Escanea el código con tu app de autenticación y escribe los 6 dígitos que muestre.</p>
        <img src={setup.qr} alt="Código QR para la app de autenticación" width={180} height={180} className="qr" />
        <p className="muted">Clave manual: <code>{setup.secret}</code></p>
        <label className="field">Código<input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <div className="row"><button className="btn accent">Activar</button><button type="button" className="btn" onClick={() => setSetup(null)}>Cancelar</button></div></form>}
      {s.foreign && <p className="error" role="alert">Lo que hay en este dispositivo es de otra cuenta, así que no se sincroniza. Entra con esa cuenta o quítalo de aquí; no se borra de la nube.</p>}
      {!s.foreign && <p className="inset-note">Lo que registras se guarda en tu cuenta y aparece en tus otros dispositivos. Solo tú puedes ver tu Diario.{s.stuck > 0 && ` Falta pasar ${s.stuck === 1 ? '1 archivo' : `${s.stuck} archivos`}; se intentará de nuevo.`}</p>}
      {s.error && <p className="error" role="alert">{s.error}</p>}
      {msg && <p className="inset-note" role="status">{msg}</p>}
    </section>
  );
}
