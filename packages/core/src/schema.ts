import { z } from 'zod';
import { isDayKey } from './dates';
import { AREA_IDS, type AreaId } from './tokens';
import type { HabitKind } from './habits';

const day = z.string().refine(isDayKey, 'Fecha no válida');
const kinds = ['check', 'quantity', 'duration', 'accumulate', 'abstain', 'limit', 'frequency', 'progressive', 'reduction'] as const satisfies readonly HabitKind[];

const rule = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({ type: z.literal('weekdays'), days: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día') }),
  z.object({ type: z.literal('perWeek'), times: z.number().int().min(1).max(7) }),
  z.object({ type: z.literal('perMonth'), times: z.number().int().min(1).max(31) }),
]);
const schedule = z.object({
  from: day, rule,
  target: z.number().positive('El objetivo debe ser mayor que cero').max(1_000_000),
  ramp: z.object({ delta: z.number(), everyWeeks: z.number().int().min(1).max(52), until: z.number().min(0) }).optional(),
});
export const habitSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1, 'Escribe un nombre').max(80, 'Usa 80 caracteres o menos'),
  motivation: z.string().max(500),
  icon: z.string().max(40),
  area: z.enum(AREA_IDS as [AreaId, ...AreaId[]]),
  kind: z.enum(kinds),
  unit: z.string().max(20),
  step: z.number().positive(),
  start: day,
  end: day.optional(),
  schedules: z.array(schedule).min(1),
  pauses: z.array(z.object({ from: day, to: day }).refine((p) => p.from <= p.to, 'La pausa termina antes de empezar')),
  archived: z.boolean(),
  updatedAt: z.string(),
}).refine((h) => !h.end || h.end >= h.start, { message: 'La fecha final es anterior al inicio', path: ['end'] });

export const logSchema = z.object({
  id: z.uuid(), habitId: z.uuid(), day, value: z.number().min(0).max(1_000_000),
  at: z.string(), updatedAt: z.string(), deleted: z.boolean().optional(),
});
export const settingsSchema = z.object({
  name: z.string().max(60),
  theme: z.enum(['dark', 'light']),
  motion: z.enum(['system', 'reduced']),
});
export const stateSchema = z.object({
  version: z.literal(1),
  settings: settingsSchema,
  habits: z.array(habitSchema),
  logs: z.array(logSchema),
});
export type Settings = z.infer<typeof settingsSchema>;

export const credentialsSchema = z.object({
  email: z.email('Escribe un correo válido').max(254),
  password: z.string().min(10, 'Usa al menos 10 caracteres').max(72, 'Usa 72 caracteres o menos'),
});

/** Primer mensaje de error legible de una validación, o null si es válida. */
export function firstError(r: { success: boolean; error?: z.ZodError }): string | null {
  return r.success ? null : (r.error?.issues[0]?.message ?? 'Revisa los datos');
}
