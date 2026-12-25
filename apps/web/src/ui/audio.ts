'use client';
import { useEffect, useRef, useState } from 'react';
import { MAX_AUDIO_SECONDS } from '@habitos/core';
import { putPhoto } from './photos';

export interface Clip { id: string; seconds: number }
const toUrl = (b: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error('No se pudo leer el audio.')); r.readAsDataURL(b); });

/** Guarda un audio elegido o grabado junto a las fotos, en este dispositivo. */
export async function importAudio(b: Blob, seconds?: number, id?: string): Promise<Clip> {
  if (!b.type.startsWith('audio/')) throw new Error('Ese archivo no es un audio.');
  if (b.size > 25_000_000) throw new Error('El audio pesa más de 25 MB. Elige uno más corto.');
  const url = await toUrl(b);
  return { id: await putPhoto(url, id), seconds: seconds ?? await length(url) };
}
const length = (url: string) => new Promise<number>((ok) => { const a = new Audio(); a.onloadedmetadata = () => ok(Number.isFinite(a.duration) ? a.duration : 0); a.onerror = () => ok(0); a.src = url; });

/** Pide el micrófono solo al empezar a grabar y lo suelta al terminar. */
export function useRecorder(onClip: (c: Clip) => void, onError: (m: string) => void) {
  const [seconds, setSeconds] = useState<number | null>(null);
  const rec = useRef<{ r: MediaRecorder; stop: (keep: boolean) => void } | null>(null), done = useRef(onClip);
  useEffect(() => { done.current = onClip; });
  useEffect(() => () => rec.current?.stop(true), []);
  async function start() {
    if (rec.current) return;
    let mic: MediaStream;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { onError('No hay acceso al micrófono aquí. Puedes elegir un audio ya grabado.'); return; }
    const parts: Blob[] = [], r = new MediaRecorder(mic), began = Date.now();
    const spent = () => (Date.now() - began) / 1000;
    let keep = true, length = 0;
    const tick = setInterval(() => { setSeconds(spent()); if (spent() >= MAX_AUDIO_SECONDS) rec.current?.stop(true); }, 250);
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => {
      mic.getTracks().forEach((t) => t.stop());
      if (keep && parts.length) void importAudio(new Blob(parts, { type: r.mimeType || 'audio/mp4' }), length).then((c) => done.current(c)).catch((e: Error) => onError(e.message));
    };
    rec.current = { r, stop: (k) => { keep = k; length = spent(); clearInterval(tick); rec.current = null; setSeconds(null); if (r.state !== 'inactive') r.stop(); } };
    r.start(); setSeconds(0);
  }
  return { seconds, start, stop: () => rec.current?.stop(true), cancel: () => rec.current?.stop(false) };
}
