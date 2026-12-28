import type { Lock } from './schema';

/** Si los cuadernos privados están abiertos. Vive solo en memoria: al cerrar la app se cierran. */
export function createGate(after = 60_000) {
  let open = false, left = 0; const all = new Set<() => void>(), put = (v: boolean) => { if (v !== open) { open = v; all.forEach((f) => f()); } };
  return { get: () => open, set: put, subscribe: (f: () => void) => { all.add(f); return () => { all.delete(f); }; },
    /** Se cierran si la app pasa un minuto fuera de la pantalla. */
    away(gone: boolean, now = Date.now()) { if (gone) left ||= now; else { if (left && now - left > after) put(false); left = 0; } } };
}
export const gate = createGate();

// El PIN evita que alguien más abra los cuadernos privados desde esta app. No cifra lo guardado.
type Hash = (text: string) => Promise<string>;
const DAY = 86_400_000;
export const PIN_LENGTH = 4;
export const isPin = (s: string) => /^\d{4}$/.test(s);
export const makeLock = async (pin: string, salt: string, hash: Hash): Promise<Lock> => ({ salt, hash: await hash(`${salt}:${pin}`) });
/** Milisegundos que faltan para volver a intentarlo. */
export const waitOf = (l: Lock, now: number) => Math.max(0, (l.until ?? 0) - now);
/** Después de cinco errores hay que esperar, cada vez más y hasta 15 minutos. */
export async function tryPin(l: Lock, pin: string, now: number, hash: Hash): Promise<{ ok: boolean; lock: Lock }> {
  if (waitOf(l, now)) return { ok: false, lock: l };
  if ((await hash(`${l.salt}:${pin}`)) === l.hash) return { ok: true, lock: { salt: l.salt, hash: l.hash } };
  const tries = (l.tries ?? 0) + 1; return { ok: false, lock: { ...l, tries, until: tries >= 5 ? now + Math.min(15 * 60_000, 30_000 * 2 ** (tries - 5)) : undefined } };
}
/** Quien olvida su PIN puede crear otro un día después de pedirlo. Entrar con el PIN correcto cancela la petición. */
export const askReset = (l: Lock, now: number): Lock => ({ ...l, reset: l.reset ?? now });
export const resetIn = (l: Lock, now: number): number | null => (l.reset === undefined ? null : Math.max(0, l.reset + DAY - now));
