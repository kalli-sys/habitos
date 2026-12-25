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
    habits: '#4A7D00', water: '#007FA3', wellness: '#7C43D9', goals: '#AD5A00',
    growth: '#00825B', journal: '#C62F7B', learning: '#8A6D00', health: '#CF2347',
  },
};

export interface Surface {
  bg: string; card: string; raised: string; line: string; track: string;
  ink: string; ink2: string; ink3: string; onAccent: string;
  /** Color principal de la interfaz: datos, botones y luz ambiental. */
  glow: string; glow2: string;
  /** Pestaña activa y cifras destacadas. */
  pill: string; onPill: string;
  /** Rótulos de las tarjetas. */
  label: string;
}

export const surfaces: Record<ThemeName, Surface> = {
  dark: {
    bg: '#090B12', card: '#171922', raised: '#232633', line: '#3A3E50', track: '#34384A',
    ink: '#FBF7E8', ink2: '#B8B7C0', ink3: '#9092A3', onAccent: '#0B0E14',
    glow: '#93A1FF', glow2: '#DDE2FF', pill: '#FFF2A1', onPill: '#2A2608', label: '#F3E3A6',
  },
  light: {
    bg: '#E8EAF5', card: '#FFFFFF', raised: '#F1F2FA', line: '#CDD1E4', track: '#DADDEC',
    ink: '#12141F', ink2: '#474B60', ink3: '#5C6075', onAccent: '#FFFFFF',
    glow: '#4653D1', glow2: '#8E9AF5', pill: '#FFE66B', onPill: '#2A2608', label: '#4A4663',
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
