import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { accountsEnabled, supabaseKey, supabaseUrl } from './lib/supabase';

/** Renueva la sesión y exige haber entrado, también con el segundo factor si está activo. */
export async function proxy(request: NextRequest) {
  if (!accountsEnabled) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/acceso') || pathname.startsWith('/auth')) return response;

  const redirect = (query: string) => {
    const r = NextResponse.redirect(new URL(`/acceso?${query}`, request.url));
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };
  const next = `next=${encodeURIComponent(pathname)}`;
  if (!data.user) return redirect(next);
  const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (level?.nextLevel === 'aal2' && level.currentLevel !== 'aal2') return redirect(`paso=codigo&${next}`);
  return response;
}

export const config = { matcher: ['/((?!_next/|favicon|icon|.*\\.(?:svg|png|ico|woff2|webmanifest)$).*)'] };
