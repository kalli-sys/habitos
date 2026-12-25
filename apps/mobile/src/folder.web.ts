import type { Vault } from '@habitos/core';

// En el navegador esta app solo se usa para pruebas: la carpeta vive en la memoria de la página.
export interface Folder { name: string; vault: Vault }
const notes = new Map<string, { at: number; text: string }>(); let clock = Date.now();
(globalThis as { carpeta?: unknown }).carpeta = notes;
const vault: Vault = {
  notes: async () => [...notes].map(([path, n]) => ({ path, at: n.at })), read: async (p) => notes.get(p)?.text ?? '', write: async (p, text) => { notes.set(p, { at: ++clock, text }); return clock; },
  files: async () => new Set(), audioExt: async () => 'm4a', put: async () => {}, take: async () => null,
};
export const canConnect = true;
export const chooseFolder = async (): Promise<Folder | null> => ({ name: 'Prueba', vault });
export const lastFolder = (): Folder | null => (notes.size ? { name: 'Prueba', vault } : null);
export const forgetFolder = (): void => {};
