import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { InkPage, InkStart, OwnPaper, ToInk } from '@habitos/core';
import { Ink, type InkFiles } from '../src/ui/Ink';
import { pdfOf } from '../src/ui/pdf';

// La pantalla para escribir a mano dentro de una página propia: así la app móvil usa la misma que la web.
// Los archivos viven en la app; aquí solo se piden y se entregan.
const KEY = 'habitos.lapiz', w = window as unknown as { ReactNativeWebView?: { postMessage(t: string): void } };
const send = (ink: string, value: unknown = null, n = 0) => { const text = JSON.stringify({ ink, value, n }); if (w.ReactNativeWebView) w.ReactNativeWebView.postMessage(text); else parent.postMessage(text, '*'); };

// Algunos teléfonos con Android viejo no la traen.
if (!crypto.randomUUID) Object.assign(crypto, { randomUUID: () => { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6]! & 15) | 64; b[8] = (b[8]! & 63) | 128; const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; } });

const waiting = new Map<number, { ok: (v?: string) => void; fail: (e: Error) => void }>(); let count = 0;
const ask = (what: string, value: unknown) => new Promise<string | undefined>((ok, fail) => { waiting.set(++count, { ok, fail }); send(what, value, count); });
const base64 = (b: Blob) => new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => fail(new Error('No se pudo preparar la hoja.')); r.readAsDataURL(b); });
const png = async (c: HTMLCanvasElement) => { const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png')); if (!b) throw new Error('No se pudo preparar la hoja.'); return base64(b); };
const files: InkFiles = {
  get: (id) => ask('get', id),
  put: (json, id) => ask('put', { id, json }),
  photo: (id) => ask('photo', id),
  pick: async (limit) => JSON.parse((await ask('pick', limit)) ?? '[]') as { id: string; w: number; h: number }[],
  map: async () => JSON.parse((await ask('map', null)) ?? 'null') as { id: string; w: number; h: number } | null,
  share: async (pages, kind) => { await ask('share', { kind, data: kind === 'pdf' ? await base64(await pdfOf(pages)) : await png(pages[0]!) }); },
};

// Este almacén no dura en todos los teléfonos: las preferencias las guarda la app.
const memory = new Map<string, string>();
Object.defineProperty(window, 'localStorage', { value: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v); if (k === KEY) send('prefs', v); } } });

function Page({ start }: { start: InkStart }) {
  const [msg, setMsg] = useState<{ text: string; undo?: () => void } | null>(null);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
  const [notify] = useState(() => (text: string, undo?: () => void) => setMsg({ text, undo })), [pages] = useState(() => (p: InkPage[]) => send('pages', p));
  const [mine, setMine] = useState(start.own), own = { list: mine, save: async (p: OwnPaper) => { await ask('own', p); setMine((l) => [...l.filter((x) => x.id !== p.id), p]); }, remove: (id: string) => { send('disown', id); setMine((l) => l.filter((x) => x.id !== id)); } };
  return <><Ink start={start.pages} at={start.at} first={start.first} own={own} files={files} onPages={pages} onDone={() => send('done')} notify={notify} />
    <div className="toast-area"><div role="status">{msg && <div className="toast"><span>{msg.text}</span>{msg.undo && <button onClick={() => { msg.undo!(); setMsg(null); }}>Deshacer</button>}</div>}</div></div></>;
}

let started = false;
const act = (m: ToInk) => {
  if (m.do === 'start') {
    if (started) return; started = true;
    document.documentElement.dataset.mode = m.start.theme; document.documentElement.dataset.palette = m.start.palette; if (m.start.still) document.documentElement.dataset.motion = 'reduced';
    if (m.start.pictures) files.picture = async (page, id) => ask('picture', { id, data: await png(page) });
    if (m.start.prefs) memory.set(KEY, m.start.prefs);
    createRoot(document.getElementById('root')!).render(<Page start={m.start} />);
  } else if (m.do === 'answer') { const x = waiting.get(m.n); waiting.delete(m.n); if (m.error) x?.fail(new Error(m.error)); else x?.ok(m.value); }
  else if (m.do === 'save') dispatchEvent(new Event('pagehide'));
  else document.querySelector<HTMLButtonElement>('.inked header .btn.accent')?.click();
};
Object.assign(window, { habitosPage: act });
// En el navegador llega por mensajes; solo se atiende a quien contiene esta página.
addEventListener('message', (e) => { if (parent !== window && e.source === parent) act(e.data as ToInk); });
send('open');
