/** Un día del calendario local, `AAAA-MM-DD`. Nunca es un instante: así no cambia al viajar de zona horaria. */
export type DayKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

/** Día local de un instante. No usar toISOString: daría el día en UTC. */
export function dayOf(d: Date): DayKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// La aritmética se hace en UTC sobre la fecha pura: ningún cambio de horario la afecta.
const toUtc = (day: DayKey) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms: number): DayKey => new Date(ms).toISOString().slice(0, 10);
const DAY = 86_400_000;

export const addDays = (day: DayKey, n: number): DayKey => fromUtc(toUtc(day) + n * DAY);
export const diffDays = (a: DayKey, b: DayKey): number => Math.round((toUtc(a) - toUtc(b)) / DAY);
/** 0 = lunes … 6 = domingo */
export const weekday = (day: DayKey): number => (new Date(toUtc(day)).getUTCDay() + 6) % 7;
export const weekStart = (day: DayKey): DayKey => addDays(day, -weekday(day));
export const monthStart = (day: DayKey): DayKey => `${day.slice(0, 7)}-01`;
export function monthEnd(day: DayKey): DayKey {
  const [y, m] = day.split('-').map(Number) as [number, number];
  return fromUtc(Date.UTC(y, m, 0));
}
export function isDayKey(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUtc(s)) && fromUtc(toUtc(s)) === s;
}

/** Texto en español de un día, por ejemplo «jueves, 24 de diciembre». */
export function formatDay(day: DayKey, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string {
  return new Intl.DateTimeFormat('es-MX', { ...opts, timeZone: 'UTC' }).format(new Date(toUtc(day)));
}
