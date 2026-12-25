import type { AreaId } from './tokens';

export type TabId = 'inicio' | 'habitos' | 'metas' | 'bienestar' | 'diario';
export interface SubTab {
  id: string;
  label: string;
  /** Una línea que dice qué se puede hacer aquí. */
  hint?: string;
  /** Fase del plan en la que se construye. Sin fase: ya funciona. */
  phase?: number;
  /** Qué contendrá, para explicarlo mientras no exista. */
  about?: string;
}
export interface Tab { id: TabId; label: string; area: AreaId; subs: SubTab[] }

export const TABS: Tab[] = [
  { id: 'inicio', label: 'Inicio', area: 'growth', subs: [
    { id: 'resumen', label: 'Resumen' },
    { id: 'widgets', label: 'Widgets', hint: 'Elige qué quieres ver en tu inicio.' },
    { id: 'actividad', label: 'Actividad', hint: 'Todo lo que has registrado, por día.' },
  ] },
  { id: 'habitos', label: 'Hábitos', area: 'habits', subs: [
    { id: 'hoy', label: 'Hoy', hint: 'Toca el botón para marcar un hábito.' },
    { id: 'todos', label: 'Todos', hint: 'Toca un hábito para ver su historial o cambiarlo.' },
    { id: 'rutinas', label: 'Rutinas', hint: 'Los hábitos que haces seguidos, en orden.' },
    { id: 'estadisticas', label: 'Estadísticas', hint: 'Toca un cuadro para marcar ese día.' },
    { id: 'logros', label: 'Logros', phase: 16, about: 'Aquí se reunirán tus insignias y la fecha en que obtuviste cada una.' },
  ] },
  { id: 'metas', label: 'Metas', area: 'goals', subs: [
    { id: 'objetivos', label: 'Objetivos', hint: 'Toca una meta para actualizarla.' },
    { id: 'mapa', label: 'Mapa', hint: 'Tus metas e ideas, conectadas.' },
    { id: 'vision', label: 'Vision Board', hint: 'Fotos y frases de lo que quieres vivir.' },
  ] },
  { id: 'bienestar', label: 'Bienestar', area: 'wellness', subs: [
    { id: 'salud', label: 'Salud', hint: 'Agua, sueño y movimiento de hoy.' },
    { id: 'emociones', label: 'Emociones', hint: 'Toca cómo te sientes.' },
    { id: 'rueda', label: 'Rueda', hint: 'Toca cada área y puntúala del 1 al 10.' },
  ] },
  { id: 'diario', label: 'Diario', area: 'journal', subs: [
    { id: 'entradas', label: 'Entradas', hint: 'Escribe, agrega fotos o graba tu voz.' },
    { id: 'fotografias', label: 'Fotografías', hint: 'Las fotos de tus entradas, por mes.' },
    { id: 'lugares', label: 'Lugares', phase: 13, about: 'Un mapa con los lugares que decidas asociar a tus entradas.' },
    { id: 'recuerdos', label: 'Recuerdos', phase: 13, about: 'Un día como hoy, resúmenes de cada mes y recopilaciones de tus viajes.' },
    { id: 'favoritos', label: 'Favoritos', hint: 'Los momentos que marcaste con el corazón.' },
  ] },
];

/** Secciones que ya funcionan. Las demás no se muestran hasta estar listas. */
export const openSubs = (t: Tab) => t.subs.filter((s) => !s.phase);

/** Convierte una ruta cualquiera en una pestaña y subpestaña válidas. */
export function resolveRoute(tab?: string, sub?: string): { tab: Tab; sub: SubTab } {
  const t = TABS.find((x) => x.id === tab) ?? TABS[0]!;
  return { tab: t, sub: t.subs.find((x) => x.id === sub) ?? t.subs[0]! };
}
