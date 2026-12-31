import type { Habit } from './habits';
import { isBinary } from './habits';
import type { WidgetPlace } from './schema';
import type { AreaId } from './tokens';

export type WidgetSize = WidgetPlace['size'];
export interface WidgetInfo { id: string; name: string; about: string; size: WidgetSize; /** Categoría del hábito que lo alimenta. */ needs?: AreaId; /** Columnas mínimas, de doce. */ min?: number; /** Cabe a la mitad en un teléfono. */ half?: boolean; /** Se quitó de la vista, igual que su sección. */ hidden?: boolean }

/** Widgets del inicio. El tamaño es el que toman al agregarse. */
const all: WidgetInfo[] = [
  { id: 'hero', name: 'Progreso de hoy', about: 'Fecha y porcentaje del día', size: 'm', min: 6 },
  { id: 'quick', name: 'Cuéntame tu día', about: 'Registro rápido con texto', size: 'm', min: 4 },
  { id: 'habits', name: 'Hábitos', about: 'Los de hoy, para marcarlos', size: 'm', min: 4 },
  { id: 'routines', name: 'Rutinas', about: 'Porcentaje de cada rutina', size: 's', half: true },
  { id: 'streaks', name: 'Rachas', about: 'Tus cumplimientos seguidos', size: 'm', min: 4 },
  { id: 'goals', name: 'Metas', about: 'Avance de tus objetivos', size: 's', half: true },
  { id: 'vision', name: 'Vision Board', about: 'Tu tablero más reciente', size: 's', hidden: true },
  { id: 'countdown', name: 'Cuenta regresiva', about: 'Días que faltan para tu próxima meta', size: 's', half: true },
  { id: 'water', name: 'Hidratación', about: 'Agua de hoy', size: 's', needs: 'water', half: true },
  { id: 'sleep', name: 'Sueño', about: 'Horas de los últimos siete días', size: 's', min: 4 },
  { id: 'move', name: 'Ejercicio', about: 'Actividad física de hoy', size: 's', needs: 'health', half: true },
  { id: 'calm', name: 'Meditación', about: 'Minutos de hoy', size: 's', needs: 'wellness', half: true },
  { id: 'reading', name: 'Lectura', about: 'Páginas de hoy y de la semana', size: 's', needs: 'learning', half: true },
  { id: 'checkin', name: 'Cómo estás', about: 'Ánimo y energía', size: 'm', min: 4 },
  { id: 'line', name: 'Una línea al día', about: 'Nota de hoy y las más recientes', size: 'm', half: true },
  { id: 'journal', name: 'Diario', about: 'Tu entrada más reciente', size: 's', half: true },
  { id: 'memory', name: 'Un día como hoy', about: 'Lo que escribiste en esta fecha', size: 's', half: true },
  { id: 'map', name: 'Mapa de constancia', about: 'Actividad de los últimos doce meses', size: 'l', min: 6 },
];
export const WIDGETS = all.filter((w) => !w.hidden);
/** Los elegidos que siguen disponibles. */
export const shownWidgets = (list: WidgetPlace[]) => list.filter((w) => WIDGETS.some((x) => x.id === w.id));
// Pocos al empezar: el resto se agrega desde «Editar vista».
const starting: [string, number][] = [['hero', 12], ['habits', 7], ['water', 5], ['checkin', 5], ['goals', 5]];
export const DEFAULT_WIDGETS: WidgetPlace[] = starting.map(([id, cols]) => ({ id, size: WIDGETS.find((w) => w.id === id)!.size, cols }));
export const sizeNames: Record<WidgetSize, string> = { s: 'Chico', m: 'Mediano', l: 'Grande' };

/** Hábito que alimenta un widget de cantidad: el primero activo de su categoría que se mide con números. */
export function widgetHabit(id: string, habits: Habit[]): Habit | undefined {
  const area = WIDGETS.find((w) => w.id === id)?.needs;
  return area && habits.find((h) => !h.archived && h.area === area && !isBinary(h.kind) && h.kind !== 'limit' && h.kind !== 'reduction');
}
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next;
}
