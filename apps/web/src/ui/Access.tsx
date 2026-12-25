'use client';
import { useState } from 'react';
import { credentialsSchema, firstError } from '@habitos/core';
import { authMessage, browserClient, providers } from '@/lib/supabase';
import { Mark } from './App';

type Step = 'enter' | 'create' | 'recover' | 'code' | 'password';
const copy: Record<Step, { title: string; action: string }> = {
  enter: { title: 'Entra a tu espacio', action: 'Entrar' },
  create: { title: 'Crea tu cuenta', action: 'Crear cuenta' },
  recover: { title: 'Recupera tu acceso', action: 'Enviar enlace' },
  code: { title: 'Escribe tu código', action: 'Verificar' },
  password: { title: 'Elige una contraseña nueva', action: 'Guardar contraseña' },
};

export function Access({ step: first, next, linkError }: { step: Step; next: string; linkError: boolean }) {
  const [sb] = useState(browserClient);
  const [step, setStep] = useState(first);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(linkError ? 'Ese enlace ya venció o ya se usó. Pide uno nuevo.' : '');
  const [sent, setSent] = useState('');
  const callback = (to: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(to)}`;
  const change = (s: Step) => { setStep(s); setError(''); setSent(''); };

  async function run() {
    if (step === 'code') {
      const { data } = await sb.auth.mfa.listFactors();
      const factorId = data?.totp[0]?.id;
      if (!factorId) return 'Tu sesión venció. Entra de nuevo.';
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) return authMessage(error);
      location.assign(next); return '';
    }
    if (step === 'recover') {
      const bad = firstError(credentialsSchema.shape.email.safeParse(email));
      if (bad) return bad;
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: callback('/acceso?paso=clave') });
      if (error?.status === 429) return authMessage(error);
      // Mismo mensaje exista o no la cuenta.
      setSent('Si ese correo tiene una cuenta, recibirás un enlace en unos minutos.'); return '';
    }
    if (step === 'password') {
      const bad = firstError(credentialsSchema.shape.password.safeParse(password));
      if (bad) return bad;
      const { error } = await sb.auth.updateUser({ password });
      if (error) return authMessage(error);
      location.assign('/'); return '';
    }
    if (step === 'create') {
      const bad = firstError(credentialsSchema.safeParse({ email, password }));
      if (bad) return bad;
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: callback('/') } });
      if (error) return authMessage(error);
      if (data.session) location.assign('/'); else setSent('Te enviamos un enlace para confirmar tu correo. Ábrelo en este dispositivo.');
      return '';
    }
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return authMessage(error);
    const { data: level } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (level?.nextLevel === 'aal2' && level.currentLevel !== 'aal2') change('code'); else location.assign(next);
    return '';
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { setError(await run()); } catch { setError(authMessage(null)); } finally { setBusy(false); }
  }
  const showEmail = step === 'enter' || step === 'create' || step === 'recover';
  const showPassword = step === 'enter' || step === 'create' || step === 'password';
  return (
    <main className="access">
      <div className="card form">
        <Mark size={52} /><h1>{copy[step].title}</h1>
        {sent ? <p role="status">{sent}</p> : <form className="form" onSubmit={submit} noValidate>
          {showEmail && <label className="field">Correo<input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
          {showPassword && <label className="field">Contraseña<input id="password" type="password" autoComplete={step === 'enter' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>}
          {step === 'create' && <p className="hint">Usa al menos 10 caracteres. Una frase corta es fácil de recordar.</p>}
          {step === 'code' && <label className="field">Código de 6 dígitos<input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></label>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn accent wide" disabled={busy}>{busy ? 'Un momento…' : copy[step].action}</button>
        </form>}
        {(step === 'enter' || step === 'create') && providers.map((p) => <button key={p} className="btn wide" onClick={async () => { const { error } = await sb.auth.signInWithOAuth({ provider: p, options: { redirectTo: callback(next) } }); if (error) setError(authMessage(error)); }}>Continuar con {p === 'apple' ? 'Apple' : 'Google'}</button>)}
        <div className="row between">
          {step !== 'enter' && step !== 'password' && <button className="linkish" onClick={() => change('enter')}>Ya tengo cuenta</button>}
          {step === 'enter' && <><button className="linkish" onClick={() => change('create')}>Crear cuenta</button><button className="linkish" onClick={() => change('recover')}>Olvidé mi contraseña</button></>}
        </div>
      </div>
    </main>
  );
}
