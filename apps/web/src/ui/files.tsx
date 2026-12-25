'use client';
import { useEffect, useRef, useState } from 'react';
import { FileText, Film, Paperclip, X } from 'lucide-react';
import { fileInfo, MAX_FILE, type Entry } from '@habitos/core';
import { importAudio } from './audio';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { getPhoto, importPhoto, putPhoto, volatile } from './photos';

type Doc = Entry['files'][number];
const toUrl = (b: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error('No se pudo leer el archivo.')); r.readAsDataURL(b); });

/** Reparte lo elegido: las imágenes van con las fotos, los audios con las notas de voz y lo demás como archivo. */
export async function takeIn(list: File[], now: () => Entry, set: (p: Partial<Entry>) => void, toast: (m: string) => void): Promise<void> {
  for (const f of list) {
    try {
      const e = now();
      if (f.type.startsWith('image/')) {
        if (e.photos.length >= 40) throw new Error('Cada entrada admite 40 fotos');
        // Un formato que el navegador no sabe abrir se conserva como archivo.
        const p = await importPhoto(f).catch(() => null);
        if (p) { set({ photos: [...now().photos, p.id] }); continue; }
      } else if (f.type.startsWith('audio/')) {
        if (e.audios.length >= 20) throw new Error('Cada entrada admite 20 audios');
        const c = await importAudio(f); set({ audios: [...now().audios, c] }); continue;
      }
      if (e.files.length >= 20) throw new Error('Cada entrada admite 20 archivos');
      if (f.size > MAX_FILE) throw new Error(`«${f.name}» pesa más de 25 MB.`);
      const id = await putPhoto(await toUrl(f), undefined, false);
      set({ files: [...now().files, { id, name: f.name.slice(-200) || 'Archivo', type: f.type.slice(0, 120), size: f.size }] });
    } catch (x) { toast((x as Error).message); }
  }
  if (volatile) toast('Este navegador no guarda archivos: se perderán al cerrar la página.');
}

/** Un solo botón: en el teléfono abre el menú del sistema con la fototeca, la cámara y los archivos. */
export function AddFiles({ busy, onAdd }: { busy: boolean; onAdd: (f: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return <><button className="icon-btn" aria-label="Agregar imágenes o archivos" title="Agregar imágenes o archivos" disabled={busy} onClick={() => ref.current?.click()}><Paperclip size={20} strokeWidth={1.6} /></button>
    <input ref={ref} type="file" multiple hidden onChange={(x) => { const f = [...(x.target.files ?? [])]; x.target.value = ''; if (f.length) onAdd(f); }} /></>;
}
/** En la computadora también se puede arrastrar o pegar. */
export function useDrop(onAdd: (f: File[]) => void) {
  const [over, setOver] = useState(false);
  return {
    'data-over': over || undefined,
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); },
    onDrop: (e: React.DragEvent) => { const f = [...e.dataTransfer.files]; setOver(false); if (f.length) { e.preventDefault(); onAdd(f); } },
    onPaste: (e: React.ClipboardEvent) => { const f = [...e.clipboardData.files]; if (f.length && !e.clipboardData.types.includes('text/plain')) { e.preventDefault(); onAdd(f); } },
  };
}

export function Docs({ files, onRemove }: { files: Doc[]; onRemove?: (id: string) => void }) {
  const [open, setOpen] = useState<Doc | null>(null);
  if (!files.length) return null;
  return <><ul className="docs">{files.map((f) => { const I = f.type.startsWith('video/') ? Film : FileText; return <li key={f.id}><button onClick={() => setOpen(f)}><I size={21} strokeWidth={1.5} aria-hidden /><span><b>{f.name}</b><small>{fileInfo(f)}</small></span></button>{onRemove && <button className="icon-btn" aria-label={`Quitar ${f.name}`} onClick={() => onRemove(f.id)}><X size={17} /></button>}</li>; })}</ul>
    {open && <Viewer doc={open} onClose={() => setOpen(null)} />}</>;
}

/** Tipos que se pueden abrir en otra ventana sin riesgo. Una página web adjunta nunca se ejecuta: solo se descarga. */
const safe = /^(application\/pdf|image\/(png|jpeg|webp|gif|heic|heif)|video\/|text\/plain$)/;
function Viewer({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const { host } = useUi();
  const [got, setGot] = useState<{ blob: Blob; url: string } | null | undefined>(undefined);
  useEffect(() => {
    let on = true, made = '';
    void getPhoto(doc.id).then((data) => {
      if (!on) return; if (!data) { setGot(null); return; }
      const raw = atob(data.slice(data.indexOf(',') + 1)), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const blob = new Blob([bytes], { type: safe.test(doc.type) ? doc.type : 'application/octet-stream' }); made = URL.createObjectURL(blob); setGot({ blob, url: made });
    });
    return () => { on = false; if (made) URL.revokeObjectURL(made); };
  }, [doc]);
  const pdf = doc.type === 'application/pdf', text = /^text\/(plain|markdown|csv)$/.test(doc.type) || /\.(txt|md|csv)$/i.test(doc.name), video = doc.type.startsWith('video/');
  return (
    <Sheet title={doc.name} onClose={onClose}><div className="form doc-view">
      {got === undefined && <p className="muted" role="status">Abriendo…</p>}{got === null && <p className="muted">Este archivo no está en este dispositivo.</p>}
      {got && (pdf ? <Pdf blob={got.blob} /> : text ? <Plain blob={got.blob} /> : video ? <video src={got.url} controls playsInline /> : <p className="muted">{fileInfo(doc)}. {host.files ? 'Descárgalo para abrirlo con su aplicación.' : 'Está guardado. Este tipo de archivo se abre desde la app, no desde la vista previa.'}</p>)}
      {got && host.files && <div className="row"><a className="btn accent" href={got.url} download={doc.name}>Descargar</a>{safe.test(doc.type) && <a className="btn" href={got.url} target="_blank" rel="noreferrer">Abrir aparte</a>}</div>}
    </div></Sheet>
  );
}
function Plain({ blob }: { blob: Blob }) {
  const [text, setText] = useState('');
  useEffect(() => { let on = true; void blob.slice(0, 200_000).text().then((t) => { if (on) setText(t); }); return () => { on = false; }; }, [blob]);
  return <pre>{text}</pre>;
}
/** Dibuja el PDF dentro de la app. El lector se carga solo la primera vez que hace falta. */
function Pdf({ blob }: { blob: Blob }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'load' | 'ok' | 'bad'>('load'), [max, setMax] = useState(12), [total, setTotal] = useState(0);
  useEffect(() => {
    let on = true, close = () => {};
    void (async () => {
      const [lib, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs')]);
      (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
      const task = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), disableFontFace: true, useSystemFonts: false }); close = () => { void task.destroy(); };
      const pdf = await task.promise; if (!on) return; setTotal(pdf.numPages);
      const w = Math.min(1400, (box.current?.clientWidth ?? 360) * Math.min(2.5, devicePixelRatio));
      for (let n = box.current!.childElementCount + 1; n <= Math.min(max, pdf.numPages) && on; n++) {
        const page = await pdf.getPage(n), size = page.getViewport({ scale: 1 }), view = page.getViewport({ scale: w / size.width }), c = document.createElement('canvas');
        c.width = Math.round(view.width); c.height = Math.round(view.height); c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Página ${n} de ${pdf.numPages}`);
        await page.render({ canvas: c, viewport: view }).promise; if (on) { box.current!.append(c); setState('ok'); }
      }
    })().catch(() => { if (on) setState('bad'); });
    return () => { on = false; close(); };
  }, [blob, max]);
  return <>{state === 'load' && <p className="muted" role="status">Abriendo…</p>}{state === 'bad' && <p className="muted">No se pudo mostrar este PDF aquí. El archivo sigue guardado.</p>}<div className="pdf" ref={box} />{total > max && state === 'ok' && <button className="btn" onClick={() => setMax(max + 12)}>Ver más páginas</button>}</>;
}
