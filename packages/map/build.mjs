// Crea la página del mapa que usa la app móvil: apps/mobile/src/map-page.ts
import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const js = await build({ entryPoints: [at('src/page.ts')], bundle: true, write: false, minify: true, format: 'iife', target: 'es2020' });
const html = `<!DOCTYPE html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"></head><body><div id="map"></div><script>${js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
await writeFile(at('../../apps/mobile/src/map-page.ts'), `// Archivo generado con «npm run page -w @habitos/map». No editar.\nexport const mapPage: string = ${JSON.stringify(html).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')};\n`);
console.log(`map-page.ts ${(html.length / 1024).toFixed(0)} KB`);
