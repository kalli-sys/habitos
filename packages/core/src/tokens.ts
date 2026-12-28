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

export interface Surface {
  bg: string; card: string; raised: string; line: string; track: string;
  ink: string; ink2: string; ink3: string; onAccent: string;
  /** Avance y logros: anillos, barras y días cumplidos. */
  glow: string; glow2: string;
  /** Acción principal y lo que está elegido. */
  pill: string; onPill: string;
  /** Rachas y favoritos, como texto. */
  label: string;
  /** El único color: lo cumplido hoy y lo que pide atención. Siempre con `onLime` encima. */
  lime: string; onLime: string;
  /** Eliminar y errores. */
  bad: string;
}

/** Blanco y negro: grises fríos, negro para actuar y para el avance, y lima en dosis pequeñas. */
export const surfaces: Record<ThemeName, Surface> = {
  dark: {
    bg: '#0D0E11', card: '#16181C', raised: '#23262C', line: '#2C2F36', track: '#30343C',
    ink: '#F4F5F7', ink2: '#B6BAC3', ink3: '#969BA6', onAccent: '#121316',
    glow: '#F0F1F4', glow2: '#FFFFFF', pill: '#F4F5F7', onPill: '#121316', label: '#D3F34B',
    lime: '#CBF53C', onLime: '#14170A', bad: '#FF7A6E',
  },
  light: {
    bg: '#E3E5EA', card: '#F7F8FA', raised: '#E9EBF0', line: '#D3D6DE', track: '#D5D8E0',
    ink: '#131417', ink2: '#464A53', ink3: '#5A5E69', onAccent: '#FFFFFF',
    glow: '#17181C', glow2: '#3A3D45', pill: '#17181C', onPill: '#FFFFFF', label: '#4F5E00',
    lime: '#CBF53C', onLime: '#14170A', bad: '#B9322A',
  },
};

export const radius = { card: 22, control: 14, small: 8 } as const;

/** Variables CSS de un tema, para no repetir los valores en hojas de estilo. */
export function cssVars(theme: ThemeName): string {
  const s = Object.entries(surfaces[theme]).map(([k, v]) => `--${k}:${v}`);
  return [...s, `color-scheme:${theme}`].join(';');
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
