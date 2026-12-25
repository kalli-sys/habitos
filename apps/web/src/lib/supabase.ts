import { createBrowserClient } from '@supabase/ssr';

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
export const accountsEnabled = Boolean(supabaseUrl && supabaseKey);
export const providers = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? '').split(',').filter((p): p is 'apple' | 'google' => p === 'apple' || p === 'google');

export const browserClient = () => createBrowserClient(supabaseUrl, supabaseKey);

/** Traduce los errores de acceso sin revelar si un correo está registrado. */
export function authMessage(e: { code?: string; status?: number } | null): string {
  switch (e?.code) {
    case 'invalid_credentials': return 'El correo o la contraseña no coinciden.';
    case 'email_not_confirmed': return 'Confirma tu correo con el enlace que te enviamos.';
    case 'weak_password': return 'Esa contraseña es fácil de adivinar. Prueba con una frase más larga.';
    case 'same_password': return 'Elige una contraseña distinta de la anterior.';
    case 'mfa_verification_failed': case 'mfa_challenge_expired': return 'El código no es correcto o ya venció. Escribe el más reciente.';
    case 'over_request_rate_limit': case 'over_email_send_rate_limit': return 'Hubo demasiados intentos. Espera unos minutos.';
  }
  return e?.status === 429 ? 'Hubo demasiados intentos. Espera unos minutos.' : 'No se pudo completar. Revisa tu conexión y vuelve a intentarlo.';
}
