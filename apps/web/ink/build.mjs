// Crea la página para escribir a mano que usa la app móvil: apps/mobile/src/ink-page.ts
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url)), require = createRequire(import.meta.url);
const tokens = await build({ entryPoints: [at('../../../packages/core/src/tokens.ts')], bundle: true, write: false, format: 'esm' });
const { cssVars } = await import(`data:text/javascript;base64,${Buffer.from(tokens.outputFiles[0].text).toString('base64')}`);
const js = await build({ entryPoints: [at('page.tsx')], bundle: true, write: false, minify: true, format: 'iife', target: 'es2020', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } });
const css = await build({ entryPoints: [at('../src/app/globals.css')], write: false, minify: true, bundle: false });
// La letra de los textos debe medir lo mismo aquí que en la web y en la vista de la hoja.
const font = (await readFile(require.resolve('@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2'))).toString('base64');
const face = async (f) => (await readFile(require.resolve(f))).toString('base64'), ui = await face('@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2'), mono = await face('@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2');
const html = `<!DOCTYPE html><html lang="es-MX" data-mode="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><style>@font-face{font-family:'Newsreader Variable';font-weight:200 800;src:url(data:font/woff2;base64,${font}) format('woff2')}@font-face{font-family:'Outfit Variable';font-weight:100 900;src:url(data:font/woff2;base64,${ui}) format('woff2')}@font-face{font-family:'Geist Mono Variable';font-weight:100 900;src:url(data:font/woff2;base64,${mono}) format('woff2')}:root{${cssVars('dark')}}:root[data-mode=light]{${cssVars('light')}}${css.outputFiles[0].text.replace(/<\/style/gi, '<\\/style')}</style></head><body><div id="root"></div><script>${js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
await writeFile(at('../../mobile/src/ink-page.ts'), `// Archivo generado con «npm run ink -w @habitos/web». No editar.\nexport const inkPage: string = ${JSON.stringify(html).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')};\n`);
console.log(`ink-page.ts ${(html.length / 1024).toFixed(0)} KB`);
