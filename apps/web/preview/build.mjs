// Genera preview/dist/index.html: la interfaz completa en un solo archivo.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const tokens = await build({ entryPoints: [join(here, '../../../packages/core/src/tokens.ts')], bundle: true, write: false, format: 'esm' });
const { themeCss } = await import(`data:text/javascript;base64,${Buffer.from(tokens.outputFiles[0].text).toString('base64')}`);
const js = await build({
  entryPoints: [join(here, 'entry.tsx')], bundle: true, write: false, minify: true, format: 'iife', target: 'es2022', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.PREVIEW_NAME': JSON.stringify(process.env.PREVIEW_NAME ?? '') },
});
const css = await readFile(join(here, '../src/app/globals.css'), 'utf8');
const face = async (family, file, weight, style = 'normal') => `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};src:url(data:font/woff2;base64,${(await readFile(require.resolve(file))).toString('base64')}) format('woff2')}`;
const fonts = (await Promise.all([
  face('Outfit Variable', '@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2', '100 900'),
  face('Geist Mono Variable', '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2', '100 900'),
  face('Newsreader Variable', '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2', '200 800'),
  face('Noto Emoji', '@fontsource/noto-emoji/files/noto-emoji-emoji-400-normal.woff2', '400'),
])).join('');
const html = `<!DOCTYPE html>
<html lang="es-MX" data-mode="dark"><head><meta charset="utf-8"><title>Habitos</title>
<meta name="claude:search" content="Vista previa interactiva de Habitos, una app de hábitos y crecimiento personal. Se registran hábitos, agua, sueño, ánimo y una línea al día; hay metas, un mapa de metas en forma de árbol y una rueda de la vida. El diario muestra en un mapa las entradas y salidas. Diseño en negro verdoso, marfil y jade, o en blanco y negro; cinco pestañas y datos ficticios. También: habit tracker, seguimiento de hábitos.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>${fonts}${themeCss()}
${css}</style></head><body><div id="root"><div class="boot">Cargando…</div></div>
<script type="application/json" id="claude-artifacts-manifest">{"permissions":["full-access"]}</script>
<script>${js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
await mkdir(join(here, 'dist'), { recursive: true });
await writeFile(join(here, 'dist/index.html'), html);
console.log(`preview/dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
