/** Solo permite volver a una ruta interna, para que un enlace no pueda sacar a la persona del sitio. */
export function safePath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || /[\\\u0000-\u001f]/.test(next)) return '/';
  return next;
}
