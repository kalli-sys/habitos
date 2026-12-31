'use client';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { ArrowDownToLine, Pause, Play, X } from 'lucide-react';
import { dotsOf, fieldCols, formatNumber, type Slide } from '@habitos/core';
import { useUi } from './context';
import { usePhoto } from './photos';
import { slideImage } from './story-image';

const still = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** La cifra sube hasta su valor. */
function Count({ to }: { to: number }) {
  const [n, setN] = useState(() => (still() ? to : 0));
  useEffect(() => {
    if (still()) return;
    let id = 0; const start = performance.now(), step = (t: number) => { const k = Math.min(1, (t - start) / 1100); setN(Math.round(to * (1 - (1 - k) ** 4))); if (k < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }, [to]);
  return <b aria-hidden>{formatNumber(n)}</b>;
}
function Shot({ id }: { id: string }) {
  const url = usePhoto(id);
  return <i style={url ? { backgroundImage: `url("${url}")` } : undefined} />;
}
function Bars({ s }: { s: Slide }) {
  const { rows, cols } = dotsOf(s);
  return <div className="st-dots" data-many={cols.length > 12} aria-hidden>{cols.map((c, i) => <span key={i} style={{ animationDelay: `${0.25 + i * 0.03}s` }}>{Array.from({ length: rows }, (_, k) => <i key={k} data-on={k < c.on} />)}<small>{cols.length > 12 && i % 7 ? '' : c.label}</small></span>)}</div>;
}
function Field({ days }: { days: boolean[] }) {
  const cols = fieldCols(days.length), rows = Math.ceil(days.length / cols);
  return <svg className="st-field" viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="xMinYMax meet" aria-hidden>{days.map((on, i) => <circle key={i} data-on={on} cx={(i % cols) + 0.4} cy={Math.floor(i / cols) + 0.5} r={on ? 0.32 : 0.1} style={{ animationDelay: `${0.1 + Math.floor(i / cols) * 0.05}s` }} />)}</svg>;
}
export function SlideView({ s, children }: { s: Slide; children?: ReactNode }) {
  const photo = s.photos?.length === 1;
  return (
    <div className="st-slide" data-photo={photo} data-kind={s.id === 'cover' ? 'cover' : undefined}>
      {photo && <div className="st-back"><Shot id={s.photos![0]!} /></div>}
      {s.photos && s.photos.length > 1 && <div className="st-grid" data-n={s.photos.length}>{s.photos.map((p) => <Shot key={p} id={p} />)}</div>}
      {s.field && <Field days={s.field} />}
      <div className="st-text"><p className="st-over">{s.over}</p>
        {s.value !== undefined && <p className="st-num"><Count to={s.value} /><span className="sr">{formatNumber(s.value)}</span> <span>{s.unit}</span></p>}
        {s.title && <h2>{s.title}</h2>}{s.text && <p className="st-words">{s.text}</p>}
        {s.bars && <Bars s={s} />}
        {s.rows && <ul className="st-rows">{s.rows.map((r, i) => <li key={r.label} style={{ animationDelay: `${0.3 + i * 0.09}s` }}><span>{r.label}</span>{r.value && <em>{r.value}</em>}{r.share !== undefined && <span className="bar"><i style={{ width: `${r.share * 100}%` }} /></span>}</li>)}</ul>}
        {s.note && <p className="st-note">{s.note}</p>}{children}</div>
    </div>
  );
}

/** Presentación a pantalla completa. Avanza sola; se toca para seguir, se mantiene para detener y también responde al teclado. */
export function Story({ slides, name, onClose, onEntry, end }: { slides: Slide[]; name: string; onClose: () => void; onEntry?: (id: string) => void; /** Lo que sigue, en la última tarjeta. */ end?: ReactNode }) {
  const { host, toast } = useUi();
  const box = useRef<HTMLDialogElement>(null), press = useRef<{ x: number; t: number } | null>(null);
  const [n, setN] = useState(0), [hold, setHold] = useState(false), [paused, setPaused] = useState(false), [busy, setBusy] = useState(false), s = slides[n]!;
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); }, []);
  const go = (by: number) => setN((x) => Math.max(0, Math.min(slides.length - 1, x + by)));
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === ' ' && !(e.target as HTMLElement).closest('button')) setPaused(!paused); else return;
    e.preventDefault();
  });
  useEffect(() => { const f = (e: KeyboardEvent) => key(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  async function keep() {
    setBusy(true);
    try {
      const file = `${name.toLocaleLowerCase('es').replace(/[^\p{L}\p{N}]+/gu, '-')}-${n + 1}.png`, blob = await slideImage(s);
      if (host.save) await host.save(file, blob);
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); }
      toast('Tarjeta guardada');
    } catch (e) { toast((e as Error).message || 'No se pudo guardar la tarjeta.'); }
    setBusy(false);
  }
  const free = (e: React.PointerEvent) => !(e.target as HTMLElement).closest('button,a');
  return (
    <dialog ref={box} className="story" aria-label={name} onClose={onClose}><div className="st-box" data-hold={hold || paused || busy}
      onPointerDown={(e) => { if (e.button || !free(e)) return; press.current = { x: e.clientX, t: e.timeStamp }; setHold(true); }} onPointerCancel={() => { press.current = null; setHold(false); }}
      onPointerUp={(e) => { const p = press.current; press.current = null; setHold(false); if (!p || e.timeStamp - p.t > 320 || Math.abs(e.clientX - p.x) > 60) { if (p && Math.abs(e.clientX - p.x) > 60) go(e.clientX < p.x ? 1 : -1); return; } const r = e.currentTarget.getBoundingClientRect(); go(e.clientX - r.left < r.width * 0.32 ? -1 : 1); }}>
      <SlideView key={s.id} s={s}>{s.entry && onEntry && <button className="btn st-open" onClick={() => onEntry(s.entry!)}>Abrir la entrada</button>}{s.last && end}</SlideView>
      <div className="st-head"><div className="st-steps" aria-hidden>{slides.map((x, i) => <i key={x.id} data-at={i < n ? 'past' : i === n ? 'now' : undefined}>{i === n && !s.last && <b key={n} style={{ animationDuration: `${s.text || s.rows ? 9 : 6.5}s` }} onAnimationEnd={() => go(1)} />}</i>)}</div>
        <div className="st-tools"><span role="status" className="mono">{n + 1} de {slides.length}</span>
          {(host.save || host.files) && <button className="icon-btn" aria-label="Guardar esta tarjeta como imagen" title="Guardar como imagen" disabled={busy} onClick={() => void keep()}><ArrowDownToLine size={20} strokeWidth={1.7} /></button>}
          <button className="icon-btn" aria-label={paused ? 'Continuar' : 'Pausar'} title={paused ? 'Continuar' : 'Pausar'} onClick={() => setPaused(!paused)}>{paused ? <Play size={19} strokeWidth={1.7} /> : <Pause size={19} strokeWidth={1.7} />}</button>
          <button className="icon-btn" aria-label="Cerrar" title="Cerrar" onClick={() => box.current?.close()}><X size={21} strokeWidth={1.7} /></button></div></div>
      <div className="sr"><button onClick={() => go(-1)} disabled={!n}>Tarjeta anterior</button><button onClick={() => go(1)} disabled={n === slides.length - 1}>Tarjeta siguiente</button></div>
    </div></dialog>
  );
}
