import type { MetadataRoute } from 'next';
import { DEFAULT_PALETTE, palettes } from '@habitos/core';

/** Para instalarla desde el navegador, en el teléfono o la computadora. */
export default function manifest(): MetadataRoute.Manifest {
  const { bg } = palettes[DEFAULT_PALETTE].dark;
  return { name: 'Habitos', short_name: 'Habitos', description: 'Hábitos, metas, bienestar y recuerdos en un solo lugar.', lang: 'es-MX', start_url: '/', display: 'standalone', background_color: bg, theme_color: bg, icons: [192, 512].map((n) => ({ src: `/icono-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })) };
}
