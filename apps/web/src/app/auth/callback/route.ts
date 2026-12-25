import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { safePath } from '@/lib/safe-path';
import { accountsEnabled, supabaseKey, supabaseUrl } from '@/lib/supabase';

/** Regreso desde Apple, Google o un enlace enviado por correo. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  if (accountsEnabled && code) {
    const jar = await cookies();
    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: { getAll: () => jar.getAll(), setAll: (list) => list.forEach(({ name, value, options }) => jar.set(name, value, options)) },
    });
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safePath(searchParams.get('next')), origin));
  }
  return NextResponse.redirect(new URL('/acceso?error=enlace', origin));
}
