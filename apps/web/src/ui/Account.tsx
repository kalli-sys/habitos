'use client';
import { useCallback, useEffect, useState } from 'react';
import { authMessage, browserClient } from '@/lib/supabase';

/** Sesión y verificación en dos pasos. */
export function AccountPanel() {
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
    <section className="card form"><h2>Cuenta</h2>
      <p className="muted">{email}</p>
      {setup ? <form className="form" onSubmit={confirm}>
        <p>Escanea el código con tu app de autenticación y escribe los 6 dígitos que muestre.</p>
        <img src={setup.qr} alt="Código QR para la app de autenticación" width={180} height={180} className="qr" />
        <p className="muted">Clave manual: <code>{setup.secret}</code></p>
        <label className="field">Código<input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required value={code} onChange={(e) => setCode(e.target.value)} /></label>
        <div className="row"><button className="btn accent">Activar</button><button type="button" className="btn" onClick={() => setSetup(null)}>Cancelar</button></div>
      </form> : factor
        ? <button className="btn" onClick={async () => { const { error } = await sb.auth.mfa.unenroll({ factorId: factor }); setMsg(error ? authMessage(error) : 'Verificación en dos pasos desactivada.'); await load(); }}>Desactivar verificación en dos pasos</button>
        : <button className="btn" onClick={begin}>Activar verificación en dos pasos</button>}
      <div className="row"><button className="btn" onClick={() => out('others')}>Cerrar otras sesiones</button><button className="btn" onClick={() => out('local')}>Cerrar sesión</button></div>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
