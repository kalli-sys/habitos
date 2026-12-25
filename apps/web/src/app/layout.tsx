import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/newsreader';
import '@fontsource-variable/newsreader/standard-italic.css';
import './globals.css';
import { cssVars, surfaces } from '@habitos/core';

export const metadata: Metadata = {
  title: 'Habitos',
  description: 'Hábitos, metas, bienestar y recuerdos en un solo lugar.',
  appleWebApp: { capable: true, title: 'Habitos', statusBarStyle: 'black-translucent' },
};
export const viewport: Viewport = { themeColor: surfaces.dark.bg, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" data-mode="dark" suppressHydrationWarning>
      <head><style>{`:root{${cssVars('dark')}}:root[data-mode=light]{${cssVars('light')}}`}</style></head>
      <body>{children}</body>
    </html>
  );
}
