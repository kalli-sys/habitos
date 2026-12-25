import { createStore } from '@habitos/core';

export const randomUUID = () => crypto.randomUUID();
export const store = createStore({ get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) }, { uuid: randomUUID });
export const prefs = { get: (k: string) => { try { return localStorage.getItem(`habitos.${k}`); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(`habitos.${k}`, v); } catch { /* sin espacio: solo se pierde la preferencia */ } } };
