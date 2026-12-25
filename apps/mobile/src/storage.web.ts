import { createStore } from '@habitos/core';

export const randomUUID = () => crypto.randomUUID();
export const store = createStore({ get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) }, { uuid: randomUUID });
