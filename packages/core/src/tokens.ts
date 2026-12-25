/** Paleta y medidas compartidas por web y móvil. Fuente única: sección 2 de la especificación. */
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

export const areaColors: Record<ThemeName, Record<AreaId, string>> = {
  dark: {
    habits: '#B7FA55', water: '#38D9FF', wellness: '#BC8CFF', goals: '#FFAA54',
    growth: '#00E5A0', journal: '#FF78B9', learning: '#FFE45C', health: '#FF526D',
  },
  // Mismos tonos oscurecidos: el neón original no se distingue sobre fondo claro.
  light: {
    habits: '#4C8000', water: '#007FA3', wellness: '#7C43D9', goals: '#B05B00',
    growth: '#00825B', journal: '#C62F7B', learning: '#8A6D00', health: '#CF2347',
  },
};

export interface Surface {
  bg: string; card: string; raised: string; line: string; track: string;
  ink: string; ink2: string; ink3: string; onAccent: string;
}

export const surfaces: Record<ThemeName, Surface> = {
  dark: {
    bg: '#090B12', card: '#151923', raised: '#1E2431', line: '#262D3C', track: '#232A38',
    ink: '#F3F5FA', ink2: '#AEB6C8', ink3: '#8690A6', onAccent: '#0B0E14',
  },
  light: {
    bg: '#EEF0F5', card: '#FFFFFF', raised: '#F4F6FA', line: '#D9DEE8', track: '#E3E7EF',
    ink: '#10141E', ink2: '#444D60', ink3: '#5F687C', onAccent: '#FFFFFF',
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
