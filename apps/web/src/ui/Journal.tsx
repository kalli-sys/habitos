'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft, Bold, ChevronLeft, ChevronRight, Heading, Heart, ImagePlus, Italic, List, Mic, Music, Paperclip, Pause, PenLine, Play, Plus, Quote, Signature, RefreshCw, Search, SlidersHorizontal, Square, Type, X, type LucideIcon } from 'lucide-react';
import { INK_READY, addDays, applyFormat, blocksOf, byMonth, clock, dayLabel, entryName, findEntries, formatDay, formatNames, isBlank, monthEnd, monthStart, newEntry, parseTags, plainText, promptFor, sourceAt, tagsOf, weekday, withVersion, type Entry, type Format } from '@habitos/core';
import { Ink, Leaf, type InkFiles } from './Ink';
import { pdfOf } from './pdf';
import { AddFiles, Docs, takeIn, useDrop } from './files';
import { importAudio, useRecorder } from './audio';
import { useUi } from './context';
import { Sheet } from './HabitDialogs';
import { Fold, MOODS, Panel } from './panels';
import { getPhoto, putPhoto, usePhoto } from './photos';

type View = { name: 'list' } | { name: 'read'; id: string } | { name: 'edit'; entry: Entry; isNew: boolean; details?: boolean; /** Hoja que se abre al entrar. */ leaf?: number };
/** Dónde se tocó la entrada: el campo, el lugar del cursor y su altura en la pantalla. */
interface Touch { field: 'title' | 'text'; at: number; top: number }

export function Journal({ mode, compose }: { mode: 'entries' | 'photos' | 'favorites'; /** Verdadero si debe abrir con una entrada nueva. */ compose?: React.RefObject<false | 'text' | 'ink'> }) {
  const { state, today } = useUi();
  const [view, setView] = useState<View>({ name: 'list' });
  const back = () => setView({ name: 'list' }), read = (id: string) => setView({ name: 'read', id });
  const write = (patch: Partial<Entry> = {}, day = today, leaf?: number) => setView({ name: 'edit', entry: newEntry(crypto.randomUUID(), day, patch), isNew: true, leaf });
  const begin = useRef(write);
  useEffect(() => { if (compose?.current) { const ink = compose.current === 'ink'; compose.current = false; begin.current({}, undefined, ink ? 0 : undefined); } }, [compose]);
  /** Pasa de leer a escribir en el mismo toque: así el teclado se abre y el texto no se mueve de lugar. */
  function touch(entry: Entry, t: Touch | 'details' | number) {
    flushSync(() => setView({ name: 'edit', entry, isNew: false, details: t === 'details', leaf: typeof t === 'number' ? t : undefined }));
    if (typeof t !== 'object') return;
    const el = document.getElementById(`j-${t.field}`) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!el) return;
    el.focus({ preventScroll: true }); el.setSelectionRange(t.at, t.at); window.scrollBy(0, el.getBoundingClientRect().top - t.top);
  }
  const place = view.name === 'list' ? '' : view.name === 'read' ? view.id : view.entry.id;
  useEffect(() => { window.scrollTo(0, 0); }, [place, view.name]);
  if (view.name === 'edit') return <Editor key={view.entry.id} start={view.entry} isNew={view.isNew} details={view.details} leaf={view.leaf} onDone={(id) => (id ? read(id) : back())} />;
  const entry = view.name === 'read' && state.entries.find((e) => e.id === view.id);
  if (entry) return <Reader entry={entry} onBack={back} onEdit={(t) => touch(entry, t)} />;
  if (mode === 'photos') return <Photos onOpen={read} onWrite={() => write()} />;
  if (mode === 'favorites') return <Favorites onOpen={read} />;
  return <Entries onOpen={read} onWrite={write} />;
}

/** Las hojas se guardan junto a las fotos y los audios, fuera del estado. */
const inkFiles: InkFiles = {
  get: getPhoto, put: putPhoto,
  async share(pages, kind) {
    const blob = kind === 'pdf' ? await pdfOf(pages) : await new Promise<Blob | null>((ok) => pages[0]!.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('sin imagen');
    const file = new File([blob], `diario.${kind}`, { type: blob.type });
    if (navigator.maxTouchPoints && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    const url = URL.createObjectURL(file); Object.assign(document.createElement('a'), { href: url, download: file.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};

const wideQuery = '(min-width: 1000px)';
const useWide = () => useSyncExternalStore((fn) => { const m = matchMedia(wideQuery); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); }, () => matchMedia(wideQuery).matches, () => false);

function Entries({ onOpen, onWrite }: { onOpen: (id: string) => void; onWrite: (p?: Partial<Entry>, day?: string) => void }) {
  const { state, today } = useUi();
  const [q, setQ] = useState(''), [tag, setTag] = useState(''), [mood, setMood] = useState(0), [day, setDay] = useState(''), [skip, setSkip] = useState(0), [find, setFind] = useState(false), [n, setN] = useState(30);
  const all = findEntries(state.entries, { q, tag, mood }), list = day ? all.filter((e) => e.day === day) : all, tags = tagsOf(state.entries), ask = promptFor(today, skip);
  const clear = () => { setQ(''); setTag(''); setMood(0); setDay(''); };
  const wide = useWide(), some = state.entries.length > 0;
  const filters = (
    <div className="stack filters"><Calendar entries={state.entries} day={day} onPick={(d) => setDay(d === day ? '' : d)} />
      {tags.length > 0 && <fieldset><legend>Etiqueta</legend><div className="chips">{tags.slice(0, 20).map((t) => <button key={t} className="chip" aria-pressed={t === tag} onClick={() => setTag(t === tag ? '' : t)}>{t}</button>)}</div></fieldset>}
      <fieldset><legend>Ánimo</legend><div className="chips">{MOODS.map((m, i) => <button key={m} className="chip" aria-pressed={mood === i + 1} onClick={() => setMood(mood === i + 1 ? 0 : i + 1)}>{m}</button>)}</div></fieldset></div>
  );
  return (
    <div className="journal split"><div className="journal-main">
      <section className="ask"><p className="serif">{ask}</p><div className="row"><button className="btn accent" onClick={() => onWrite({ text: `> ${ask}\n` })}>Responder</button><button className="icon-btn" aria-label="Otra pregunta" title="Otra pregunta" onClick={() => setSkip(skip + 1)}><RefreshCw size={18} strokeWidth={1.6} /></button></div></section>
      <div className="jbar"><h2>Tus entradas</h2>{some && <button className="icon-btn" aria-label="Buscar y filtrar" aria-expanded={find} onClick={() => { if (find) clear(); setFind(!find); }}>{find ? <X size={20} strokeWidth={1.6} /> : <Search size={20} strokeWidth={1.6} />}</button>}<button className="icon-btn" aria-label="Entrada nueva" title="Entrada nueva" onClick={() => onWrite()}><PenLine size={20} strokeWidth={1.6} /></button></div>
      {find && <div className="finder"><label className="find"><Search size={17} aria-hidden /><input id="j-find" type="search" autoFocus value={q} placeholder="Buscar en tu diario" aria-label="Buscar en tu diario" onChange={(e) => setQ(e.target.value)} /></label>{!wide && filters}</div>}
      {(q || tag || mood || day) ? <div className="row found-line" role="status"><span className="muted">{list.length} {list.length === 1 ? 'entrada' : 'entradas'}{day && ` del ${formatDay(day, { day: 'numeric', month: 'long' })}`}</span><button className="linkish" onClick={clear}>Quitar filtros</button>{day && day <= today && !list.length && <button className="linkish" onClick={() => onWrite({}, day)}>Escribir ese día</button>}</div> : null}
      {some ? <Listing entries={list.slice(0, n)} onOpen={onOpen} /> : <p className="muted">Lo que escribas aparecerá aquí, con sus fotos.</p>}
      {list.length > n && <button className="btn" onClick={() => setN(n + 30)}>Ver anteriores</button>}
    </div>{wide && some && <aside>{filters}</aside>}</div>
  );
}

function Listing({ entries, onOpen }: { entries: Entry[]; onOpen: (id: string) => void }) {
  return <>{byMonth(entries).map((m) => <section key={m.month}><h3 className="month">{formatDay(m.month, { month: 'long', year: 'numeric' })}</h3><ul className="entry-list">{m.entries.map((e) => <Row key={e.id} e={e} onOpen={() => onOpen(e.id)} />)}</ul></section>)}</>;
}
function Row({ e, onOpen }: { e: Entry; onOpen: () => void }) {
  const text = plainText(e.text), title = e.title.trim();
  return (
    <li><button className="jcard" onClick={onOpen}>{e.photos.length > 0 && <span className="pics" data-n={Math.min(3, e.photos.length)}>{e.photos.slice(0, 3).map((p, i) => <Tile key={p} id={p} more={i === 2 ? e.photos.length - 3 : 0} />)}</span>}
      {!e.photos.length && e.pages[0] && <span className="leaf-top"><Leaf page={e.pages[0]} files={inkFiles} /></span>}
      <span className="jcard-text">{(title || !text) && <b className="serif">{title || entryName(e)}</b>}{text && <span className={title ? 'clip' : 'clip lone'}>{text}</span>}
        <span className="jcard-foot"><span className="cap">{formatDay(e.day, { weekday: 'long', day: 'numeric' })}{e.place && `, ${e.place}`}</span>{e.files.length > 0 && <Paperclip size={15} strokeWidth={1.6} aria-label="Con archivos" />}{e.audios.length > 0 && <Mic size={15} strokeWidth={1.6} aria-label="Con nota de voz" />}{e.favorite && <Heart size={15} className="fav" aria-label="Favorita" />}</span></span></button></li>
  );
}
function Tile({ id, more }: { id: string; more: number }) {
  const url = usePhoto(id);
  return <span style={url ? { backgroundImage: `url("${url}")` } : undefined}>{more > 0 && <em>+{more}</em>}</span>;
}
function Calendar({ entries, day, onPick }: { entries: Entry[]; day: string; onPick: (d: string) => void }) {
  const { today } = useUi();
  const [month, setMonth] = useState(monthStart(today)), end = monthEnd(month), has = new Set(entries.map((e) => e.day));
  return (
    <div className="jcal"><div className="between"><button className="round" aria-label="Mes anterior" onClick={() => setMonth(monthStart(addDays(month, -1)))}><ChevronLeft size={18} /></button><b className="cap">{formatDay(month, { month: 'long', year: 'numeric' })}</b><button className="round" aria-label="Mes siguiente" disabled={end >= today} onClick={() => setMonth(addDays(end, 1))}><ChevronRight size={18} /></button></div>
      <div className="jcal-grid">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i} className="mono" aria-hidden>{d}</span>)}
        {Array.from({ length: Number(end.slice(8)) }, (_, i) => { const d = addDays(month, i); return <button key={d} style={i ? undefined : { gridColumnStart: weekday(d) + 1 }} disabled={d > today} data-has={has.has(d)} aria-pressed={d === day} aria-label={`${formatDay(d)}${has.has(d) ? ', con entradas' : ''}`} onClick={() => onPick(d)}>{i + 1}</button>; })}</div></div>
  );
}
function Favorites({ onOpen }: { onOpen: (id: string) => void }) {
  const list = findEntries(useUi().state.entries, { favorite: true });
  return list.length ? <div className="journal"><Listing entries={list} onOpen={onOpen} /></div> : <div className="card starter"><h3>Tus momentos favoritos</h3><p className="muted">Abre una entrada y toca el corazón para guardarla aquí.</p></div>;
}
function Photos({ onOpen, onWrite }: { onOpen: (id: string) => void; onWrite: () => void }) {
  const list = findEntries(useUi().state.entries).filter((e) => e.photos.length);
  if (!list.length) return <div className="card starter"><h3>Tu álbum empieza aquí</h3><p className="muted">Las fotos que agregues a tus entradas aparecerán juntas, por mes.</p><button className="btn accent" onClick={onWrite}><ImagePlus size={17} />Crear una entrada</button></div>;
  return <div className="journal wide">{byMonth(list).map((m) => <section key={m.month}><h3 className="month">{formatDay(m.month, { month: 'long', year: 'numeric' })}</h3><div className="album">{m.entries.flatMap((e) => e.photos.map((p) => <Shot key={e.id + p} id={p} label={`${entryName(e)}, ${formatDay(e.day)}`} onClick={() => onOpen(e.id)} />))}</div></section>)}</div>;
}
function Shot({ id, label, more = 0, onClick }: { id: string; label: string; more?: number; onClick: () => void }) {
  const url = usePhoto(id);
  return <button className="shot" aria-label={label} onClick={onClick} style={url ? { backgroundImage: `url("${url}")` } : undefined}>{url === '' && <small className="muted">No está en este dispositivo</small>}{more > 0 && <em>+{more}</em>}</button>;
}
function Clip({ id, seconds }: { id: string; seconds: number }) {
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

function Reader({ entry: e, onBack, onEdit }: { entry: Entry; onBack: () => void; onEdit: (t: Touch | 'details' | number) => void }) {
  const { store, today, toast } = useUi();
  const [shot, setShot] = useState<number | null>(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(false);
  // Se agrega sin salir de la lectura.
  const now = () => store.getState().entries.find((x) => x.id === e.id) ?? e;
  const add = async (list: File[]) => { setBusy(true); await takeIn(list, now, (p) => store.saveEntry({ ...now(), ...p }), toast); setBusy(false); };
  const drop = useDrop(add), near = dayLabel(e.day, today);
  const facts = ([['Ánimo', e.mood && MOODS[e.mood - 1]], ['Lugar', e.place], ['Canción', e.song?.title && [e.song.title, e.song.artist].filter(Boolean).join(', ')], ['Etiquetas', e.tags.map((t) => `#${t}`).join(' ')]] as const).filter(([, v]) => v);
  return (
    <article className="journal read" {...drop}>
      <div className="jtop"><button className="icon-btn" aria-label="Volver al diario" onClick={onBack}><ArrowLeft size={20} strokeWidth={1.7} /></button><span className="when" role="status">{busy && 'Agregando'}</span><AddFiles busy={busy} onAdd={add} /><button className="icon-btn" aria-label="Favorita" aria-pressed={e.favorite} onClick={() => store.saveEntry({ ...e, favorite: !e.favorite })}><Heart size={20} strokeWidth={1.7} fill={e.favorite ? 'currentColor' : 'none'} /></button></div>
      {e.photos.length > 0 && <div className="pics tall" data-n={Math.min(3, e.photos.length)}>{e.photos.slice(0, 3).map((p, i) => <Shot key={p} id={p} label={`Ver foto ${i + 1} de ${e.photos.length}`} more={i === 2 ? e.photos.length - 3 : 0} onClick={() => setShot(i)} />)}</div>}
      <header><p className="when">{near ? `${near}, ` : ''}{formatDay(e.day, { weekday: near ? undefined : 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>{e.title.trim() && <h2 className="serif" onClick={(x) => { const p = tapped(x); if (p) onEdit({ field: 'title', at: p.n, top: x.currentTarget.getBoundingClientRect().top }); }}>{e.title}</h2>}</header>
      <button className="sr" onClick={() => onEdit({ field: 'text', at: e.text.length, top: 160 })}>Editar entrada</button>
      <Written text={e.text} onTap={(at, top) => onEdit({ field: 'text', at, top })} />
      {e.pages.map((p, i) => <button key={p.id} className="leaf-open" aria-label={`Abrir la hoja ${i + 1} de ${e.pages.length}`} onClick={() => onEdit(i)}><Leaf page={p} files={inkFiles} width={1200} /></button>)}
      <Docs files={e.files} />
      {e.audios.map((a) => <Clip key={a.id} {...a} />)}
      {facts.length > 0 && <button className="facts" onClick={() => onEdit('details')}>{facts.map(([k, v]) => <span key={k}><span className="sr">{k}: </span>{v}</span>)}</button>}
      {e.versions.length > 0 && <Fold label="Versiones anteriores" count={e.versions.length}><ul className="versions">{e.versions.map((v, i) => <li key={v.at + i}><div><b className="mono">{new Date(v.at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}</b><p className="clip muted">{v.title && `${v.title}. `}{plainText(v.text)}</p></div><button className="btn" onClick={() => { store.saveEntry(withVersion({ ...e, title: v.title, text: v.text }, e)); toast('Versión recuperada', () => store.saveEntry(e)); }}>Recuperar</button></li>)}</ul></Fold>}
      {sure ? <div className="row"><span>¿Eliminar esta entrada?</span><button className="btn danger" onClick={() => { store.removeEntry(e.id); onBack(); toast('Entrada eliminada', () => store.saveEntry(e)); }}>Sí, eliminar</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div> : <button className="linkish start" onClick={() => setSure(true)}>Eliminar entrada</button>}
      {shot !== null && <Viewer photos={e.photos} at={shot} onMove={setShot} onClose={() => setShot(null)} />}
    </article>
  );
}
/** Bloque y número de letra bajo el dedo. Nada si se está seleccionando texto para copiarlo. */
function tapped(e: React.MouseEvent<HTMLElement>): { block: Element | null; n: number } | null {
  if (getSelection()?.isCollapsed === false) return null;
  const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  const p = d.caretPositionFromPoint?.(e.clientX, e.clientY), r = p ? null : d.caretRangeFromPoint?.(e.clientX, e.clientY), node = p?.offsetNode ?? r?.startContainer, offset = p?.offset ?? r?.startOffset ?? 0;
  if (!node || !e.currentTarget.contains(node)) return { block: null, n: Infinity };
  let block: Node = node; while (block !== e.currentTarget && block.parentNode !== e.currentTarget) block = block.parentNode!;
  const span = document.createRange(); span.selectNodeContents(block); span.setEnd(node, offset);
  return { block: block === e.currentTarget || !(block instanceof Element) ? null : block, n: span.toString().length };
}
function Written({ text, onTap }: { text: string; onTap: (at: number, top: number) => void }) {
  function tap(e: React.MouseEvent<HTMLDivElement>) {
    const p = tapped(e); if (!p) return;
    const lines = text.split('\n'), skip = text.slice(0, text.length - text.trimStart().length).split('\n').length - 1, i = p.block ? [...e.currentTarget.children].indexOf(p.block) + skip : -1, line = lines[i];
    onTap(line === undefined ? text.length : lines.slice(0, i).reduce((n, l) => n + l.length + 1, 0) + sourceAt(line, p.n), e.currentTarget.getBoundingClientRect().top);
  }
  if (!text.trim()) return <div className="written blank" onClick={tap}>Escribe algo…</div>;
  return <div className="written" onClick={tap}>{blocksOf(text.trim()).map((b, i) => { const kids = b.spans.map((s, n) => { const t = s.italic ? <em>{s.text}</em> : s.text; return s.bold ? <strong key={n}>{t}</strong> : <span key={n}>{t}</span>; }); return b.type === 'title' ? <h3 key={i}>{kids}</h3> : b.type === 'quote' ? <blockquote key={i}>{kids}</blockquote> : <p key={i} className={b.type === 'item' ? 'item' : undefined}>{kids}</p>; })}</div>;
}
function Viewer({ photos, at, onMove, onClose }: { photos: string[]; at: number; onMove: (n: number) => void; onClose: () => void }) {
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

const tools: [Format, LucideIcon][] = [['title', Heading], ['bold', Bold], ['italic', Italic], ['item', List], ['quote', Quote]];

function Editor({ start, isNew, details = false, leaf, onDone }: { start: Entry; isNew: boolean; details?: boolean; leaf?: number; onDone: (id: string | null) => void }) {
  const { state, store, today, toast } = useUi();
  const [e, setE] = useState(start), [tags, setTags] = useState(start.tags.join(', ')), [status, setStatus] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [format, setFormat] = useState(false), [more, setMore] = useState(details), [ink, setInk] = useState<number | null>(leaf ?? null);
  const area = useRef<HTMLTextAreaElement>(null), sound = useRef<HTMLInputElement>(null);
  const now = useRef(start), timer = useRef<ReturnType<typeof setTimeout>>(undefined), kept = useRef(isNew);

  function flush(): boolean {
    if (timer.current === undefined) return !error;
    clearTimeout(timer.current); timer.current = undefined;
    try { store.saveEntry(now.current); setError(''); setStatus(isBlank(now.current) ? '' : 'Guardado'); return true; } catch (x) { setError((x as Error).message); setStatus(''); return false; }
  }
  /** Cada cambio se guarda solo un momento después. */
  function set(p: Partial<Entry>) {
    let next = { ...now.current, ...p };
    // La primera vez que cambia el texto de una entrada existente se conserva cómo estaba.
    if (!kept.current && ('text' in p || 'title' in p)) { kept.current = true; next = withVersion(next, start); }
    now.current = next; setE(next); setStatus('Guardando');
    clearTimeout(timer.current); timer.current = setTimeout(flush, 500);
  }
  const last = useRef(flush);
  useEffect(() => { last.current = flush; });
  useEffect(() => { const save = () => { last.current(); }; window.addEventListener('pagehide', save); document.addEventListener('visibilitychange', save); return () => { window.removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', save); save(); }; }, []);
  useEffect(() => { const a = area.current; if (a) { a.style.height = 'auto'; a.style.height = `${a.scrollHeight + 2}px`; } }, [e.text]);

  const mic = useRecorder((c) => set({ audios: [...now.current.audios, c] }), toast);
  function mark(f: Format) {
    const a = area.current!; const r = applyFormat(now.current.text, a.selectionStart, a.selectionEnd, f);
    set({ text: r.text }); requestAnimationFrame(() => { a.focus(); a.setSelectionRange(r.start, r.end); });
  }
  const add = async (list: File[]) => { setBusy(true); await takeIn(list, () => now.current, set, toast); setBusy(false); };
  const drop = useDrop(add);
  function done() { if (!flush()) return; const ok = store.getState().entries.some((x) => x.id === e.id); onDone(ok ? e.id : null); }
  const swap = (i: number) => { const p = [...now.current.photos]; [p[i - 1], p[i]] = [p[i]!, p[i - 1]!]; set({ photos: p }); };
  // Si se entró directo a la hoja, al terminar se ve la entrada completa.
  const inkDone = () => { setInk(null); if (leaf !== undefined) done(); };
  const setPages = useRef((pages: Entry['pages']) => set({ pages }));
  useEffect(() => { setPages.current = (pages) => set({ pages }); });
  const [onPages] = useState(() => (p: Entry['pages']) => setPages.current(p));
  const known = tagsOf(state.entries).filter((t) => !e.tags.includes(t)).slice(0, 6);
  return (
    <div className="journal write" {...drop}>
      <div className="jtop"><button className="btn accent" onClick={done}>{isNew && isBlank(e) ? 'Volver' : 'Listo'}</button><span className="when" role="status">{status}</span>
        <button className="icon-btn" aria-label="Formato" title="Formato" aria-expanded={format} onPointerDown={(x) => x.preventDefault()} onClick={() => setFormat(!format)}><Type size={20} strokeWidth={1.6} /></button>
        <AddFiles busy={busy} onAdd={add} />
        <button className="icon-btn" aria-label="Grabar nota de voz" title="Grabar nota de voz" disabled={mic.seconds !== null || e.audios.length >= 20} onClick={() => void mic.start()}><Mic size={20} strokeWidth={1.6} /></button>
        {INK_READY && <button className="icon-btn" aria-label="Escribir a mano" title="Escribir a mano" onClick={() => setInk(0)}><Signature size={20} strokeWidth={1.6} /></button>}
        {format && <div className="formats" role="toolbar" aria-label="Formato">{tools.map(([f, I]) => <button key={f} className="icon-btn" aria-label={formatNames[f]} title={formatNames[f]} onPointerDown={(x) => x.preventDefault()} onClick={() => mark(f)}><I size={19} strokeWidth={1.7} /></button>)}</div>}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="about" aria-label="Fecha, ánimo, lugar y etiquetas" onClick={() => setMore(true)}><span>{[dayLabel(e.day, today) ?? formatDay(e.day, { day: 'numeric', month: 'long' }), e.mood && MOODS[e.mood - 1], e.place, e.song?.title, ...e.tags.map((t) => `#${t}`)].filter(Boolean).join(' · ')}</span><SlidersHorizontal size={16} strokeWidth={1.6} /></button>
      {e.photos.length > 0 && <ul className="strip">{e.photos.map((p, i) => <li key={p}><Photo id={p} n={i + 1} /><div>{i > 0 && <button aria-label={`Mover foto ${i + 1} antes`} onClick={() => swap(i)}><ChevronLeft size={17} /></button>}<button aria-label={`Quitar foto ${i + 1}`} onClick={() => { const old = now.current.photos; set({ photos: old.filter((x) => x !== p) }); toast('Foto quitada', () => set({ photos: old })); }}><X size={16} /></button></div></li>)}</ul>}
      <input id="j-title" className="big-title serif" value={e.title} maxLength={120} placeholder="Título" aria-label="Título" onChange={(x) => set({ title: x.target.value })} />
      <input ref={sound} type="file" accept="audio/*" hidden onChange={(x) => { const f = x.target.files?.[0]; x.target.value = ''; if (f) void importAudio(f).then((c) => set({ audios: [...now.current.audios, c] })).catch((y: Error) => toast(y.message)); }} />
      {mic.seconds !== null && <div className="card recording"><i aria-hidden /><b className="mono">{clock(mic.seconds)}</b><span className="muted">Grabando</span><button className="btn" onClick={mic.cancel}>Descartar</button><button className="btn accent" onClick={mic.stop}><Square size={14} />Terminar</button></div>}
      <textarea id="j-text" ref={area} className="page" autoFocus={isNew && leaf === undefined} maxLength={50000} value={e.text} placeholder="Empieza a escribir…" aria-label="Texto" onChange={(x) => set({ text: x.target.value })} />
      <Docs files={e.files} onRemove={(id) => { const old = now.current.files; set({ files: old.filter((x) => x.id !== id) }); toast('Archivo quitado', () => set({ files: old })); }} />
      {e.pages.length > 0 && <ul className="leaves">{e.pages.map((p, i) => <li key={p.id}><button aria-label={`Editar la hoja ${i + 1}`} onClick={() => setInk(i)}><Leaf page={p} files={inkFiles} width={500} /></button></li>)}</ul>}
      {e.audios.map((a) => <div key={a.id} className="clip-row"><Clip {...a} /><button className="round" aria-label="Quitar audio" onClick={() => { const old = now.current.audios; set({ audios: old.filter((x) => x.id !== a.id) }); toast('Audio quitado', () => set({ audios: old })); }}><X size={17} /></button></div>)}
      {ink !== null && <Ink start={e.pages} at={ink} files={inkFiles} onPages={onPages} onDone={inkDone} notify={toast} />}
      {more && <Sheet title="Detalles" onClose={() => setMore(false)}><div className="form details">
        <fieldset><legend>¿Cómo te sentías?</legend><div className="chips">{MOODS.map((m, i) => <button key={m} className="chip" aria-pressed={e.mood === i + 1} onClick={() => set({ mood: e.mood === i + 1 ? undefined : i + 1 })}>{m}</button>)}</div></fieldset>
        <div className="cols"><label className="field">Fecha<input id="j-day" type="date" value={e.day} max={today} onChange={(x) => { if (x.target.value && x.target.value <= today) set({ day: x.target.value }); }} /></label><label className="field">Lugar<input id="j-place" value={e.place ?? ''} maxLength={120} placeholder="Escríbelo tú" onChange={(x) => set({ place: x.target.value || undefined })} /></label></div>
        <label className="field">Etiquetas, separadas por comas<input id="j-tags" value={tags} placeholder="Viajes, Familia" onChange={(x) => { setTags(x.target.value); set({ tags: parseTags(x.target.value) }); }} /></label>
        {known.length > 0 && <div className="chips">{known.map((t) => <button key={t} className="chip" onClick={() => { const next = [...now.current.tags, t].slice(0, 12); setTags(next.join(', ')); set({ tags: next }); }}><Plus size={14} />{t}</button>)}</div>}
        <div className="cols"><label className="field">Canción<input id="j-song" value={e.song?.title ?? ''} maxLength={120} onChange={(x) => set({ song: x.target.value || e.song?.artist ? { ...e.song, title: x.target.value } : undefined })} /></label><label className="field">Artista<input id="j-artist" value={e.song?.artist ?? ''} maxLength={120} onChange={(x) => set({ song: x.target.value || e.song?.title ? { title: e.song?.title ?? '', artist: x.target.value || undefined } : undefined })} /></label></div>
        <button className="btn" disabled={e.audios.length >= 20} onClick={() => sound.current?.click()}><Music size={17} />Agregar un audio guardado</button></div></Sheet>}
    </div>
  );
}
function Photo({ id, n }: { id: string; n: number }) {
  const url = usePhoto(id);
  // eslint-disable-next-line @next/next/no-img-element -- foto guardada en el dispositivo
  return url ? <img src={url} alt={`Foto ${n}`} /> : <span className="muted">{url === '' ? 'No está en este dispositivo' : ''}</span>;
}

export function JournalCard() {
  const { state, host } = useUi();
  const e = findEntries(state.entries)[0], photo = usePhoto(e?.photos[0]);
  return <Panel title="Diario" meta={<a href={host.href('diario', 'entradas')} onClick={(x) => { x.preventDefault(); host.go('diario', 'entradas'); }}>abrir</a>}>{e ? <div className="last-entry">{photo && <span className="thumb" style={{ backgroundImage: `url("${photo}")` }} />}<div><small className="mono">{formatDay(e.day, { day: 'numeric', month: 'long' })}</small><b>{entryName(e)}</b>{e.title.trim() && <p className="clip muted">{plainText(e.text)}</p>}</div></div> : <p className="muted">Tu primera entrada aparecerá aquí.</p>}</Panel>;
}
