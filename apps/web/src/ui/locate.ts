'use client';
import { useCallback } from 'react';
import { LocateError, roundGeo, type Geo } from '@habitos/core';
import { useUi } from './context';

/** Pide la posición una sola vez. El navegador pregunta antes; nunca se queda siguiendo. */
export function readPosition(): Promise<Geo> {
  return new Promise((done, fail) => {
    if (!navigator.geolocation) { fail(new LocateError('off')); return; }
    navigator.geolocation.getCurrentPosition((p) => done(roundGeo({ lat: p.coords.latitude, lng: p.coords.longitude })), (e) => fail(new LocateError(e.code === 1 ? 'denied' : e.code === 3 ? 'slow' : 'off')), { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 });
  });
}
/** Con aviso si no se pudo; `quiet` lo omite, para no interrumpir a quien escribe. */
export function useLocate(): (quiet?: boolean) => Promise<Geo | null> {
  const { toast, host } = useUi();
  return useCallback(async (quiet) => { try { return await readPosition(); } catch (e) { if (!quiet) toast(host.locateNote ?? (e as Error).message); return null; } }, [toast, host]);
}
