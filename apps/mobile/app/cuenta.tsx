import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { credentialsSchema, firstError } from '@habitos/core';
import { authMessage, sb } from '../src/cloud';
import { Button, Field, Inset, InsetRow, Text, Title, useUi } from '../src/ui';

type Step = 'enter' | 'create' | 'recover' | 'code';
const copy: Record<Step, [string, string]> = { enter: ['Entra a tu espacio', 'Entrar'], create: ['Crea tu cuenta', 'Crear cuenta'], recover: ['Recupera tu acceso', 'Enviar enlace'], code: ['Escribe tu código', 'Verificar'] };

export default function Account() {
  const { c, area } = useUi(), router = useRouter();
  const [step, setStep] = useState<Step>('enter'), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState('');
  const done = () => (router.canGoBack() ? router.back() : router.replace('/ajustes')), change = (s: Step) => { setStep(s); setError(''); setSent(''); };
  const second = async () => { const { data } = await sb!.auth.mfa.getAuthenticatorAssuranceLevel(); return data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2'; };
  // Si la app se cerró antes de escribir el código, se retoma ahí.
  useEffect(() => { void second().then((x) => { if (x) setStep('code'); }); }, []);

  async function run(): Promise<string> {
    if (step === 'code') {
      const { data } = await sb!.auth.mfa.listFactors(), factorId = data?.totp[0]?.id; if (!factorId) return 'Tu sesión venció. Entra de nuevo.';
      const { error: e } = await sb!.auth.mfa.challengeAndVerify({ factorId, code }); if (e) return authMessage(e); done(); return '';
    }
    if (step === 'recover') {
      const bad = firstError(credentialsSchema.shape.email.safeParse(email)); if (bad) return bad;
      const { error: e } = await sb!.auth.resetPasswordForEmail(email); if (e?.status === 429) return authMessage(e);
      setSent('Si ese correo tiene una cuenta, recibirás un enlace en unos minutos.'); return '';
    }
    if (step === 'create') {
      const bad = firstError(credentialsSchema.safeParse({ email, password })); if (bad) return bad;
      const { data, error: e } = await sb!.auth.signUp({ email, password }); if (e) return authMessage(e);
      if (data.session) done(); else setSent('Te enviamos un enlace para confirmar tu correo. Después entra aquí con tu contraseña.'); return '';
    }
    const { error: e } = await sb!.auth.signInWithPassword({ email, password }); if (e) return authMessage(e);
    if (await second()) change('code'); else done(); return '';
  }
  async function submit() { setBusy(true); setError(''); try { setError(await run()); } catch { setError(authMessage(null)); } setBusy(false); }
  if (!sb) return null;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: c.card }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 60, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
      <Title size={26}>{copy[step][0]}</Title>
      {sent ? <Text accessibilityLiveRegion="polite">{sent}</Text> : <>
        {step !== 'code' && <Field label="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" />}
        {(step === 'enter' || step === 'create') && <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={step === 'enter' ? 'current-password' : 'new-password'} textContentType={step === 'enter' ? 'password' : 'newPassword'} onSubmitEditing={() => void submit()} />}
        {step === 'create' && <Text dim size={14}>Usa al menos 10 caracteres. Una frase corta es fácil de recordar.</Text>}
        {step === 'code' && <Field label="Código de 6 dígitos" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" />}
        {error !== '' && <Text accessibilityRole="alert" style={{ color: area('health') }}>{error}</Text>}
        <Button label={busy ? 'Un momento…' : copy[step][1]} disabled={busy} onPress={() => void submit()} /></>}
      <Inset>{step === 'enter' ? <InsetRow label="Crear cuenta" onPress={() => change('create')} /> : <InsetRow label="Ya tengo cuenta" onPress={() => { if (step === 'code') void sb!.auth.signOut({ scope: 'local' }); change('enter'); }} />}{step === 'enter' && <InsetRow label="Olvidé mi contraseña" onPress={() => change('recover')} />}</Inset>
    </ScrollView>
  );
}
