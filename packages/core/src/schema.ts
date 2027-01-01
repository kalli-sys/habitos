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
  z.object({ type: z.literal('every'), n: z.number().int().min(1).max(365), unit: z.enum(['day', 'week', 'month']) }),
]);
const schedule = z.object({
  from: day, rule,
  target: z.number().positive('El objetivo debe ser mayor que cero').max(1_000_000),
  ramp: z.object({ delta: z.number(), everyWeeks: z.number().int().min(1).max(52), until: z.number().min(0) }).optional(),
});
/** Nombre de una categoría o un tipo propios. */
const own = z.string().trim().min(1).max(30, 'Usa 30 caracteres o menos');
export const habitSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1, 'Escribe un nombre').max(80, 'Usa 80 caracteres o menos'),
  motivation: z.string().max(500),
  icon: z.string().max(40),
  area: z.enum(AREA_IDS as [AreaId, ...AreaId[]]),
  category: own.optional(), kindName: own.optional(),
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
  /** Sin elegir, la de fábrica. */
  palette: z.enum(['verde', 'negro']).optional(),
  motion: z.enum(['system', 'reduced']),
  /** Hábito que se marca solo al escribir en el diario. */
  writingHabit: z.uuid().optional(),
  /** Agrega la ubicación del dispositivo a cada entrada nueva. Apagado hasta que la persona lo pida. */
  placeNew: z.boolean().optional(),
  /** Partes que no se incluyen en el resumen del año. */
  recapSkip: z.array(z.string().max(20)).max(12).optional(),
  /** PIN de los cuadernos privados: solo su huella, nunca el número. */
  lock: z.object({ salt: z.string().max(80), hash: z.string().max(200), tries: z.number().int().min(0).optional(), until: z.number().optional(), reset: z.number().optional() }).optional(),
});
const stamp = z.string();
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** `day` es la mañana en que se despierta. Las horas pueden venir sin horario, como en «dormí 7 horas». */
export const sleepSchema = z.object({ day, hours: z.number().min(0).max(24), from: clock.optional(), to: clock.optional(), updatedAt: stamp });
export const checkinSchema = z.object({ day, mood: z.number().int().min(1).max(5).optional(), energy: z.number().int().min(1).max(5).optional(), updatedAt: stamp });
export const lineSchema = z.object({ day, text: z.string().max(2000), updatedAt: stamp });
const file = z.string().min(1).max(80);
/** Un punto en el mapa. */
export const geoSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
/** Fondos de las hojas para escribir a mano. */
export const paperSchema = z.enum(['blank', 'lined', 'grid', 'dots', 'cornell', 'gratitude', 'reflect', 'travel', 'creative']);
const tint = z.string().regex(/^#[0-9A-F]{6}$/i);
/** Cómo es una hoja. Sin `tint`, `size` o `gap` usa los de siempre: color del tono, A4 y 48. */
const look = { paper: paperSchema, tone: z.enum(['light', 'dark']), tint: tint.optional(), size: z.enum(['a4', 'letter', 'square']).optional(), wide: z.boolean().optional(), gap: z.number().min(24).max(110).optional() };
/** Un papel propio. Con `ink` incluye también lo que tenía escrito o pegado. */
export const ownPaperSchema = z.object({ id: z.uuid(), name: z.string().trim().min(1, 'Escribe un nombre').max(40), ...look, ink: file.optional(), photos: z.array(file).max(200).optional(), updatedAt: stamp });
/** Un cuaderno reúne entradas. Al eliminarlo, sus entradas se quedan en el diario. */
export const notebookSchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1, 'Escribe un nombre').max(40), icon: z.string().max(16),
  /** Con qué empiezan sus entradas nuevas y sus hojas a mano. */
  template: z.string().max(40).optional(), paper: paperSchema.optional(), /** Papel propio con el que empiezan; tiene prioridad sobre `paper`. */ own: z.uuid().optional(),
  color: tint.optional(), cover: file.optional(),
  /** Privado: sus entradas solo se ven dentro de él y pide el PIN. */
  hidden: z.boolean().optional(), updatedAt: stamp,
});
export const entrySchema = z.object({
  id: z.uuid(), day, title: z.string().max(120, 'Usa un título de 120 caracteres o menos'), text: z.string().max(50_000, 'Esta entrada ya es muy larga. Continúa en otra.'),
  /** Identificadores: los archivos se guardan aparte. */
  photos: z.array(file).max(40, 'Cada entrada admite 40 fotos'), audios: z.array(z.object({ id: file, seconds: z.number().min(0).max(36_000) })).max(20, 'Cada entrada admite 20 audios'),
  /** PDF, documentos y demás archivos, tal como se agregaron. */
  files: z.array(z.object({ id: file, name: z.string().min(1).max(200), type: z.string().max(120), size: z.number().min(0) })).max(20, 'Cada entrada admite 20 archivos').default([]),
  /** Hojas manuscritas en orden. Los trazos van en el archivo `ink`; `old` guarda cómo estaba la hoja en sesiones anteriores. */
  pages: z.array(z.object({ id: z.uuid(), ...look, ink: file.optional(), /** Fotos pegadas en la hoja o en sus versiones anteriores. */ photos: z.array(file).max(200).optional(), old: z.array(z.object({ at: z.string(), ink: file })).max(5).optional() })).max(60, 'Cada entrada admite 60 hojas').default([]),
  /** Emoji que identifica la página. */
  icon: z.string().max(16).optional(),
  mood: z.number().int().min(1).max(5).optional(), place: z.string().max(120).optional(),
  /** Dónde ocurrió: un solo punto que la persona aceptó guardar. No hay recorrido ni seguimiento. */
  geo: geoSchema.optional(),
  song: z.object({ title: z.string().max(120), artist: z.string().max(120).optional() }).optional(),
  /** Cuaderno al que pertenece. */
  notebook: z.uuid().optional(),
  tags: z.array(z.string().min(1).max(30)).max(12), favorite: z.boolean(),
  /** La nota breve del widget «Una línea al día». */
  line: z.boolean().optional(),
  /** Registro que esta entrada creó en el hábito de escritura. */
  logId: z.uuid().optional(),
  versions: z.array(z.object({ at: stamp, title: z.string(), text: z.string() })).max(10), at: stamp, updatedAt: stamp,
});
/** Viaje de la app de familia que ya llegó al diario. `updatedAt` es la fecha con que se creó su entrada. */
export const tripMarkSchema = z.object({ id: z.string().min(1).max(80), print: z.string().max(60), updatedAt: stamp });
export const wheelAreaSchema = z.object({ id: z.string().max(40), name: z.string().trim().min(1, 'Escribe un nombre para cada área').max(24) });
export const wheelSchema = z.object({ day, scores: z.record(z.string(), z.number().int().min(1).max(10)), updatedAt: stamp });
export const goalSchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1, 'Escribe un nombre').max(120), area: z.enum(AREA_IDS as [AreaId, ...AreaId[]]), category: own.optional(),
  unit: z.string().max(20), target: z.number().positive('El objetivo debe ser mayor que cero').max(1_000_000),
  /** Avance anotado a mano. Se suma a lo que aporta el hábito vinculado. */
  manual: z.number().min(0).max(1_000_000),
  habitId: z.uuid().optional(), start: day, due: day.optional(),
  steps: z.array(z.object({ id: z.uuid(), name: z.string().min(1).max(120), done: z.boolean() })),
  /** Lo que avanzó cada día cuando se anota a mano; con un hábito vinculado, los días salen de sus registros. */
  days: z.record(day, z.number()).optional(),
  archived: z.boolean(), updatedAt: stamp,
}).refine((g) => !g.due || g.due >= g.start, { message: 'La fecha límite es anterior al inicio', path: ['due'] });
export const mapNodeSchema = z.object({
  id: z.uuid(), parent: z.uuid().optional(), label: z.string().trim().min(1, 'Escribe un nombre').max(60),
  /** Del mapa anterior, de burbujas; se conserva para poder leer copias viejas. */
  x: z.number().optional(), y: z.number().optional(),
  /** Lugar entre las ideas de la misma rama. */
  order: z.number().int().optional(), closed: z.boolean().optional(), goalId: z.uuid().optional(), updatedAt: stamp,
});

export const routineSchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1, 'Escribe un nombre').max(60),
  at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Escribe la hora como 07:30').optional(),
  /** El orden de la lista es el orden de la rutina. */
  items: z.array(z.object({ habitId: z.uuid(), minutes: z.number().int().min(1, 'El temporizador va de 1 a 240 minutos').max(240, 'El temporizador va de 1 a 240 minutos').optional() })).min(1, 'Agrega al menos un hábito').max(40),
  updatedAt: stamp,
});
/** Una carta para el futuro. No se puede leer ni cambiar hasta el día `opens`. */
export const letterSchema = z.object({
  id: z.uuid(), title: z.string().max(120, 'Usa un título de 120 caracteres o menos'), text: z.string().trim().min(1, 'Escribe algo antes de sellarla').max(50_000, 'Esta carta ya es muy larga.'),
  written: day, opens: day, opened: stamp.optional(), updatedAt: stamp,
}).refine((l) => l.opens > l.written, { message: 'Elige un día después de hoy', path: ['opens'] });
const place = z.number().min(-2000).max(4000);
export const boardItemSchema = z.object({
  id: z.uuid(), kind: z.enum(['photo', 'quote', 'note']), x: place, y: place, w: z.number().min(10).max(4000), h: z.number().min(10).max(6000), r: z.number().min(-180).max(180),
  /** Identificador de la foto; el archivo se guarda aparte. */
  photo: z.string().max(80).optional(), text: z.string().max(400).optional(), color: z.string().regex(/^#[0-9A-F]{6}$/i).optional(), size: z.number().min(8).max(600).optional(),
  goalId: z.uuid().optional(), doneOn: day.optional(),
  /** Foto de cómo ocurrió, cuando la aspiración se cumple. */
  real: z.string().max(80).optional(),
});
/** Cada punto es x, y y presión. */
export const strokeSchema = z.object({ id: z.uuid(), color: z.string().regex(/^#[0-9A-F]{6}$/i), width: z.number().min(1).max(80), points: z.array(z.tuple([z.number(), z.number(), z.number()])).min(1).max(5000) });
export const boardSchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1, 'Escribe un nombre').max(60), year: z.number().int().min(2000, 'Escribe un año válido').max(2200, 'Escribe un año válido'), background: z.string().max(40),
  items: z.array(boardItemSchema).max(200, 'Este tablero ya tiene 200 elementos'), strokes: z.array(strokeSchema).max(2000), updatedAt: stamp,
});
export const widgetSchema = z.object({ id: z.string().max(40), size: z.enum(['s', 'm', 'l']),
  /** Columnas de doce en pantallas amplias. */ cols: z.number().int().min(1).max(12).optional(), /** Alto elegido, en píxeles; sin él, el de su contenido. */ height: z.number().int().min(100).max(2000).optional(),
  /** En el teléfono, a la mitad del ancho. */ half: z.boolean().optional() });

export const DEFAULT_AREAS = [
  ['salud', 'Salud'], ['crecimiento', 'Crecimiento'], ['carrera', 'Carrera'], ['familia', 'Familia'],
  ['relaciones', 'Relaciones'], ['aprendizaje', 'Aprendizaje'], ['ocio', 'Ocio'], ['bienestar', 'Bienestar'],
].map(([id, name]) => ({ id: id!, name: name! }));

// Los módulos nuevos llevan valor inicial: así se abre sin pérdidas lo guardado por versiones anteriores.
export const stateSchema = z.object({
  version: z.literal(1),
  settings: settingsSchema,
  habits: z.array(habitSchema),
  logs: z.array(logSchema),
  sleep: z.array(sleepSchema).default([]),
  checkins: z.array(checkinSchema).default([]),
  /** Notas de versiones anteriores. Al abrirlas pasan a `entries`. */
  lines: z.array(lineSchema).default([]),
  entries: z.array(entrySchema).default([]),
  notebooks: z.array(notebookSchema).default([]),
  papers: z.array(ownPaperSchema).default([]),
  areas: z.array(wheelAreaSchema).min(3, 'La rueda necesita al menos 3 áreas').max(12).default(DEFAULT_AREAS),
  wheels: z.array(wheelSchema).default([]),
  goals: z.array(goalSchema).default([]),
  map: z.array(mapNodeSchema).default([]),
  routines: z.array(routineSchema).default([]),
  boards: z.array(boardSchema).default([]),
  trips: z.array(tripMarkSchema).default([]),
  letters: z.array(letterSchema).default([]),
  /** Distribución elegida del inicio. Sin ella se usa la inicial. */
  widgets: z.array(widgetSchema).optional(),
});
export type Geo = z.infer<typeof geoSchema>;
export type OwnPaper = z.infer<typeof ownPaperSchema>;
export type Lock = NonNullable<Settings['lock']>;
export type Letter = z.infer<typeof letterSchema>;
export type Notebook = z.infer<typeof notebookSchema>;
export type Entry = z.infer<typeof entrySchema>;
export type Board = z.infer<typeof boardSchema>;
export type BoardItem = z.infer<typeof boardItemSchema>;
export type InkStroke = z.infer<typeof strokeSchema>;
export type Routine = z.infer<typeof routineSchema>;
export type WidgetPlace = z.infer<typeof widgetSchema>;
export type Goal = z.infer<typeof goalSchema>;
export type MapNode = z.infer<typeof mapNodeSchema>;
export type Wheel = z.infer<typeof wheelSchema>;
export type Checkin = z.infer<typeof checkinSchema>;
export type Settings = z.infer<typeof settingsSchema>;

export const credentialsSchema = z.object({
  email: z.email('Escribe un correo válido').max(254),
  password: z.string().min(10, 'Usa al menos 10 caracteres').max(72, 'Usa 72 caracteres o menos'),
});

/** Primer mensaje de error legible de una validación, o null si es válida. */
export function firstError(r: { success: boolean; error?: z.ZodError }): string | null {
  return r.success ? null : (r.error?.issues[0]?.message ?? 'Revisa los datos');
}
