'use client';
import { useSyncExternalStore } from 'react';
import { createCloudLink, createFriendLink, emptyState, supabaseCloud, supabaseFriends, type CloudLink, type FriendLink, type Media, type Store } from '@habitos/core';
import { browserClient } from '@/lib/supabase';
import { cleanPhotos, getPhoto, hasPhoto, putPhoto } from './photos';
import { forget, vaultLink } from './vault';

const base64 = (b: ArrayBuffer) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const buffer = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
/** En la web cada archivo es una dirección `data:`; las hojas a mano son su propio texto. */
const media: Media = {
  has: (id) => hasPhoto(id),
  async read(id) {
    const v = await getPhoto(id); if (!v) return null; if (!v.startsWith('data:')) return { body: buffer(new TextEncoder().encode(v)), type: 'application/json' };
    const i = v.indexOf(','), head = v.slice(5, i), type = head.split(';')[0] || 'application/octet-stream', body = v.slice(i + 1);
    return { type, body: buffer(/;base64$/.test(head) ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(body))) };
  },
  async write(id, kind, d) { await putPhoto(kind === 'ink' ? new TextDecoder().decode(d.body) : `data:${/^[\w.+-]+\/[\w.+-]+$/.test(d.type) ? d.type : 'application/octet-stream'};base64,${base64(d.body)}`, id, kind !== 'file'); },
};

let shared: { store: Store; link: CloudLink } | undefined;
export function cloudLink(store: Store): CloudLink {
  if (shared?.store !== store) shared = { store, link: createCloudLink(store, media, { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) }, { uuid: () => crypto.randomUUID(), lock: (f) => ('locks' in navigator ? navigator.locks.request('habitos.nube', f) : f()) as Promise<void> }) };
  return shared.link;
}
let circle: { store: Store; link: FriendLink } | undefined;
/** Los amigos reciben datos solo cuando este dispositivo ya está al día con la cuenta. */
export function friendLink(store: Store): FriendLink {
  if (circle?.store !== store) circle = { store, link: createFriendLink(store, { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) }, { safe: () => { const s = cloudLink(store).status; return s.on && !s.foreign && Boolean(s.at) && !store.saveError(); } }) };
  return circle.link;
}
export const useCloud = (store: Store) => { const link = cloudLink(store); return { link, status: useSyncExternalStore(link.subscribe, () => link.status, () => link.status) }; };

/** Sigue la sesión: sincroniza al entrar, al volver a la app y al recuperar la conexión. */
export function watchCloud(store: Store): () => void {
  const sb = browserClient(), link = cloudLink(store), friends = friendLink(store), back = () => { if (document.visibilityState === 'visible') void link.run().then(() => friends.refresh()); };
  const { data } = sb.auth.onAuthStateChange((_, s) => { const id = s?.user.id; setTimeout(() => { if (id) void link.start(supabaseCloud(sb, id), id).then(async () => { const { data: now } = await sb.auth.getSession(); if (now.session?.user.id === id) await friends.start(supabaseFriends(sb), id); }); else { link.stop(); friends.stop(); } }, 0); });
  addEventListener('focus', back); addEventListener('online', back); document.addEventListener('visibilitychange', back);
  return () => { data.subscription.unsubscribe(); link.stop(); friends.stop(); removeEventListener('focus', back); removeEventListener('online', back); document.removeEventListener('visibilitychange', back); };
}
/** Quita los datos de aquí sin tocar los de la nube. Con `check`, solo si ya está todo guardado allá. */
export async function clearDevice(store: Store, check: boolean): Promise<void> {
  const link = cloudLink(store);
  if (check) { if (link.status.busy) await link.run(); await link.run(); if (link.status.busy || link.status.error || link.status.stuck || !link.status.at) throw new Error('No se quitó nada: todavía hay cambios sin subir a tu cuenta. Inténtalo con conexión.'); }
  link.forget(); friendLink(store).forget(); await forget(vaultLink(store)); const { theme, motion, palette } = store.getState().settings;
  store.replace({ ...emptyState(), settings: { name: '', theme, motion, palette } }); await cleanPhotos(new Set(), true);
}
