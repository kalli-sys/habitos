'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { createStore, type Store } from '@habitos/core';
import { accountsEnabled, browserClient } from '@/lib/supabase';
import { App } from './App';
import { AccountPanel } from './Account';
import { clearDevice, friendLink, watchCloud } from './cloud';
import type { Host } from './context';

let shared: Store | null = null;
const browserStore = () => (shared ??= createStore(
  { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) },
  { uuid: () => crypto.randomUUID() },
));

async function save(name: string, data: Blob) {
  const url = URL.createObjectURL(data);
  Object.assign(document.createElement('a'), { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function NextApp() {
  const router = useRouter();
  const [, tab, sub] = usePathname().split('/');
  const [getStore] = useState(() => browserStore);
  const host = useMemo<Host>(() => ({
    getStore,
    href: (t, s) => `/${s ? `${t}/${s}` : t}`,
    go: (t, s) => router.push(`/${s ? `${t}/${s}` : t}`),
    files: true, save,
    account: accountsEnabled ? <AccountPanel store={browserStore()} /> : null,
    friends: accountsEnabled ? friendLink(browserStore()) : null,
    leave: accountsEnabled ? async () => { await clearDevice(browserStore(), true); await browserClient().auth.signOut({ scope: 'local' }); location.assign('/acceso'); } : undefined,
  }), [getStore, router]);
  useEffect(() => (accountsEnabled ? watchCloud(browserStore()) : undefined), []);
  return <App host={host} route={[tab, sub]} />;
}
