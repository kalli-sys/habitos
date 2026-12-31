import { useEffect, useSyncExternalStore } from 'react';
import { AppState as Lifecycle } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { createCloudLink, createFriendLink, emptyState, supabaseCloud, supabaseFriends } from '@habitos/core';
import { forgetFolder } from './folder';
import { link as vault } from './obsidian';
import { cleanPhotos, media } from './photos';
import { sessionStore } from './session';
import { prefs, randomUUID, store } from './storage';

/** Solo para revisar las pantallas sin servidor. */
const demo = process.env.EXPO_PUBLIC_DEMO_FRIENDS === '1';
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', apiKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
/** null si esta compilación no tiene proyecto de Supabase: la app funciona solo en el dispositivo. */
export const sb = url && apiKey ? createClient(url, apiKey, { auth: { storage: sessionStore, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }) : null;
export const cloud = createCloudLink(store, media, { get: () => prefs.get('nube'), set: (_, v) => prefs.set('nube', v) }, { uuid: randomUUID });
/** Los amigos reciben datos solo cuando este dispositivo ya está al día con la cuenta. */
export const friendLink = createFriendLink(store, { get: () => prefs.get('amigos'), set: (_, v) => prefs.set('amigos', v) }, { safe: () => demo || (cloud.status.on && !cloud.status.foreign && Boolean(cloud.status.at) && !store.saveError()) });
export const useCloud = () => useSyncExternalStore(cloud.subscribe, () => cloud.status);

/** Sigue la sesión: sincroniza al entrar y cada vez que se vuelve a la app. */
export function useCloudSync() {
  useEffect(() => {
    if (process.env.EXPO_PUBLIC_DEMO_FRIENDS === '1') { const { demoFriends } = require('../../../packages/core/src/friends-demo') as typeof import('../../../packages/core/src/friends-demo'); void friendLink.start(demoFriends({ get: () => prefs.get('amigos-ejemplo'), set: (_, v) => prefs.set('amigos-ejemplo', v) }), 'ejemplo'); return; }
    if (!sb) return;
    const client = sb, { data } = client.auth.onAuthStateChange((_, s) => { const id = s?.user.id; setTimeout(() => { void (async () => {
      // Con dos pasos activados la sesión no sirve hasta escribir el código.
      const { data: level } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (id && !(level?.nextLevel === 'aal2' && level.currentLevel !== 'aal2')) { await cloud.start(supabaseCloud(client, id), id); const { data: now } = await client.auth.getSession(); if (now.session?.user.id === id) await friendLink.start(supabaseFriends(client), id); } else { cloud.stop(); friendLink.stop(); }
    })(); }, 0); });
    const l = Lifecycle.addEventListener('change', (x) => { if (x === 'active') { void client.auth.startAutoRefresh(); void cloud.run().then(() => friendLink.refresh()); } else void client.auth.stopAutoRefresh(); });
    return () => { data.subscription.unsubscribe(); l.remove(); cloud.stop(); friendLink.stop(); };
  }, []);
}
/** Quita los datos de aquí sin tocar los de la nube. Con `check`, solo si ya está todo guardado allá. */
export async function clearDevice(check: boolean): Promise<void> {
  if (check) { if (cloud.status.busy) await cloud.run(); await cloud.run(); const s = cloud.status; if (s.busy || s.error || s.stuck || !s.at) throw new Error('No se quitó nada: todavía hay cambios sin subir a tu cuenta. Inténtalo con conexión.'); }
  cloud.forget(); friendLink.forget(); vault.disconnect(); forgetFolder(); const { theme, motion, palette } = store.getState().settings;
  store.replace({ ...emptyState(), settings: { name: '', theme, motion, palette } }); cleanPhotos(new Set(), true);
}
export function authMessage(e: { code?: string; status?: number } | null): string {
  switch (e?.code) {
    case 'invalid_credentials': return 'El correo o la contraseña no coinciden.';
    case 'email_not_confirmed': return 'Confirma tu correo con el enlace que te enviamos.';
    case 'weak_password': return 'Esa contraseña es fácil de adivinar. Prueba con una frase más larga.';
    case 'mfa_verification_failed': case 'mfa_challenge_expired': return 'El código no es correcto o ya venció. Escribe el más reciente.';
  }
  return e?.status === 429 ? 'Hubo demasiados intentos. Espera unos minutos.' : 'No se pudo completar. Revisa tu conexión y vuelve a intentarlo.';
}
