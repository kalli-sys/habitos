import { inVault, VAULT_DIR, VAULT_FILES, type Vault, type VaultConnection } from '@habitos/core';
import { attachment, audioExt, keep, skip } from './vault';

/** Lo que Habitos usa de la app de escritorio de Claude: archivos, permiso, icono y el botón para instalarse. */
interface DirEntry { name: string; isFile: boolean; isDirectory: boolean }
interface Files {
  readFile(path: string, encoding: 'utf8'): Promise<string>; readFile(path: string): Promise<Uint8Array<ArrayBuffer>>;
  writeFile(path: string, data: string | Uint8Array): Promise<void>; readdir(path: string): Promise<DirEntry[]>; stat(path: string): Promise<{ size: number; mtimeMs: number }>;
  exists(path: string): Promise<boolean>; mkdir(path: string, o?: { recursive?: boolean }): Promise<void>;
}
type Granted = 'granted' | 'prompt' | 'denied' | 'unavailable';
export interface Desktop {
  install?: { state(): Promise<'available' | 'installed' | 'unavailable'>; request(): Promise<string>; open?(): Promise<string> };
  fs?: Files; os?: { platform(): Promise<string> }; app?: { dock: { setIcon(png: string): Promise<unknown> } };
  permissions?: { state(n: 'full-access'): Promise<Granted>; request(n: 'full-access'[]): Promise<Record<string, Granted>>; manage(): Promise<void> };
}
export interface VaultPlace { name: string; path: string }

const PATH = 'habitos.obsidian.ruta', DENIED = 'Falta permiso para usar tus archivos.';
const gone = (x: unknown) => /^(ENOENT|ENOTDIR)/.test((x as Error).message);
/** Los avisos de la app de Claude llegan como «CÓDIGO: detalle» en inglés. */
export const plainError = (x: unknown) => { const m = (x as Error).message ?? ''; return /^(EPERM|EACCES)/.test(m) ? DENIED : /^ENOENT/.test(m) ? 'No se encontró la carpeta de tu bóveda.' : /^ENOSPC/.test(m) ? 'No queda espacio en el disco.' : /^E[A-Z]+\b/.test(m) ? 'No se pudo usar la carpeta de tu bóveda.' : m || 'No se pudo usar la carpeta de tu bóveda.'; };
export const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;
const joiner = (root: string) => { const sep = root.includes('\\') ? '\\' : '/', base = root.replace(/[\\/]+$/, ''); return (...parts: string[]) => [base, ...parts.flatMap((p) => p.split('/')).filter(Boolean)].join(sep); };

/** Una bóveda en el disco. Todo lo que se escribe queda dentro de su carpeta «Habitos». */
export function desktopVault(fs: Files, root: string): Vault {
  const at = joiner(root), own = baseName(root) === VAULT_DIR ? '' : VAULT_DIR, home = (p = '') => at(own, p); let index: Map<string, string> | null = null;
  const safe = (p: string) => { if (p.split('/').some((x) => !x || x === '..' || x === '.' || /[\\:]/.test(x))) throw new Error('Una nota tiene un nombre que no se puede guardar.'); return home(p); };
  const calm = <T,>(p: Promise<T>) => p.catch((x: unknown) => { throw new Error(plainError(x)); });
  async function walk(dir: string, on: (path: string, full: string) => void, to: (p: string) => string, deep = 0): Promise<void> {
    const list = await fs.readdir(to(dir)).catch((x: unknown) => { if (gone(x)) return []; throw x; });
    for (const e of list) { if (skip(e.name)) continue; const p = dir ? `${dir}/${e.name}` : e.name; if (e.isFile) on(p, to(p)); else if (e.isDirectory && deep < 12) await walk(p, on, to, deep + 1); }
  }
  async function save(path: string, data: string | Uint8Array) { const to = safe(path); await fs.mkdir(to.replace(/[\\/][^\\/]+$/, ''), { recursive: true }); await fs.writeFile(to, data); return (await fs.stat(to)).mtimeMs; }
  return {
    notes: () => calm((async () => {
      if (!(await fs.exists(at()))) throw new Error('No se encontró la carpeta de tu bóveda. Vuelve a conectarla.');
      index = null; const found: { path: string; full: string }[] = []; await walk('', (path, full) => { if (inVault(path)) found.push({ path, full }); }, home);
      // Del registro no hace falta la fecha: solo la app lo escribe.
      return Promise.all(found.map(async ({ path, full }) => ({ path, at: path.startsWith('Registro/') ? 0 : (await fs.stat(full)).mtimeMs })));
    })()),
    read: (p) => calm(fs.readFile(safe(p), 'utf8')), write: (p, text) => calm(save(p, text)),
    files: () => calm((async () => { const out = new Set<string>(); await walk('', (p) => out.add(p), (p) => home(p ? `${VAULT_FILES}/${p}` : VAULT_FILES)); return out; })()),
    audioExt, put: (f, e) => calm((async () => { const data = await attachment(f, e); if (data) await save(`${VAULT_FILES}/${f.name}`, data); })()),
    take: (name, id) => calm((async () => {
      let from = home(`${VAULT_FILES}/${name}`);
      if (!(await fs.exists(from))) { if (!index) { const all = new Map<string, string>(); await walk('', (p, full) => { const n = p.split('/').pop()!; if (!all.has(n)) all.set(n, full); }, (p) => at(p)); index = all; } from = index.get(name) ?? ''; }
      return from ? keep(new Blob([await fs.readFile(from)]), name, id) : null;
    })()),
  };
}

const allowed = async (d: Desktop) => (await d.permissions?.state('full-access').catch(() => 'unavailable' as const)) === 'granted';
/** Pide el permiso; solo al tocar un botón. */
async function ask(d: Desktop) {
  if (await allowed(d)) return;
  if ((await d.permissions!.state('full-access')) === 'denied') await d.permissions!.manage(); else await d.permissions!.request(['full-access']);
  if (!(await allowed(d))) throw new Error(DENIED);
}
/** Las bóvedas que Obsidian conoce en esta computadora, la más reciente primero. */
export async function findVaults(d: Desktop): Promise<VaultPlace[]> {
  await ask(d); const os = await d.os!.platform(), file = { win32: '~/AppData/Roaming/obsidian/obsidian.json', darwin: '~/Library/Application Support/obsidian/obsidian.json' }[os] ?? '~/.config/obsidian/obsidian.json';
  try {
    const list = Object.values((JSON.parse(await d.fs!.readFile(file, 'utf8')) as { vaults?: Record<string, { path?: unknown; ts?: number }> }).vaults ?? {}).filter((v): v is { path: string; ts?: number } => typeof v.path === 'string').sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
    const there = await Promise.all(list.map((v) => d.fs!.exists(v.path).catch(() => false))); return list.filter((_, i) => there[i]).map((v) => ({ name: baseName(v.path), path: v.path }));
  } catch { return []; }
}
export async function connectDesktop(link: VaultConnection, d: Desktop, path: string) {
  await ask(d); const root = path.trim().replace(/^"(.*)"$/, '$1'); if (!root) throw new Error('Escribe la ruta de tu bóveda.');
  if (!(await d.fs!.readdir(root).then(() => true, () => false))) throw new Error('No se encontró esa carpeta. Revisa la ruta.');
  try { localStorage.setItem(PATH, root); } catch { /* se elegirá otra vez */ }
  await link.connect(desktopVault(d.fs!, root), baseName(root), true);
}
/** Retoma la bóveda anterior. Sin `press` nunca abre el diálogo de permiso. */
export async function resumeDesktop(link: VaultConnection, d: Desktop, press = false) {
  if (!link.status.on) return; const root = localStorage.getItem(PATH); if (!root) return;
  if (press) await ask(d); else if (!(await allowed(d))) { link.pause(); return; }
  if (link.status.paused) await link.connect(desktopVault(d.fs!, root), baseName(root), false); else await link.run();
}
