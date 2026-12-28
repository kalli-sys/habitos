import { requireOptionalNativeModule } from 'expo';
import { Directory, File } from 'expo-file-system';
import { Platform } from 'react-native';
import { inRecord, inVault, VAULT_DIR, VAULT_FILES, type Vault } from '@habitos/core';
import { readMedia, takeMedia } from './photos';
import { prefs } from './storage';

/** iOS olvida la carpeta al cerrar la app; este módulo propio (modules/carpeta) la recuerda. Android ya lo hace. */
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<{ pick(): Promise<string | null>; resume(): string | null; forget(): void }>('Carpeta') : null;
export interface Folder { name: string; vault: Vault }
/** En Android la dirección trae la ruta completa codificada en su última parte. */
const nameOf = (x: { uri: string }) => decodeURIComponent(x.uri.replace(/\/$/, '').split('/').pop()!).split(Platform.OS === 'android' ? /[/:]/ : '/').pop()!;
const saf = (d: Directory) => d.uri.startsWith('content:');
const child = (d: Directory, name: string) => d.list().find((x): x is Directory => x instanceof Directory && nameOf(x) === name);
const makeDir = (d: Directory, name: string) => child(d, name) ?? d.createDirectory(name);
const makeFile = (d: Directory, name: string) => { if (saf(d)) return d.createFile(name, 'application/octet-stream'); const f = new File(d, name); if (!f.exists) f.create(); return f; };
const pause = () => new Promise<void>((ok) => { setTimeout(ok, 0); });

/** Escribe todo el contenido. Algunos Android no recortan el archivo si lo nuevo es más corto: entonces se crea otra vez. */
async function fill(dir: Directory, f: File, data: string | Uint8Array): Promise<File> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  await f.write(bytes); if (f.size === bytes.length) return f;
  if (!saf(dir)) throw new Error('No se pudo guardar una nota. Revisa el espacio disponible.');
  const name = nameOf(f); f.delete(); const next = dir.createFile(name, 'application/octet-stream'); await next.write(bytes); return next;
}

function open(root: Directory): Folder {
  const seen = new Map<string, { dir: Directory; file: File }>(); let elsewhere: Map<string, File> | null = null;
  const home = () => (nameOf(root) === VAULT_DIR ? root : makeDir(root, VAULT_DIR));
  async function walk(d: Directory, on: (f: File, path: string, dir: Directory) => void, at = '', deep = 0): Promise<void> {
    await pause();
    for (const x of d.list()) {
      const n = nameOf(x);
      // iCloud deja «.nota.md.icloud» en lugar de lo que todavía no descarga.
      if (x instanceof File) { if (!n.startsWith('.') || n.endsWith('.icloud')) on(x, at + n, d); } else if (!n.startsWith('.') && deep < 12) await walk(x, on, `${at}${n}/`, deep + 1);
    }
  }
  const dirs = new Map<string, Directory>();
  /** La subcarpeta de una nota nueva; se crea si falta. */
  const folderAt = (parts: string[]) => parts.reduce((d, name, i) => { const key = parts.slice(0, i + 1).join('/'), next = dirs.get(key) ?? makeDir(d, name); dirs.set(key, next); return next; }, home());
  const at = (path: string) => { const x = seen.get(path); if (!x) throw new Error('Una nota ya no está en la carpeta. Vuelve a sincronizar.'); return x; };
  const vault: Vault = {
    async notes() {
      if (!root.exists) throw new Error('No se encontró la carpeta de Obsidian. Vuelve a conectarla.');
      seen.clear(); dirs.clear(); elsewhere = null; const out: Awaited<ReturnType<Vault['notes']>> = [];
      await walk(home(), (file, path, dir) => {
        if (path.startsWith(`${VAULT_FILES}/`)) return;
        const cloud = /^(.*\/|)\.([^/]+\.(?:md|canvas))\.icloud$/i.exec(path);
        if (cloud) out.push({ path: cloud[1]! + cloud[2]!, at: 0, away: true }); else if (inVault(path)) { seen.set(path, { dir, file }); out.push({ path, at: inRecord(path) ? 0 : file.modificationTime ?? 0 }); }
      });
      return out;
    },
    read: (path) => at(path).file.text(),
    async write(path, text) {
      const old = seen.get(path), parts = path.split('/'), name = parts.pop()!, dir = old?.dir ?? folderAt(parts), file = await fill(dir, old?.file ?? makeFile(dir, name), text);
      seen.set(path, { dir, file }); return file.modificationTime ?? Date.now();
    },
    async files() { const d = child(home(), VAULT_FILES), out = new Set<string>(); if (d) await walk(d, (_, path) => out.add(path.replace(/^\.(.+)\.icloud$/, '$1'))); return out; },
    audioExt: async () => 'm4a',
    async put(f) { const data = await readMedia(f.kind, f.id); if (!data) return; const d = makeDir(home(), VAULT_FILES); await fill(d, makeFile(d, f.name), data); },
    async take(name, id) {
      if (!elsewhere) { const all = new Map<string, File>(); await walk(root, (f, path) => { const n = path.split('/').pop()!; if (!all.has(n) || path.includes(`${VAULT_FILES}/`)) all.set(n, f); }); elsewhere = all; }
      const f = elsewhere.get(name); return f ? takeMedia(name, f.size, () => f.bytes(), id) : null;
    },
  };
  return { name: nameOf(root), vault };
}

export const canConnect = true;
/** Abre el selector del sistema. null si la persona cancela. */
export async function chooseFolder(): Promise<Folder | null> {
  if (native) { const uri = await native.pick(); return uri ? open(new Directory(uri)) : null; }
  let d: Directory; try { d = await Directory.pickDirectoryAsync(); } catch (x) { if (/cancel/i.test(`${(x as { code?: string }).code} ${(x as Error).message}`)) return null; throw new Error('No se pudo abrir esa carpeta.'); }
  if (Platform.OS === 'android') prefs.set('carpeta', d.uri); return open(d);
}
/** La carpeta de la última vez, si el sistema todavía da permiso. */
export function lastFolder(): Folder | null {
  try { const uri = native ? native.resume() : Platform.OS === 'android' ? prefs.get('carpeta') : null; if (!uri) return null; const d = new Directory(uri); return d.exists ? open(d) : null; } catch { return null; }
}
export function forgetFolder(): void { if (native) native.forget(); else prefs.set('carpeta', ''); }
