'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { clock } from '@habitos/core';
import type { InkFiles } from './Ink';
import { pdfOf } from './pdf';
import { getPhoto, importPhoto, putPhoto, usePhoto } from './photos';

export function Shot({ id, label, more = 0, onClick }: { id: string; label: string; more?: number; onClick: () => void }) {
  const url = usePhoto(id);
  return <button className="shot" aria-label={label} onClick={onClick} style={url ? { backgroundImage: `url("${url}")` } : undefined}>{url === '' && <small className="muted">No está en este dispositivo</small>}{more > 0 && <em>+{more}</em>}</button>;
}

export function Clip({ id, seconds }: { id: string; seconds: number }) {
  const url = usePhoto(id), ref = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false), [at, setAt] = useState(0);
  if (url === '') return <p className="muted">Este audio no está en este dispositivo.</p>;
  const toggle = () => { const a = ref.current; if (a) { if (a.paused) void a.play().catch(() => {}); else a.pause(); } };
  return (
    <div className="voice"><button aria-label={on ? 'Pausar nota de voz' : 'Reproducir nota de voz'} onClick={toggle}>{on ? <Pause size={18} /> : <Play size={18} />}</button>
      <input type="range" aria-label="Posición de la nota de voz" min={0} max={Math.max(0.1, seconds)} step={0.1} value={Math.min(at, seconds)} style={{ '--at': `${Math.min(100, (at / Math.max(0.1, seconds)) * 100)}%` } as React.CSSProperties} onChange={(x) => { const n = Number(x.target.value); if (ref.current) ref.current.currentTime = n; setAt(n); }} /><span>{clock(on || at ? at : seconds)}</span>
      <audio ref={ref} preload="metadata" src={url ?? undefined} onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0); }} onTimeUpdate={(x) => setAt(x.currentTarget.currentTime)} /></div>
  );
}

export function Viewer({ photos, at, onMove, onClose }: { photos: string[]; at: number; onMove: (n: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), url = usePhoto(photos[at]), from = useRef(0);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const go = (d: number) => { const n = at + d; if (n >= 0 && n < photos.length) onMove(n); };
  return (
    <dialog ref={ref} className="viewer" aria-label={`Foto ${at + 1} de ${photos.length}`} onClose={onClose} onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }} onPointerDown={(e) => { from.current = e.clientX; }} onPointerUp={(e) => { const d = e.clientX - from.current; if (Math.abs(d) > 50) go(d < 0 ? 1 : -1); }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- foto guardada en el dispositivo */}
      {url && <img src={url} alt={`Foto ${at + 1}`} draggable={false} />}
      <button className="round" aria-label="Cerrar" onClick={() => ref.current?.close()}><X size={20} /></button>
      {photos.length > 1 && <div className="row"><button className="round" aria-label="Foto anterior" disabled={!at} onClick={() => go(-1)}><ChevronLeft size={20} /></button><span className="mono">{at + 1}/{photos.length}</span><button className="round" aria-label="Foto siguiente" disabled={at === photos.length - 1} onClick={() => go(1)}><ChevronRight size={20} /></button></div>}
    </dialog>
  );
}

/** Las hojas se guardan junto a las fotos y los audios, fuera del estado. */
export const inkFiles: InkFiles = {
  get: getPhoto, put: putPhoto, photo: getPhoto,
  // El selector se crea en el mismo toque; Safari no lo abre si llega después.
  pick: (limit) => new Promise((ok, bad) => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, hidden: true }), end = () => i.remove(); document.body.append(i);
    i.addEventListener('cancel', () => { end(); ok([]); });
    i.addEventListener('change', () => { const list = [...(i.files ?? [])].slice(0, limit); end(); void (async () => { const out = []; for (const f of list) out.push(await importPhoto(f)); return out; })().then(ok, bad); });
    i.click();
  }),
  async share(pages, kind) {
    const blob = kind === 'pdf' ? await pdfOf(pages) : await new Promise<Blob | null>((ok) => pages[0]!.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('sin imagen');
    const file = new File([blob], `diario.${kind}`, { type: blob.type });
    if (navigator.maxTouchPoints && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    const url = URL.createObjectURL(file); Object.assign(document.createElement('a'), { href: url, download: file.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};
