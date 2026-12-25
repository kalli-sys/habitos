'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowLeftRight, Bold, ChevronLeft, ChevronRight, Heading, Heart, ImagePlus, Italic, List, Mic, Music, PenLine, Plus, Quote, RefreshCw, Search, Square, Trash2, X, type LucideIcon } from 'lucide-react';
import { addDays, applyFormat, blocksOf, byMonth, clock, dayLabel, entryName, findEntries, formatDay, formatNames, isBlank, monthEnd, monthStart, newEntry, parseTags, plainText, promptFor, tagsOf, weekday, withVersion, type Entry, type Format } from '@habitos/core';
import { importAudio, useRecorder } from './audio';
import { useUi } from './context';
import { Fold, MOODS, Panel } from './panels';
import { importPhoto, usePhoto, volatile } from './photos';

type View = { name: 'list' } | { name: 'read'; id: string } | { name: 'edit'; entry: Entry; isNew: boolean };

export function Journal({ mode, compose }: { mode: 'entries' | 'photos' | 'favorites'; /** Verdadero si debe abrir con una entrada nueva. */ compose?: React.RefObject<boolean> }) {
  const { state, today } = useUi();
  const [view, setView] = useState<View>({ name: 'list' });
  const back = () => setView({ name: 'list' }), read = (id: string) => setView({ name: 'read', id });
  const write = (patch: Partial<Entry> = {}, day = today) => setView({ name: 'edit', entry: newEntry(crypto.randomUUID(), day, patch), isNew: true });
  const begin = useRef(write);
  useEffect(() => { if (compose?.current) { compose.current = false; begin.current(); } }, [compose]);
  const place = view.name === 'list' ? '' : view.name === 'read' ? view.id : view.entry.id;
  useEffect(() => { window.scrollTo(0, 0); }, [place, view.name]);
  if (view.name === 'edit') return <Editor key={view.entry.id} start={view.entry} isNew={view.isNew} onDone={(id) => (id ? read(id) : back())} />;
  const entry = view.name === 'read' && state.entries.find((e) => e.id === view.id);
  if (entry) return <Reader entry={entry} onBack={back} onEdit={() => setView({ name: 'edit', entry, isNew: false })} />;
  if (mode === 'photos') return <Photos onOpen={read} onWrite={() => write()} />;
  if (mode === 'favorites') return <Favorites onOpen={read} />;
  return <Entries onOpen={read} onWrite={write} />;
}

const wideQuery = '(min-width: 1000px)';
const useWide = () => useSyncExternalStore((fn) => { const m = matchMedia(wideQuery); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); }, () => matchMedia(wideQuery).matches, () => false);

function Entries({ onOpen, onWrite }: { onOpen: (id: string) => void; onWrite: (p?: Partial<Entry>, day?: string) => void }) {
  const { state, today } = useUi();
  const [q, setQ] = useState(''), [tag, setTag] = useState(''), [mood, setMood] = useState(0), [day, setDay] = useState(''), [skip, setSkip] = useState(0), [n, setN] = useState(30);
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
      <section className="card ask"><div className="between"><p>{ask}</p><button className="round" aria-label="Otra pregunta" title="Otra pregunta" onClick={() => setSkip(skip + 1)}><RefreshCw size={17} /></button></div><div className="row"><button className="btn accent" onClick={() => onWrite({ text: `> ${ask}\n` })}><PenLine size={16} />Responder</button><button className="btn" onClick={() => onWrite()}><Plus size={16} />Entrada nueva</button></div></section>
      {some && <div><label className="find"><Search size={17} aria-hidden /><input id="j-find" type="search" value={q} placeholder="Buscar en tu diario" aria-label="Buscar en tu diario" onChange={(e) => setQ(e.target.value)} /></label>
        {!wide && <Fold label="Calendario y filtros">{filters}</Fold>}
        {(q || tag || mood || day) ? <div className="row found-line" role="status"><span className="muted">{list.length} {list.length === 1 ? 'entrada' : 'entradas'}{day && ` del ${formatDay(day, { day: 'numeric', month: 'long' })}`}</span><button className="linkish" onClick={clear}>Quitar filtros</button>{day && day <= today && !list.length && <button className="linkish" onClick={() => onWrite({}, day)}>Escribir ese día</button>}</div> : null}</div>}
      <Listing entries={list.slice(0, n)} onOpen={onOpen} />
      {list.length > n && <button className="btn" onClick={() => setN(n + 30)}>Ver anteriores</button>}
      <WritingHabit />
    </div>{wide && some && <aside>{filters}</aside>}</div>
  );
}

function Listing({ entries, onOpen }: { entries: Entry[]; onOpen: (id: string) => void }) {
  return <>{byMonth(entries).map((m) => <section key={m.month}><h2 className="mono month">{formatDay(m.month, { month: 'long', year: 'numeric' })}</h2><ul className="entry-list">{m.entries.map((e) => <Row key={e.id} e={e} onOpen={() => onOpen(e.id)} />)}</ul></section>)}</>;
}
function Row({ e, onOpen }: { e: Entry; onOpen: () => void }) {
  const photo = usePhoto(e.photos[0]), text = plainText(e.text), title = e.title.trim();
  const facts = [e.mood && MOODS[e.mood - 1], e.place, e.photos.length > 1 && `${e.photos.length} fotos`, e.audios.length > 0 && 'Audio', ...e.tags.slice(0, 2)].filter(Boolean).join(' · ');
  return (
    <li><button onClick={onOpen}><b className="day-num">{Number(e.day.slice(8))}<small className="mono">{formatDay(e.day, { weekday: 'short' }).replace('.', '')}</small></b>
      <span className="what"><b>{title || !text ? entryName(e) : null}</b>{text && <span className={title ? 'clip muted' : 'clip'}>{text}</span>}{facts && <small className="mono">{facts}</small>}</span>
      {photo && <span className="thumb" style={{ backgroundImage: `url("${photo}")` }} />}{e.favorite && <Heart className="fav" size={15} aria-label="Favorita" />}</button></li>
  );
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
function WritingHabit() {
  const { state, store } = useUi();
  const list = state.habits.filter((h) => !h.archived && h.kind !== 'limit' && h.kind !== 'reduction' && h.kind !== 'abstain'), on = list.find((h) => h.id === state.settings.writingHabit);
  if (!list.length) return null;
  return <Fold label={on ? `Al escribir se marca «${on.name}»` : 'Vincular con un hábito'}><label className="field">Hábito que se marca al escribir<select id="j-habit" value={on?.id ?? ''} onChange={(e) => store.setSettings({ writingHabit: e.target.value || undefined })}><option value="">Ninguno</option>{list.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label></Fold>;
}

function Favorites({ onOpen }: { onOpen: (id: string) => void }) {
  const list = findEntries(useUi().state.entries, { favorite: true });
  return list.length ? <div className="journal"><Listing entries={list} onOpen={onOpen} /></div> : <div className="card starter"><h3>Tus momentos favoritos</h3><p className="muted">Abre una entrada y toca el corazón para guardarla aquí.</p></div>;
}
function Photos({ onOpen, onWrite }: { onOpen: (id: string) => void; onWrite: () => void }) {
  const list = findEntries(useUi().state.entries).filter((e) => e.photos.length);
  if (!list.length) return <div className="card starter"><h3>Tu álbum empieza aquí</h3><p className="muted">Las fotos que agregues a tus entradas aparecerán juntas, por mes.</p><button className="btn accent" onClick={onWrite}><ImagePlus size={17} />Crear una entrada</button></div>;
  return <div className="journal wide">{byMonth(list).map((m) => <section key={m.month}><h2 className="mono month">{formatDay(m.month, { month: 'long', year: 'numeric' })}</h2><div className="album">{m.entries.flatMap((e) => e.photos.map((p) => <Shot key={e.id + p} id={p} label={`${entryName(e)}, ${formatDay(e.day)}`} onClick={() => onOpen(e.id)} />))}</div></section>)}</div>;
}
function Shot({ id, label, onClick }: { id: string; label: string; onClick: () => void }) {
  const url = usePhoto(id);
  return <button className="shot" aria-label={label} onClick={onClick} style={url ? { backgroundImage: `url("${url}")` } : undefined}>{url === '' && <small className="muted">No está en este dispositivo</small>}</button>;
}
function Clip({ id, seconds }: { id: string; seconds: number }) {
  const url = usePhoto(id);
  return url === '' ? <p className="muted">Este audio no está en este dispositivo.</p> : <audio controls preload="metadata" src={url ?? undefined} aria-label={`Nota de voz de ${clock(seconds)}`} />;
}

function Reader({ entry: e, onBack, onEdit }: { entry: Entry; onBack: () => void; onEdit: () => void }) {
  const { store, today, toast } = useUi();
  const [shot, setShot] = useState<number | null>(null), [sure, setSure] = useState(false);
  const near = dayLabel(e.day, today);
  return (
    <article className="journal read">
      <div className="between"><button className="btn" onClick={onBack}><ArrowLeft size={16} />Diario</button><div className="row"><button className="round" aria-label="Favorita" aria-pressed={e.favorite} onClick={() => store.saveEntry({ ...e, favorite: !e.favorite })}><Heart size={18} fill={e.favorite ? 'currentColor' : 'none'} /></button><button className="btn accent" onClick={onEdit}><PenLine size={16} />Editar</button></div></div>
      <header><p className="mono">{near ? `${near}, ` : ''}{formatDay(e.day, { weekday: near ? undefined : 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>{e.title.trim() && <h2>{e.title}</h2>}</header>
      {e.photos.length > 0 && <div className="album" data-n={Math.min(3, e.photos.length)}>{e.photos.map((p, i) => <Shot key={p} id={p} label={`Ver foto ${i + 1} de ${e.photos.length}`} onClick={() => setShot(i)} />)}</div>}
      <Written text={e.text} />
      {e.audios.map((a) => <Clip key={a.id} {...a} />)}
      <dl className="facts">{e.mood && <div><dt>Ánimo</dt><dd>{MOODS[e.mood - 1]}</dd></div>}{e.place && <div><dt>Lugar</dt><dd>{e.place}</dd></div>}{e.song?.title && <div><dt>Canción</dt><dd>{e.song.title}{e.song.artist && `, ${e.song.artist}`}</dd></div>}{e.tags.length > 0 && <div><dt>Etiquetas</dt><dd>{e.tags.join(', ')}</dd></div>}</dl>
      {e.versions.length > 0 && <Fold label="Versiones anteriores" count={e.versions.length}><ul className="versions">{e.versions.map((v, i) => <li key={v.at + i}><div><b className="mono">{new Date(v.at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}</b><p className="clip muted">{v.title && `${v.title}. `}{plainText(v.text)}</p></div><button className="btn" onClick={() => { store.saveEntry(withVersion({ ...e, title: v.title, text: v.text }, e)); toast('Versión recuperada', () => store.saveEntry(e)); }}>Recuperar</button></li>)}</ul></Fold>}
      {sure ? <div className="row"><span>¿Eliminar esta entrada?</span><button className="btn danger" onClick={() => { store.removeEntry(e.id); onBack(); toast('Entrada eliminada', () => store.saveEntry(e)); }}>Sí, eliminar</button><button className="btn" onClick={() => setSure(false)}>Cancelar</button></div> : <button className="btn danger start" onClick={() => setSure(true)}><Trash2 size={16} />Eliminar</button>}
      {shot !== null && <Viewer photos={e.photos} at={shot} onMove={setShot} onClose={() => setShot(null)} />}
    </article>
  );
}
function Written({ text }: { text: string }) {
  return <div className="written">{blocksOf(text.trim()).map((b, i) => { const kids = b.spans.map((s, n) => { const t = s.italic ? <em>{s.text}</em> : s.text; return s.bold ? <strong key={n}>{t}</strong> : <span key={n}>{t}</span>; }); return b.type === 'title' ? <h3 key={i}>{kids}</h3> : b.type === 'quote' ? <blockquote key={i}>{kids}</blockquote> : <p key={i} className={b.type === 'item' ? 'item' : undefined}>{kids}</p>; })}</div>;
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

function Editor({ start, isNew, onDone }: { start: Entry; isNew: boolean; onDone: (id: string | null) => void }) {
  const { state, store, today, toast } = useUi();
  const [e, setE] = useState(start), [tags, setTags] = useState(start.tags.join(', ')), [status, setStatus] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null), photos = useRef<HTMLInputElement>(null), sound = useRef<HTMLInputElement>(null);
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
  async function addPhotos(files: File[]) {
    setBusy(true);
    for (const f of files.slice(0, 40 - now.current.photos.length)) { try { const p = await importPhoto(f); set({ photos: [...now.current.photos, p.id] }); } catch (x) { toast((x as Error).message); } }
    if (volatile) toast('Este navegador no guarda fotos: se perderán al cerrar la página.');
    setBusy(false);
  }
  function done() { if (!flush()) return; const ok = store.getState().entries.some((x) => x.id === e.id); onDone(ok ? e.id : null); }
  const swap = (i: number) => { const p = [...now.current.photos]; [p[i - 1], p[i]] = [p[i]!, p[i - 1]!]; set({ photos: p }); };
  const known = tagsOf(state.entries).filter((t) => !e.tags.includes(t)).slice(0, 6);
  return (
    <div className="journal write">
      <div className="between"><button className="btn" onClick={done}><ArrowLeft size={16} />{isNew && isBlank(e) ? 'Volver' : 'Listo'}</button><span className="mono" role="status">{status}</span></div>
      {error && <p className="error" role="alert">{error}</p>}
      <input id="j-title" className="big-title" value={e.title} maxLength={120} placeholder="Título" aria-label="Título" onChange={(x) => set({ title: x.target.value })} />
      <div className="tools" role="toolbar" aria-label="Formato">{tools.map(([f, I]) => <button key={f} className="round" aria-label={formatNames[f]} title={formatNames[f]} onPointerDown={(x) => x.preventDefault()} onClick={() => mark(f)}><I size={17} /></button>)}<i />
        <button className="round" aria-label="Agregar fotos" title="Agregar fotos" disabled={busy || e.photos.length >= 40} onClick={() => photos.current?.click()}><ImagePlus size={18} /></button>
        <button className="round" aria-label="Grabar nota de voz" title="Grabar nota de voz" disabled={mic.seconds !== null || e.audios.length >= 20} onClick={() => void mic.start()}><Mic size={18} /></button>
        <button className="round" aria-label="Elegir un audio" title="Elegir un audio" disabled={e.audios.length >= 20} onClick={() => sound.current?.click()}><Music size={18} /></button></div>
      <input ref={photos} type="file" accept="image/*" multiple hidden onChange={(x) => { const f = [...(x.target.files ?? [])]; x.target.value = ''; if (f.length) void addPhotos(f); }} />
      <input ref={sound} type="file" accept="audio/*" hidden onChange={(x) => { const f = x.target.files?.[0]; x.target.value = ''; if (f) void importAudio(f).then((c) => set({ audios: [...now.current.audios, c] })).catch((y: Error) => toast(y.message)); }} />
      {mic.seconds !== null && <div className="card recording"><i aria-hidden /><b className="mono">{clock(mic.seconds)}</b><span className="muted">Grabando</span><button className="btn" onClick={mic.cancel}>Descartar</button><button className="btn accent" onClick={mic.stop}><Square size={14} />Terminar</button></div>}
      <textarea id="j-text" ref={area} className="page" autoFocus={isNew} maxLength={50000} value={e.text} placeholder="Escribe lo que quieras recordar" aria-label="Texto" onChange={(x) => set({ text: x.target.value })} />
      {e.photos.length > 0 && <ul className="strip">{e.photos.map((p, i) => <li key={p}><Photo id={p} n={i + 1} /><div>{i > 0 && <button aria-label={`Mover foto ${i + 1} antes`} onClick={() => swap(i)}><ArrowLeftRight size={15} /></button>}<button aria-label={`Quitar foto ${i + 1}`} onClick={() => { const old = now.current.photos; set({ photos: old.filter((x) => x !== p) }); toast('Foto quitada', () => set({ photos: old })); }}><X size={16} /></button></div></li>)}</ul>}
      {e.audios.map((a) => <div key={a.id} className="clip-row"><Clip {...a} /><button className="round" aria-label="Quitar audio" onClick={() => { const old = now.current.audios; set({ audios: old.filter((x) => x.id !== a.id) }); toast('Audio quitado', () => set({ audios: old })); }}><X size={17} /></button></div>)}
      <Panel title="Detalles" className="details"><div className="form">
        <fieldset><legend>¿Cómo te sentías?</legend><div className="chips">{MOODS.map((m, i) => <button key={m} className="chip" aria-pressed={e.mood === i + 1} onClick={() => set({ mood: e.mood === i + 1 ? undefined : i + 1 })}>{m}</button>)}</div></fieldset>
        <div className="cols"><label className="field">Fecha<input id="j-day" type="date" value={e.day} max={today} onChange={(x) => { if (x.target.value && x.target.value <= today) set({ day: x.target.value }); }} /></label><label className="field">Lugar<input id="j-place" value={e.place ?? ''} maxLength={120} placeholder="Escríbelo tú" onChange={(x) => set({ place: x.target.value || undefined })} /></label></div>
        <label className="field">Etiquetas, separadas por comas<input id="j-tags" value={tags} placeholder="Viajes, Familia" onChange={(x) => { setTags(x.target.value); set({ tags: parseTags(x.target.value) }); }} /></label>
        {known.length > 0 && <div className="chips">{known.map((t) => <button key={t} className="chip" onClick={() => { const next = [...now.current.tags, t].slice(0, 12); setTags(next.join(', ')); set({ tags: next }); }}><Plus size={14} />{t}</button>)}</div>}
        <div className="cols"><label className="field">Canción<input id="j-song" value={e.song?.title ?? ''} maxLength={120} onChange={(x) => set({ song: x.target.value || e.song?.artist ? { ...e.song, title: x.target.value } : undefined })} /></label><label className="field">Artista<input id="j-artist" value={e.song?.artist ?? ''} maxLength={120} onChange={(x) => set({ song: x.target.value || e.song?.title ? { title: e.song?.title ?? '', artist: x.target.value || undefined } : undefined })} /></label></div></div></Panel>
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
