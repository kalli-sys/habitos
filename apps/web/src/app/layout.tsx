import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/outfit';
import '@fontsource-variable/geist-mono';
import '@fontsource/noto-emoji/400.css';
import '@fontsource-variable/newsreader';
import '@fontsource-variable/newsreader/standard-italic.css';
import './globals.css';
import { DEFAULT_PALETTE, palettes, themeCss } from '@habitos/core';

export const metadata: Metadata = {
  title: 'Habitos',
  description: 'Hábitos, metas, bienestar y recuerdos en un solo lugar.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Habitos', statusBarStyle: 'black-translucent' },
};
export const viewport: Viewport = { themeColor: palettes[DEFAULT_PALETTE].dark.bg, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" data-mode="dark" suppressHydrationWarning>
      <head><style>{themeCss()}</style></head>
      <body>{children}</body>
    </html>
  );
}
