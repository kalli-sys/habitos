import type { Habit } from './habits';
import { isBinary } from './habits';
import type { WidgetPlace } from './schema';
import type { AreaId } from './tokens';

export type WidgetSize = WidgetPlace['size'];
export interface WidgetInfo { id: string; name: string; about: string; size: WidgetSize; /** Categoría del hábito que lo alimenta. */ needs?: AreaId; /** Se quitó de la vista, igual que su sección. */ hidden?: boolean }

/** Widgets del inicio. El tamaño es el que toman al agregarse. */
const all: WidgetInfo[] = [
  { id: 'hero', name: 'Progreso de hoy', about: 'Fecha y porcentaje del día', size: 'm' },
  { id: 'quick', name: 'Cuéntame tu día', about: 'Registro rápido con texto', size: 'm' },
  { id: 'habits', name: 'Hábitos', about: 'Los de hoy, para marcarlos', size: 'm' },
  { id: 'routines', name: 'Rutinas', about: 'Porcentaje de cada rutina', size: 's' },
  { id: 'streaks', name: 'Rachas', about: 'Tus cumplimientos seguidos', size: 'm' },
  { id: 'goals', name: 'Metas', about: 'Avance de tus objetivos', size: 's' },
  { id: 'vision', name: 'Vision Board', about: 'Tu tablero más reciente', size: 's', hidden: true },
  { id: 'countdown', name: 'Cuenta regresiva', about: 'Días que faltan para tu próxima meta', size: 's' },
  { id: 'water', name: 'Hidratación', about: 'Agua de hoy', size: 's', needs: 'water' },
  { id: 'sleep', name: 'Sueño', about: 'Horas de los últimos siete días', size: 's' },
  { id: 'move', name: 'Ejercicio', about: 'Actividad física de hoy', size: 's', needs: 'health' },
  { id: 'calm', name: 'Meditación', about: 'Minutos de hoy', size: 's', needs: 'wellness' },
  { id: 'reading', name: 'Lectura', about: 'Páginas de hoy y de la semana', size: 's', needs: 'learning' },
  { id: 'checkin', name: 'Cómo estás', about: 'Ánimo y energía', size: 'm' },
  { id: 'line', name: 'Una línea al día', about: 'Nota de hoy y las más recientes', size: 'm' },
  { id: 'journal', name: 'Diario', about: 'Tu entrada más reciente', size: 's' },
  { id: 'map', name: 'Mapa de constancia', about: 'Actividad de los últimos doce meses', size: 'l' },
];
export const WIDGETS = all.filter((w) => !w.hidden);
/** Los elegidos que siguen disponibles. */
export const shownWidgets = (list: WidgetPlace[]) => list.filter((w) => WIDGETS.some((x) => x.id === w.id));
// Pocos al empezar: el resto se agrega desde «Editar vista».
const starting = ['hero', 'habits', 'water', 'checkin', 'goals'];
export const DEFAULT_WIDGETS: WidgetPlace[] = starting.map((id) => ({ id, size: WIDGETS.find((w) => w.id === id)!.size }));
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
