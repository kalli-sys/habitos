'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { createStore, type Store } from '@habitos/core';
import { accountsEnabled } from '@/lib/supabase';
import { App } from './App';
import { AccountPanel } from './Account';
import type { Host } from './context';

let shared: Store | null = null;
const browserStore = () => (shared ??= createStore(
  { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) },
  { uuid: () => crypto.randomUUID() },
));

export function NextApp() {
  const router = useRouter();
  const [, tab, sub] = usePathname().split('/');
  const [getStore] = useState(() => browserStore);
  const host = useMemo<Host>(() => ({
    getStore,
    href: (t, s) => `/${s ? `${t}/${s}` : t}`,
    go: (t, s) => router.push(`/${s ? `${t}/${s}` : t}`),
    files: true,
    account: accountsEnabled ? <AccountPanel /> : null,
  }), [getStore, router]);
  return <App host={host} route={[tab, sub]} />;
}
