import Storage from 'expo-sqlite/kv-store';
import { randomUUID } from 'expo-crypto';
import { createStore } from '@habitos/core';

/** Los datos viven en SQLite dentro del dispositivo. */
export const store = createStore({ get: (k) => Storage.getItemSync(k), set: (k, v) => Storage.setItemSync(k, v) }, { uuid: randomUUID });
export { randomUUID };
