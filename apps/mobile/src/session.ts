import * as Secure from 'expo-secure-store';

// La sesión va en el llavero del sistema. Se parte en trozos porque algunos Android limitan cada valor a 2 KB.
const PART = 1800, key = (k: string, i: number) => `${k.replace(/[^\w.-]/g, '_')}.${i}`, opts = { keychainAccessible: Secure.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
async function count(k: string) { return Number(await Secure.getItemAsync(key(k, -1), opts)) || 0; }
export const sessionStore = {
  async getItem(k: string): Promise<string | null> { const n = await count(k); if (!n) return null; const all = await Promise.all(Array.from({ length: n }, (_, i) => Secure.getItemAsync(key(k, i), opts))); if (all.some((x) => x === null)) return null; try { return decodeURIComponent(all.join('')); } catch { return null; } },
  async setItem(k: string, v: string): Promise<void> {
    // Solo ASCII por trozo: así un carácter nunca pasa de un byte.
    const text = encodeURIComponent(v), n = Math.ceil(text.length / PART), old = await count(k);
    for (let i = 0; i < n; i++) await Secure.setItemAsync(key(k, i), text.slice(i * PART, (i + 1) * PART), opts);
    await Secure.setItemAsync(key(k, -1), String(n), opts); for (let i = n; i < old; i++) await Secure.deleteItemAsync(key(k, i), opts);
  },
  async removeItem(k: string): Promise<void> { const n = await count(k); await Secure.deleteItemAsync(key(k, -1), opts); for (let i = 0; i < n; i++) await Secure.deleteItemAsync(key(k, i), opts); },
};
