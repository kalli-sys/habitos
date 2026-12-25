/** Paleta y medidas compartidas por web y móvil. Fuente única del diseño. */
export type ThemeName = 'dark' | 'light';
export type AreaId = 'habits' | 'water' | 'wellness' | 'goals' | 'growth' | 'journal' | 'learning' | 'health';

export const AREA_IDS: AreaId[] = ['habits', 'water', 'wellness', 'goals', 'growth', 'journal', 'learning', 'health'];

export const areaNames: Record<AreaId, string> = {
  habits: 'General',
  water: 'Hidratación',
  wellness: 'Bienestar y sueño',
  goals: 'Metas',
  growth: 'Crecimiento personal',
  journal: 'Diario y emociones',
  learning: 'Aprendizaje',
  health: 'Salud y ejercicio',
};

/** Tonos minerales: distinguen cada área sin competir con el contenido. */
export const areaColors: Record<ThemeName, Record<AreaId, string>> = {
  dark: {
    habits: '#A9BF8B', water: '#7DB9D6', wellness: '#B3A4DE', goals: '#DDA874',
    growth: '#8CCBAA', journal: '#D99AB4', learning: '#D9C27A', health: '#E2897F',
  },
  light: {
    habits: '#566B34', water: '#246C8A', wellness: '#6B56A8', goals: '#94591F',
    growth: '#1F6B4F', journal: '#A2466B', learning: '#77600F', health: '#AE4238',
  },
};

export interface Surface {
  bg: string; card: string; raised: string; line: string; track: string;
  ink: string; ink2: string; ink3: string; onAccent: string;
  /** Avance y logros: anillos, barras y días cumplidos. */
  glow: string; glow2: string;
  /** Acción principal y lo que está elegido. */
  pill: string; onPill: string;
  /** Rachas y avisos que piden atención. */
  label: string;
}

export const surfaces: Record<ThemeName, Surface> = {
  dark: {
    bg: '#0A0D0C', card: '#121614', raised: '#1B201D', line: '#2A302C', track: '#262C28',
    ink: '#F3F1EA', ink2: '#ABB0A9', ink3: '#8D938B', onAccent: '#0C110E',
    glow: '#8CCBAA', glow2: '#CDE9D9', pill: '#F3F1EA', onPill: '#141816', label: '#D9C08C',
  },
  light: {
    bg: '#F2F2EC', card: '#FFFFFF', raised: '#ECEDE6', line: '#DADCD2', track: '#DFE1D8',
    ink: '#151A17', ink2: '#4C534D', ink3: '#5E655E', onAccent: '#FFFFFF',
    glow: '#1F6B4F', glow2: '#5E9E84', pill: '#151A17', onPill: '#F7F6F0', label: '#77600F',
  },
};

export const radius = { card: 22, control: 14, small: 8 } as const;

export function areaColor(area: AreaId, theme: ThemeName): string {
  return areaColors[theme][area];
}

/** Variables CSS de un tema, para no repetir los valores en hojas de estilo. */
export function cssVars(theme: ThemeName): string {
  const s = Object.entries(surfaces[theme]).map(([k, v]) => `--${k}:${v}`);
  const a = AREA_IDS.map((k) => `--a-${k}:${areaColors[theme][k]}`);
  return [...s, ...a, `color-scheme:${theme}`].join(';');
}

function channel(hex: string, i: number): number {
  const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
const luminance = (hex: string) => 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);

/** Contraste WCAG entre dos colores hexadecimales. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
