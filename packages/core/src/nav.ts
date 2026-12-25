import type { AreaId } from './tokens';

export type TabId = 'inicio' | 'habitos' | 'metas' | 'bienestar' | 'diario';
export interface SubTab {
  id: string;
  label: string;
  /** Fase del plan en la que se construye. Sin fase: ya funciona. */
  phase?: number;
  /** Qué contendrá, para explicarlo mientras no exista. */
  about?: string;
}
export interface Tab { id: TabId; label: string; area: AreaId; subs: SubTab[] }

export const TABS: Tab[] = [
  { id: 'inicio', label: 'Inicio', area: 'growth', subs: [
    { id: 'resumen', label: 'Resumen' },
    { id: 'widgets', label: 'Widgets', phase: 2, about: 'Aquí podrás agregar, quitar, mover y cambiar el tamaño de los widgets de tu inicio.' },
    { id: 'actividad', label: 'Actividad' },
  ] },
  { id: 'habitos', label: 'Hábitos', area: 'habits', subs: [
    { id: 'hoy', label: 'Hoy' },
    { id: 'todos', label: 'Todos' },
    { id: 'rutinas', label: 'Rutinas', phase: 3, about: 'Agruparás varios hábitos en una rutina, con su orden, horario y porcentaje propios.' },
    { id: 'estadisticas', label: 'Estadísticas' },
    { id: 'logros', label: 'Logros', phase: 16, about: 'Aquí se reunirán tus insignias y la fecha en que obtuviste cada una.' },
  ] },
  { id: 'metas', label: 'Metas', area: 'goals', subs: [
    { id: 'objetivos', label: 'Objetivos', phase: 5, about: 'Definirás metas medibles con etapas, fecha límite y hábitos que las hacen avanzar solas.' },
    { id: 'mapa', label: 'Mapa de objetivos', phase: 6, about: 'Un mapa de nodos que podrás mover, conectar y ampliar para ver cómo se relacionan tus objetivos.' },
    { id: 'vision', label: 'Vision Board', phase: 9, about: 'Tableros con tus fotografías, frases y dibujos, vinculados con tus metas.' },
  ] },
  { id: 'bienestar', label: 'Bienestar', area: 'wellness', subs: [
    { id: 'salud', label: 'Salud', phase: 7, about: 'Hidratación, sueño, ejercicio, meditación, energía y respiración en un mismo lugar.' },
    { id: 'emociones', label: 'Emociones', phase: 7, about: 'Registrarás cómo te sientes varias veces al día, con intensidad, motivos y notas.' },
    { id: 'rueda', label: 'Rueda de la vida', phase: 8, about: 'Calificarás tus áreas del 1 al 10 y compararás tus evaluaciones a lo largo del tiempo.' },
  ] },
  { id: 'diario', label: 'Diario', area: 'journal', subs: [
    { id: 'entradas', label: 'Entradas', phase: 10, about: 'Tus entradas con texto, fotografías, audio y, en el iPad, escritura con Apple Pencil.' },
    { id: 'fotografias', label: 'Fotografías', phase: 13, about: 'Todas las fotografías de tu diario, ordenadas por fecha.' },
    { id: 'lugares', label: 'Lugares', phase: 13, about: 'Un mapa con los lugares que decidas asociar a tus entradas.' },
    { id: 'recuerdos', label: 'Recuerdos', phase: 13, about: 'Un día como hoy, resúmenes de cada mes y recopilaciones de tus viajes.' },
    { id: 'favoritos', label: 'Favoritos', phase: 10, about: 'Las entradas que marques como favoritas.' },
  ] },
];

/** Convierte una ruta cualquiera en una pestaña y subpestaña válidas. */
export function resolveRoute(tab?: string, sub?: string): { tab: Tab; sub: SubTab } {
  const t = TABS.find((x) => x.id === tab) ?? TABS[0]!;
  return { tab: t, sub: t.subs.find((x) => x.id === sub) ?? t.subs[0]! };
}
