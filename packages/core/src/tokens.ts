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
  label: string; fav: string;
  /** El acento: rachas y lo que pide atención. Siempre con `onLime` encima. */
  lime: string; onLime: string;
  /** Lo cumplido hoy. */
  ok: string; onOk: string;
  /** El botón de registrar. */
  add: string; onAdd: string;
  /** Agua y sueño. */
  water: string; water2: string; sleep: string;
  /** Eliminar y errores. */
  bad: string;
  /** Relieve: borde alto de las tarjetas, teclas, huecos y degradado de la acción principal. */
  top: string; key: string; sunk: string; key1: string; key2: string;
  /** Barra de navegación y avisos, oscuros en los dos modos. */
  rail1: string; rail2: string; railOn: string; railInk: string; logo: string;
  /** Tono de las sombras en claro, como «r g b». */
  shade: string;
}

export type PaletteName = 'verde' | 'negro';
export const DEFAULT_PALETTE: PaletteName = 'verde';
export const paletteNames: Record<PaletteName, string> = { verde: 'Verde', negro: 'Blanco y negro' };
export const paletteOf = (s: { palette?: PaletteName }): PaletteName => s.palette ?? DEFAULT_PALETTE;

const verdeRail = { rail1: '#27332D', rail2: '#0E1512', railOn: '#3A4A41', railInk: '#A6B1A9', logo: '#1D2B24' };
const negroRail = { rail1: '#2A2C32', rail2: '#0E0F12', railOn: '#3C3F47', railInk: '#A2A6B0' };
export const palettes: Record<PaletteName, Record<ThemeName, Surface>> = {
  /** Negro verdoso, marfil para actuar, jade para el avance y champaña para las rachas. */
  verde: {
    dark: {
      bg: '#0A0D0C', card: '#121614', raised: '#1B201D', line: '#2A302C', track: '#2A312D',
      ink: '#F3F1EA', ink2: '#ABB0A9', ink3: '#8D938B', onAccent: '#0C110E',
      glow: '#8CCBAA', glow2: '#CDE9D9', pill: '#F3F1EA', onPill: '#141816', label: '#D9C08C', fav: '#D9C08C',
      lime: '#D9C08C', onLime: '#211A0A', ok: '#8CCBAA', onOk: '#0C1A13', add: '#F3F1EA', onAdd: '#141816',
      water: '#7DB9D6', water2: '#558BA6', sleep: '#B3A4DE', bad: '#E2897F',
      top: '#191E1B', key: '#262D29', sunk: '#0C0F0E', key1: '#FBF9F3', key2: '#E2DFD3', ...verdeRail, shade: '0 0 0',
    },
    light: {
      bg: '#F2F2EC', card: '#FBFBF8', raised: '#ECEDE6', line: '#DADCD2', track: '#DCDFD5',
      ink: '#151A17', ink2: '#4C534D', ink3: '#5E655E', onAccent: '#FFFFFF',
      glow: '#1F6B4F', glow2: '#5E9E84', pill: '#151A17', onPill: '#F7F6F0', label: '#77600F', fav: '#77600F',
      lime: '#E0C88F', onLime: '#2A2108', ok: '#1F6B4F', onOk: '#FFFFFF', add: '#1F6B4F', onAdd: '#FFFFFF',
      water: '#3F87A6', water2: '#246C8A', sleep: '#6B56A8', bad: '#AE4238',
      top: '#FFFFFF', key: '#FFFFFF', sunk: '#E4E6DD', key1: '#2C352F', key2: '#101512', ...verdeRail, shade: '34 46 38',
    },
  },
  /** Grises fríos, negro para actuar y para el avance, y lima en dosis pequeñas. */
  negro: {
    dark: {
      bg: '#0D0E11', card: '#16181C', raised: '#23262C', line: '#2C2F36', track: '#30343C',
      ink: '#F4F5F7', ink2: '#B6BAC3', ink3: '#969BA6', onAccent: '#121316',
      glow: '#F0F1F4', glow2: '#FFFFFF', pill: '#F4F5F7', onPill: '#121316', label: '#D3F34B', fav: '#F4F5F7',
      lime: '#CBF53C', onLime: '#14170A', ok: '#CBF53C', onOk: '#14170A', add: '#CBF53C', onAdd: '#14170A',
      water: '#FFFFFF', water2: '#DFE1E6', sleep: '#F0F1F4', bad: '#FF7A6E',
      top: '#1C1F24', key: '#2A2D34', sunk: '#101114', key1: '#FFFFFF', key2: '#DFE1E6', ...negroRail, logo: '#24262C', shade: '0 0 0',
    },
    light: {
      bg: '#E3E5EA', card: '#F7F8FA', raised: '#E9EBF0', line: '#D3D6DE', track: '#D5D8E0',
      ink: '#131417', ink2: '#464A53', ink3: '#5A5E69', onAccent: '#FFFFFF',
      glow: '#17181C', glow2: '#3A3D45', pill: '#17181C', onPill: '#FFFFFF', label: '#4F5E00', fav: '#131417',
      lime: '#CBF53C', onLime: '#14170A', ok: '#CBF53C', onOk: '#14170A', add: '#CBF53C', onAdd: '#14170A',
      water: '#33353C', water2: '#0E0F12', sleep: '#17181C', bad: '#B9322A',
      top: '#FFFFFF', key: '#FFFFFF', sunk: '#DBDDE4', key1: '#33353C', key2: '#0E0F12', ...negroRail, logo: '#17181C', shade: '30 34 50',
    },
  },
};

export const radius = { card: 22, control: 14, small: 8 } as const;

/** Variables CSS de todas las combinaciones; la página elige con `data-palette` y `data-mode`. */
export function themeCss(): string {
  return (Object.keys(palettes) as PaletteName[]).flatMap((p) => (['dark', 'light'] as const).map((t) =>
    `:root${p === DEFAULT_PALETTE ? '' : `[data-palette=${p}]`}${t === 'light' ? '[data-mode=light]' : ''}{${Object.entries(palettes[p][t]).map(([k, v]) => `--${k}:${v}`).join(';')};color-scheme:${t}}`)).join('');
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
