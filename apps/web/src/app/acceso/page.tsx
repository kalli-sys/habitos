import { redirect } from 'next/navigation';
import { safePath } from '@/lib/safe-path';
import { accountsEnabled } from '@/lib/supabase';
import { Access } from '@/ui/Access';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!accountsEnabled) redirect('/');
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const step = one(q.paso) === 'codigo' ? 'code' : one(q.paso) === 'clave' ? 'password' : 'enter';
  return <Access step={step} next={safePath(one(q.next))} linkError={one(q.error) === 'enlace'} />;
}
