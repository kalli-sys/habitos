'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FileText, ChevronLeft, ChevronRight, Heart, ImagePlus, LayoutGrid, List, Mic, Paperclip, PenLine, Plus, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import { addDays, byMonth, entryName, findEntries, formatDay, isHidden, monthEnd, monthStart, newEntry, notebookStart, plainText, promptFor, shownEntries, tagsOf, weekday, type Entry, type Notebook } from '@habitos/core';
import { useUi } from './context';
import { EntryPage } from './EntryPage';
import { Leaf } from './Ink';
import { inkFiles, Shot } from './journal-parts';
import { Memories } from './Memories';
import { Pages, type Spot } from './Pages';
import { BookCover, BookLock, NotebookSheet } from './Notebooks';
import { PinLock, usePrivate } from './Pin';
import { MOODS, Panel } from './panels';
import { importPhoto, usePhoto } from './photos';
import { Places, type PlacesView } from './Places';

/** Con qué abre el diario: una entrada nueva, escrita o a mano, o una que ya existe. */
export type Compose = false | 'text' | 'ink' | { open: string };
type View = { name: 'list' } | { name: 'page'; entry: Entry; isNew: boolean; leaf?: number };

export function Journal({ mode, compose }: { mode: 'entries' | 'photos' | 'favorites' | 'places' | 'memories'; /** Verdadero si debe abrir con una entrada nueva. */ compose?: React.RefObject<Compose> }) {
  const { state, today } = useUi();
  const [view, setView] = useState<View>({ name: 'list' }), y = useRef(0), [spot] = useState<Spot>(() => ({ key: '', n: 0 })), [zone] = useState<PlacesView>(() => ({}));
  const back = () => { setView({ name: 'list' }); requestAnimationFrame(() => window.scrollTo(0, y.current)); };
  const read = (id: string) => { const entry = state.entries.find((e) => e.id === id); if (entry) { y.current = window.scrollY; setView({ name: 'page', entry, isNew: false }); } };
  const write = (patch: Partial<Entry> = {}, day = today, leaf?: number) => { y.current = window.scrollY; setView({ name: 'page', entry: newEntry(crypto.randomUUID(), day, patch), isNew: true, leaf }); };
  const begin = useRef(write), show = useRef(read);
  useEffect(() => { if (compose?.current) { const how = compose.current, ink = how === 'ink'; compose.current = false; if (typeof how === 'object') { show.current(how.open); return; } begin.current({}, undefined, ink ? 0 : undefined); } }, [compose]);
  const place = view.name === 'page' ? view.entry.id : '';
  useEffect(() => { if (place) window.scrollTo(0, 0); }, [place]);
  // Al cerrarse lo privado, la entrada que estaba abierta se guarda y se cierra.
  const open = usePrivate(), was = useRef(open), here = state.entries.find((e) => e.id === place)?.notebook, shut = isHidden(state, here) && !open;
  useEffect(() => { const closed = was.current && !open; was.current = open; if (closed && shut) back(); }, [open, shut]);
  if (view.name === 'page') return <EntryPage key={place} start={view.entry} isNew={view.isNew} leaf={view.leaf} onBack={back} />;
  if (mode === 'places') return <Places view={zone} onOpen={read} />;
  if (mode === 'memories') return <Memories spot={spot} onOpen={read} />;
  if (mode === 'photos') return <Photos spot={spot} onOpen={read} onWrite={() => write()} />;
  if (mode === 'favorites') return <Favorites spot={spot} onOpen={read} />;
  return <Entries spot={spot} onOpen={read} onWrite={write} />;
}

const wideQuery = '(min-width: 1000px)';
const useWide = () => useSyncExternalStore((fn) => { const m = matchMedia(wideQuery); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); }, () => matchMedia(wideQuery).matches, () => false);

/** El cuaderno que se estaba viendo, para volver a él después de abrir una entrada. */
let lastBook = '';
function Entries({ spot, onOpen, onWrite }: { spot: Spot; onOpen: (id: string) => void; onWrite: (p?: Partial<Entry>, day?: string) => void }) {
  const { state, today } = useUi();
  const [q, setQ] = useState(''), [tag, setTag] = useState(''), [mood, setMood] = useState(0), [day, setDay] = useState(''), [skip, setSkip] = useState(0), [find, setFind] = useState(false), [rows, setRows] = useState(() => { try { return localStorage.getItem('habitos.diario') === 'lista'; } catch { return false; } });
  const books = useRef<HTMLDivElement>(null);
  const [book, setBook] = useState(lastBook), [form, setForm] = useState<{ n: Notebook | null } | null>(null), own = state.notebooks.find((n) => n.id === book), look = (id: string) => { lastBook = id; setBook(id); };
  useEffect(() => { books.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [book]);
  const shut = !usePrivate() && Boolean(own?.hidden), base = own ? state.entries.filter((e) => e.notebook === own.id) : shownEntries(state);
  const all = findEntries(base, { q, tag, mood, notebook: own?.id }), list = day ? all.filter((e) => e.day === day) : all, tags = tagsOf(base), ask = promptFor(today, skip);
  const clear = () => { setQ(''); setTag(''); setMood(0); setDay(''); };
  const wide = useWide(), some = state.entries.length > 0;
  const filters = (
    <div className="stack filters">{!state.notebooks.length && <fieldset><legend>Cuadernos</legend><div className="chips"><button className="chip" onClick={() => setForm({ n: null })}><Plus size={16} aria-hidden />Nuevo cuaderno</button></div></fieldset>}<Calendar entries={base} day={day} onPick={(d) => setDay(d === day ? '' : d)} />
      {tags.length > 0 && <fieldset><legend>Etiqueta</legend><div className="chips">{tags.slice(0, 20).map((t) => <button key={t} className="chip" aria-pressed={t === tag} onClick={() => setTag(t === tag ? '' : t)}>{t}</button>)}</div></fieldset>}
      <fieldset><legend>Ánimo</legend><div className="chips">{MOODS.map((m, i) => <button key={m} className="chip" aria-pressed={mood === i + 1} onClick={() => setMood(mood === i + 1 ? 0 : i + 1)}>{m}</button>)}</div></fieldset></div>
  );
  return (
    <div className="journal split"><div className="journal-main">
      {!shut && <section className="ask"><button className="ask-main" onClick={() => onWrite({ text: `> ${ask}\n`, notebook: own?.id })}><b className="serif">{ask}</b><span>Toca para responder</span></button><button className="icon-btn" aria-label="Otra pregunta" title="Otra pregunta" onClick={() => setSkip(skip + 1)}><RefreshCw size={17} strokeWidth={1.6} /></button><button className="ask-new" aria-label="Entrada nueva" title="Entrada nueva" onClick={() => onWrite(notebookStart(own))}><PenLine size={18} strokeWidth={1.7} /></button></section>}
      {state.notebooks.length > 0 && <div className="books" ref={books} role="group" aria-label="Cuadernos"><button className="chip" aria-pressed={!own} onClick={() => look('')}>Todo</button>{state.notebooks.map((n) => <button key={n.id} className="chip" aria-pressed={n.id === own?.id} onClick={() => look(n.id === own?.id ? '' : n.id)}><span className="page-icon" aria-hidden>{n.icon}</span>{n.name}{n.hidden && <BookLock />}</button>)}<button className="chip" aria-label="Nuevo cuaderno" title="Nuevo cuaderno" onClick={() => setForm({ n: null })}><Plus size={17} strokeWidth={1.7} /></button></div>}
      {own && !shut && <BookCover n={own}><small>{base.length} {base.length === 1 ? 'entrada' : 'entradas'}</small><button onClick={() => setForm({ n: own })}>Cambiar</button></BookCover>}
      {shut && own && <PinLock key={own.id} name={own.name} />}
      {some && !shut && <div className="jbar"><label className="find"><Search size={17} strokeWidth={1.7} aria-hidden /><input id="j-find" type="search" value={q} placeholder="Buscar" aria-label="Buscar en tu diario" onChange={(e) => setQ(e.target.value)} /></label>{!wide && <button className="icon-btn" aria-label="Filtrar" title="Filtrar" aria-expanded={find} data-on={Boolean(tag || mood || day)} onClick={() => setFind(!find)}><SlidersHorizontal size={19} strokeWidth={1.6} /></button>}<button className="icon-btn" aria-label={rows ? 'Ver como tarjetas' : 'Ver como lista'} title={rows ? 'Ver como tarjetas' : 'Ver como lista'} onClick={() => { setRows(!rows); try { localStorage.setItem('habitos.diario', rows ? 'tarjetas' : 'lista'); } catch { /* solo se recuerda mientras siga abierta */ } }}>{rows ? <LayoutGrid size={19} strokeWidth={1.6} /> : <List size={20} strokeWidth={1.6} />}</button></div>}
      {some && !shut && find && !wide && filters}
      {!shut && (q || tag || mood || day) ? <div className="row found-line" role="status"><span className="muted">{list.length} {list.length === 1 ? 'entrada' : 'entradas'}{day && ` del ${formatDay(day, { day: 'numeric', month: 'long' })}`}</span><button className="linkish" onClick={clear}>Quitar filtros</button>{day && day <= today && !list.length && <button className="linkish" onClick={() => onWrite({}, day)}>Escribir ese día</button>}</div> : null}
      {shut ? null : some ? <Listing entries={list} filter={`entradas ${own?.id ?? ''}|${q}|${tag}|${mood}|${day}`} spot={spot} rows={rows} onOpen={onOpen} /> : <p className="muted">Lo que escribas aparecerá aquí, con sus fotos.</p>}
    </div>{wide && some && !shut && <aside>{filters}</aside>}{form && <NotebookSheet notebook={form.n} onSaved={look} onClose={() => setForm(null)} />}</div>
  );
}

function Listing({ entries, filter, spot, rows = false, onOpen }: { entries: Entry[]; filter: string; spot: Spot; rows?: boolean; onOpen: (id: string) => void }) {
  return <Pages items={entries} label="entradas" filter={filter} spot={spot}>{(shown) => byMonth(shown).map((m) => <section key={m.month}><h3 className="month">{formatDay(m.month, { month: 'long', year: 'numeric' })}</h3><ul className={rows ? 'page-list' : 'entry-list'}>{m.entries.map((e) => rows ? <Line key={e.id} e={e} onOpen={() => onOpen(e.id)} /> : <Row key={e.id} e={e} onOpen={() => onOpen(e.id)} />)}</ul></section>)}</Pages>;
}
/** Renglón compacto: icono, título y fecha. */
export function Line({ e, place, onOpen }: { e: Entry; place?: boolean; onOpen: () => void }) {
  return <li><button onClick={onOpen}><span className="page-icon" aria-hidden>{e.icon ?? <FileText size={18} strokeWidth={1.5} />}</span><b>{entryName(e)}{place && e.place && e.place !== entryName(e) && <small>{e.place}</small>}</b>{e.favorite && <Heart size={14} className="fav" aria-label="Favorita" />}<span>{formatDay(e.day, place ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric' })}</span></button></li>;
}
function Row({ e, onOpen }: { e: Entry; onOpen: () => void }) {
  const text = plainText(e.text), title = e.title.trim();
  return (
    <li><button className="jcard" onClick={onOpen}>{e.photos.length > 0 && <span className="pics" data-n={Math.min(3, e.photos.length)}>{e.photos.slice(0, 3).map((p, i) => <Tile key={p} id={p} more={i === 2 ? e.photos.length - 3 : 0} />)}</span>}
      {!e.photos.length && e.pages[0] && <span className="leaf-top"><Leaf page={e.pages[0]} files={inkFiles} /></span>}
      <span className="jcard-text">{(e.icon || title || !text) && <span className="jcard-head">{e.icon && <span className="page-icon" aria-hidden>{e.icon}</span>}{(title || !text) && <b className="serif">{title || entryName(e)}</b>}</span>}{text && <span className={title ? 'clip' : 'clip lone'}>{text}</span>}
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
function Favorites({ spot, onOpen }: { spot: Spot; onOpen: (id: string) => void }) {
  const list = findEntries(shownEntries(useUi().state), { favorite: true });
  return list.length ? <div className="journal"><Listing entries={list} filter="favoritos" spot={spot} onOpen={onOpen} /></div> : <div className="card starter"><h3>Tus momentos favoritos</h3><p className="muted">Abre una entrada y toca el corazón para guardarla aquí.</p></div>;
}
function Photos({ spot, onOpen, onWrite }: { spot: Spot; onOpen: (id: string) => void; onWrite: () => void }) {
  const { state, store, today, toast } = useUi(), box = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false);
  /** Las fotos elegidas quedan juntas en una entrada de hoy, sin tener que escribir. */
  async function add(files: File[]) {
    setBusy(true); const photos: string[] = []; let bad = Math.max(0, files.length - 40);
    for (const f of files.slice(0, 40)) try { photos.push((await importPhoto(f)).id); } catch { bad++; }
    setBusy(false); const missed = bad ? (bad === 1 ? 'Una foto no se pudo agregar' : `${bad} fotos no se pudieron agregar`) : '';
    if (!photos.length) { toast(missed); return; }
    try { const e = newEntry(crypto.randomUUID(), today, { photos }); store.saveEntry(e); toast([photos.length === 1 ? 'Foto agregada' : `${photos.length} fotos agregadas`, missed].filter(Boolean).join('. '), () => store.removeEntry(e.id)); } catch (x) { toast((x as Error).message); }
  }
  const input = <input ref={box} type="file" accept="image/*" multiple hidden aria-label="Fotos de tu galería" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void add(f); }} />, button = <button className="btn accent" disabled={busy} onClick={() => box.current?.click()}><ImagePlus size={17} strokeWidth={1.7} />{busy ? 'Agregando…' : 'Agregar de mi galería'}</button>;
  const list = findEntries(shownEntries(state)).filter((e) => e.photos.length);
  if (!list.length) return <div className="card starter"><h3>Tu álbum empieza aquí</h3><p className="muted">Elige fotos de tu galería, o agrégalas al escribir una entrada. Aparecerán juntas, por mes.</p><div className="row">{button}<button className="btn" onClick={onWrite}>Crear una entrada</button></div>{input}</div>;
  const all = list.flatMap((e) => e.photos.map((p) => ({ ...e, photos: [p] })));
  return <div className="journal wide"><div className="row">{button}</div>{input}<Pages items={all} label="fotografías" filter="fotos" spot={spot}>{(shown) => byMonth(shown).map((m) => <section key={m.month}><h3 className="month">{formatDay(m.month, { month: 'long', year: 'numeric' })}</h3><div className="album">{m.entries.flatMap((e) => e.photos.map((p) => <Shot key={e.id + p} id={p} label={`${entryName(e)}, ${formatDay(e.day)}`} onClick={() => onOpen(e.id)} />))}</div></section>)}</Pages></div>;
}
export function JournalCard() {
  const { state, host } = useUi();
  const e = findEntries(shownEntries(state))[0], photo = usePhoto(e?.photos[0]);
  return <Panel title="Diario" meta={<a href={host.href('diario', 'entradas')} onClick={(x) => { x.preventDefault(); host.go('diario', 'entradas'); }}>abrir</a>}>{e ? <div className="last-entry">{photo && <span className="thumb" style={{ backgroundImage: `url("${photo}")` }} />}<div><small className="mono">{formatDay(e.day, { day: 'numeric', month: 'long' })}</small><b>{entryName(e)}</b>{e.title.trim() && <p className="clip muted">{plainText(e.text)}</p>}</div></div> : <p className="muted">Tu primera entrada aparecerá aquí.</p>}</Panel>;
}
