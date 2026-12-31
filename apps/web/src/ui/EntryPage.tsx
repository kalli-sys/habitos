'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ALargeSmall, ArrowDown, ArrowUp, Bold, CalendarDays, ChevronLeft, Copy, Ellipsis, ExternalLink, FileText, Heading1, Heading2, Heart, ImagePlus, Italic, List, ListOrdered, Map as MapIcon, MapPin, Mic, Minus, Music, NotebookText as NotebookIcon, Paperclip, Plus, Quote, Signature, Smile, SmilePlus, Sparkles, Square, Tag, Text, Trash2, X, type LucideIcon } from 'lucide-react';
import { blockNames, clock, dayLabel, entryName, fileInfo, firstPage, formatDay, INK_READY, isBlank, openEntries, PAGE_ICONS, parseTags, placedIn, plainText, tagsOf, TEMPLATES, VAULT_DIR, withVersion, type BlockType, type Entry, type Notebook, type TextBlock } from '@habitos/core';
import { importAudio, useRecorder } from './audio';
import { BlockEditor, type Active } from './block-editor';
import { useUi } from './context';
import { Docs, DocView, takeBlocks, takeIn, useDrop } from './files';
import { Sheet } from './HabitDialogs';
import { Ink, Leaf } from './Ink';
import { NotebookSheet } from './Notebooks';
import { vaultLink } from './vault';
import { Clip, inkFiles, Shot, Viewer } from './journal-parts';
import { MOODS } from './panels';
import { getPhoto } from './photos';
import { Pages } from './Pages';
import { useLocate } from './locate';
import { MapPicker, PlaceSheet } from './Places';

const kinds: [BlockType, LucideIcon, string][] = [['text', Text, 'Escribe sin formato'], ['title', Heading1, 'Encabezado grande'], ['sub', Heading2, 'Encabezado de sección'], ['item', List, 'Puntos'], ['num', ListOrdered, 'Pasos en orden'], ['quote', Quote, 'Una frase o pregunta'], ['note', Sparkles, 'Un recuadro que resalta'], ['rule', Minus, 'Una línea entre secciones']];
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
interface Item { id: string; name: string; about: string; icon: LucideIcon; run: () => void }
interface Pop { kind: 'insert' | 'block'; q: string; x: number; y: number; up: boolean }

/** Una entrada del diario como página: se lee y se escribe en el mismo lugar, sin cambiar de modo. */
export function EntryPage({ start, isNew, leaf, onBack }: { start: Entry; isNew: boolean; leaf?: number; onBack: () => void }) {
  const { state, store, today, toast } = useUi();
  const [e, setE] = useState(start), [status, setStatus] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [active, setActive] = useState<Active | null>(null), [titled, setTitled] = useState(false), [format, setFormat] = useState(false), [pop, setPop] = useState<Pop | null>(null), [mark, setMark] = useState(0);
  const [sheet, setSheet] = useState<'' | 'icon' | 'more' | 'versions' | 'place' | 'book'>(''), [props, setProps] = useState(false), [ink, setInk] = useState<number | null>(leaf ?? null), [shot, setShot] = useState<number | null>(null), [doc, setDoc] = useState<string | null>(null), [sure, setSure] = useState(false);
  const root = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null), title = useRef<HTMLTextAreaElement>(null), pick = useRef<HTMLInputElement>(null), sound = useRef<HTMLInputElement>(null), editor = useRef<BlockEditor | null>(null);
  const now = useRef(start), timer = useRef<ReturnType<typeof setTimeout>>(undefined), kept = useRef(isNew), docs = useRef(new Map(start.files.map((f) => [f.id, f]))), target = useRef<'body' | 'cover'>('body');

  const [mapping, setMapping] = useState<{ done: (v: { id: string; w: number; h: number } | null) => void } | null>(null), [files] = useState(() => ({ ...inkFiles, map: () => new Promise<{ id: string; w: number; h: number } | null>((done) => setMapping({ done })) }));

  function flush(): boolean {
    if (timer.current === undefined) return !error;
    clearTimeout(timer.current); timer.current = undefined;
    try { store.saveEntry(now.current); setError(''); setStatus(isBlank(now.current) ? '' : 'Guardado'); return true; } catch (x) { setError((x as Error).message); setStatus(''); return false; }
  }
  const locate = useLocate(), sought = useRef(!isNew || !state.settings.placeNew || start.day !== today || Boolean(start.geo)), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  /** Una sola vez, al empezar a escribir. Si la página ya se cerró, el lugar se agrega a lo guardado. */
  async function addPlace() {
    sought.current = true; const geo = await locate(true); if (!geo) return;
    if (alive.current) { if (!now.current.geo) set({ geo }); return; }
    const saved = store.getState().entries.find((x) => x.id === start.id); if (saved && !saved.geo) store.saveEntry({ ...saved, geo });
  }
  /** Cada cambio se guarda solo un momento después. */
  function set(p: Partial<Entry>) {
    let next = { ...now.current, ...p };
    // La primera vez que cambia el texto de una entrada existente se conserva cómo estaba.
    if (!kept.current && ('text' in p || 'title' in p)) { kept.current = true; next = withVersion(next, start); }
    p.files?.forEach((f) => docs.current.set(f.id, f));
    if ('geo' in p) sought.current = true;
    now.current = next; setE(next); setStatus('Guardando');
    if (!sought.current && !isBlank(next)) void addPlace();
    clearTimeout(timer.current); timer.current = setTimeout(flush, 500);
  }
  /** Quitar una foto del texto la quita de la entrada; deshacer la devuelve. */
  function write(text: string) {
    const o = now.current, was = placedIn(o.text), is = placedIn(text), gone = (id: string) => was.has(id) && !is.has(id);
    const files = o.files.filter((f) => !gone(f.id)), photos = o.photos.filter((p) => !gone(p));
    for (const id of is) { const d = docs.current.get(id); if (d) { if (!files.some((f) => f.id === id)) files.push(d); } else if (!photos.includes(id)) photos.push(id); }
    set({ text, files, photos });
  }
  async function add(list: File[], to: 'body' | 'cover' = 'body') {
    setBusy(true); setPop(null);
    if (to === 'cover') await takeIn(list, () => now.current, set, toast);
    else { const got = await takeBlocks(list, () => now.current, set, toast); if (got.length) editor.current?.insert(got); }
    setBusy(false);
  }
  const drop = useDrop((f) => void add(f)), /** Solo con imágenes, el teléfono abre directo la galería. */ choose = (to: 'body' | 'cover', any = false) => { target.current = to; const p = pick.current; if (p) { p.accept = any ? '' : 'image/*'; p.click(); } };
  const mic = useRecorder((c) => set({ audios: [...now.current.audios, c] }), toast);

  const list: Item[] = [...kinds.map(([t, icon, about]) => ({ id: t, name: blockNames[t], about, icon, run: () => editor.current?.turn(t) })),
    { id: 'photo', name: 'Fotos', about: 'De tu galería o la cámara', icon: ImagePlus, run: () => choose('body') }, { id: 'file', name: 'Archivo', about: 'Un documento o cualquier otro archivo', icon: Paperclip, run: () => choose('body', true) }, { id: 'voice', name: 'Nota de voz', about: 'Graba aquí mismo', icon: Mic, run: () => { editor.current?.turn('text'); void mic.start(); } },
    ...(INK_READY ? [{ id: 'ink', name: 'Escribir a mano', about: 'Con el dedo o el lápiz', icon: Signature, run: () => { editor.current?.turn('text'); setInk(now.current.pages.length); } }] : [])];
  const found = pop?.kind === 'insert' ? list.filter((x) => plain(x.name + ' ' + x.about).includes(plain(pop.q.trim()))) : [], chosen = Math.min(mark, found.length - 1);
  const use = (x: Item) => { setPop(null); setFormat(false); x.run(); };
  /** El menú aparece junto al bloque, arriba o abajo según el espacio. */
  function at(r: DOMRect, kind: Pop['kind'], q = ''): Pop { const w = wrap.current!.getBoundingClientRect(), v = visualViewport, end = v ? v.offsetTop + v.height : innerHeight;
    const n = kind === 'block' ? 6 : list.filter((x) => plain(x.name + ' ' + x.about).includes(plain(q.trim()))).length, tall = Math.min(330, 14 + 50 * Math.max(1, n)), up = r.bottom + tall > end && r.top > end - r.bottom;
    return { kind, q, x: Math.max(0, Math.min(r.left - w.left, w.width - 300)), y: up ? w.bottom - r.top + 6 : r.bottom - w.top + 6, up }; }
  const calls = { write, add, use, found, chosen, setMark, pop, setPop, at };
  const on = useRef(calls); useEffect(() => { on.current = calls; });

  useEffect(() => {
    const ed = new BlockEditor(root.current!, wrap.current!, now.current.text, {
      change: (t) => on.current.write(t), active: setActive, files: (f) => void on.current.add(f),
      slash: (s) => { on.current.setPop(s ? on.current.at(s.at, 'insert', s.q) : null); if (s) on.current.setMark(0); },
      plus: (r) => { on.current.setMark(0); on.current.setPop(on.current.at(r, 'insert')); }, menu: (r) => on.current.setPop(on.current.at(r, 'block')),
      open: (id) => { const n = now.current.photos.indexOf(id); if (n >= 0) setShot(n); else setDoc(id); },
      key: (k) => {
        const o = on.current; if (!o.pop) return false; if (k.key === 'Escape') { o.setPop(null); return true; } if (o.pop.kind !== 'insert' || !o.found.length) return false;
        if (k.key === 'ArrowDown') { o.setMark((o.chosen + 1) % o.found.length); return true; } if (k.key === 'ArrowUp') { o.setMark((o.chosen - 1 + o.found.length) % o.found.length); return true; }
        if (k.key === 'Enter' || k.key === 'Tab') { o.use(o.found[o.chosen]!); return true; } return false;
      },
      media: (el, b) => fill(el, b, docs.current),
    });
    editor.current = ed; if (isNew && leaf === undefined && !now.current.title && now.current.text) ed.focus();
    return () => { ed.destroy(); editor.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el editor vive lo mismo que la página; los cambios llegan por `on`
  }, []);
  const last = useRef(flush); useEffect(() => { last.current = flush; });
  // Mientras la página está abierta, Obsidian no cambia lo que se está escribiendo.
  useEffect(() => { openEntries.add(start.id); return () => { openEntries.delete(start.id); vaultLink(store).later(500); }; }, [start.id, store]);
  useEffect(() => { const save = () => { last.current(); }; addEventListener('pagehide', save); document.addEventListener('visibilitychange', save); return () => { removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', save); save(); }; }, []);
  useLayoutEffect(() => { const a = title.current; if (a) { a.style.height = 'auto'; a.style.height = `${a.scrollHeight}px`; } }, [e.title]);
  useEffect(() => { if (!pop) return; const out = (x: PointerEvent) => { if (!(x.target as HTMLElement).closest('.pop,.block-grip,.page-tools')) setPop(null); }; document.addEventListener('pointerdown', out); return () => document.removeEventListener('pointerdown', out); }, [pop]);
  // Las hojas ya vienen con su propia espera: se guardan de inmediato para no perderlas si la app se cierra.
  const setPages = useRef((pages: Entry['pages']) => set({ pages })); useEffect(() => { setPages.current = (pages) => { set({ pages }); flush(); }; });
  const [onPages] = useState(() => (p: Entry['pages']) => setPages.current(p));

  const back = () => { if (flush()) onBack(); };
  const inkDone = () => { setInk(null); if (leaf !== undefined && isBlank(now.current)) back(); };
  const done = () => { setPop(null); setFormat(false); (document.activeElement as HTMLElement | null)?.blur(); getSelection()?.removeAllRanges(); setActive(null); };
  function erase() { clearTimeout(timer.current); timer.current = undefined; const old = now.current; store.removeEntry(old.id); now.current = { ...old, title: '', text: '', photos: [], audios: [], files: [], pages: [], place: undefined, song: undefined }; onBack(); toast('Entrada eliminada', () => store.saveEntry(old)); }
  const link = vaultLink(store), note = sheet === 'more' && !link.status.paused ? link.pathOf(e.id) : undefined, vault = note && { name: link.status.name, path: note };
  const placed = placedIn(e.text), cover = e.photos.filter((p) => !placed.has(p)), loose = e.files.filter((f) => !placed.has(f.id)), typing = Boolean(active) || titled, fresh = isNew && !e.title && !plainText(e.text) && !e.photos.length && !e.audios.length && !e.files.length && !e.pages.length;
  const hold = { onPointerDown: (x: React.PointerEvent) => x.preventDefault() };
  const tool = (label: string, I: LucideIcon, run: () => void, pressed?: boolean) => <button key={label} className="icon-btn" aria-label={label} title={label} aria-pressed={pressed} {...hold} onClick={run}><I size={20} strokeWidth={1.6} /></button>;
  return (
    <article className="page-view" {...drop}>
      <div className="page-bar"><button className="page-back" aria-label="Volver al diario" onClick={back}><ChevronLeft size={24} strokeWidth={1.8} aria-hidden /><span>Diario</span></button><span className="when" role="status">{busy ? 'Agregando' : status}</span>
        {typing ? <div className="page-tools">{tool('Agregar un bloque', Plus, () => { if (pop) { setPop(null); return; } editor.current?.open(); setFormat(false); setMark(0); const r = getSelection()?.rangeCount ? (root.current!.querySelector('.here') ?? root.current!).getBoundingClientRect() : root.current!.getBoundingClientRect(); setPop(at(r, 'insert')); }, pop?.kind === 'insert')}{tool('Formato', ALargeSmall, () => { setPop(null); setFormat(!format); }, format)}{tool('Agregar fotos de tu galería', ImagePlus, () => choose('body'))}{tool('Agregar archivos', Paperclip, () => choose('body', true))}<button className="page-done" {...hold} onClick={done}>Listo</button></div>
          : <div className="page-tools">{tool('Agregar fotos de tu galería', ImagePlus, () => choose('body'))}{tool('Agregar archivos', Paperclip, () => choose('body', true))}<button className="icon-btn" aria-label="Favorita" title="Favorita" aria-pressed={e.favorite} onClick={() => set({ favorite: !e.favorite })}><Heart size={20} strokeWidth={1.6} fill={e.favorite ? 'currentColor' : 'none'} /></button>{tool('Más opciones', Ellipsis, () => setSheet('more'))}</div>}
        {typing && format && <div className="page-format" role="toolbar" aria-label="Formato">{tool('Negrita', Bold, () => editor.current?.mark('bold'), active?.bold)}{tool('Cursiva', Italic, () => editor.current?.mark('italic'), active?.italic)}<i aria-hidden />{kinds.slice(0, 7).map(([t, I]) => tool(blockNames[t], I, () => editor.current?.turn(t), active?.type === t))}<i aria-hidden />{tool('Subir el bloque', ArrowUp, () => editor.current?.move(-1))}{tool('Bajar el bloque', ArrowDown, () => editor.current?.move(1))}</div>}</div>
      {error && <p className="error" role="alert">{error}</p>}
      {cover.length > 0 && <div className="pics page-cover" data-n={Math.min(3, cover.length)}>{cover.slice(0, 3).map((p, i) => <Shot key={p} id={p} label={`Ver foto ${i + 1} de ${cover.length}`} more={i === 2 ? cover.length - 3 : 0} onClick={() => setShot(e.photos.indexOf(p))} />)}</div>}
      {e.icon && <button className="page-emoji" data-over={cover.length > 0} aria-label="Cambiar el icono" onClick={() => setSheet('icon')}>{e.icon}</button>}
      {(!e.icon || !cover.length) && <div className="page-add">{!e.icon && <button onClick={() => setSheet('icon')}><SmilePlus size={17} strokeWidth={1.6} aria-hidden />Agregar icono</button>}{!cover.length && <button onClick={() => choose('cover')}><ImagePlus size={17} strokeWidth={1.6} aria-hidden />Agregar portada</button>}</div>}
      <textarea ref={title} id="j-title" className="page-title" rows={1} value={e.title} maxLength={120} placeholder="Título" aria-label="Título" enterKeyHint="next" onFocus={() => setTitled(true)} onBlur={() => setTitled(false)} onKeyDown={(x) => { if (x.key === 'Enter' || (x.key === 'ArrowDown' && x.currentTarget.selectionStart === x.currentTarget.value.length)) { x.preventDefault(); editor.current?.focus(false); } }} onChange={(x) => set({ title: x.target.value.replace(/\n/g, ' ') })} />
      <Properties books={state.notebooks} onBook={() => setSheet('book')} e={e} all={props} today={today} known={tagsOf(state.entries)} set={set} onAll={() => setProps(!props)} onPlace={() => setSheet('place')} />
      <div className="page-wrap" ref={wrap}>
        <div ref={root} id="j-text" className="blocks" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Texto" spellCheck data-ph="Escribe, o toca + para agregar algo" />
        {pop && <div className="pop" role="menu" aria-label={pop.kind === 'insert' ? 'Agregar' : 'Opciones del bloque'} style={{ left: pop.x, ...(pop.up ? { bottom: pop.y } : { top: pop.y }) }} {...hold}>
          {pop.kind === 'insert' ? found.length ? found.map((x, i) => <button key={x.id} role="menuitem" data-on={i === chosen} onPointerEnter={() => setMark(i)} onClick={() => use(x)}><x.icon size={20} strokeWidth={1.5} aria-hidden /><span><b>{x.name}</b><small>{x.about}</small></span></button>) : <p className="muted">Nada con ese nombre</p>
            : <>{editor.current && !/^(photo|file|rule)$/.test(editor.current.type()) && <div className="pop-turn" role="group" aria-label="Convertir en">{kinds.slice(0, 7).map(([t, I]) => <button key={t} aria-label={blockNames[t]} title={blockNames[t]} aria-pressed={editor.current!.type() === t} onClick={() => { editor.current?.turn(t); setPop(null); }}><I size={19} strokeWidth={1.6} /></button>)}</div>}
              {([['Subir', ArrowUp, () => editor.current?.move(-1)], ['Bajar', ArrowDown, () => editor.current?.move(1)], ...(editor.current && /^(photo|file)$/.test(editor.current.type()) ? [] : [['Duplicar', Copy, () => editor.current?.twin()]]), ['Eliminar', Trash2, () => { editor.current?.remove(); toast('Bloque eliminado', () => editor.current?.travel(true)); }]] as [string, LucideIcon, () => void][]).map(([n, I, run]) => <button key={n} role="menuitem" className={n === 'Eliminar' ? 'bad' : undefined} onClick={() => { run(); setPop(null); }}><I size={19} strokeWidth={1.6} aria-hidden /><b>{n}</b></button>)}</>}
        </div>}
      </div>
      {fresh && !typing && <section className="page-start"><h3>Empieza con</h3><div className="inset">{TEMPLATES.map((t) => <button key={t.name} onClick={() => { set({ title: t.title, icon: t.icon }); editor.current?.set(t.text); }}><span className="page-icon" aria-hidden>{t.icon}</span><b>{t.name}</b></button>)}</div></section>}
      {mic.seconds !== null && <div className="card recording"><i aria-hidden /><b className="mono">{clock(mic.seconds)}</b><span className="muted">Grabando</span><button className="btn" onClick={mic.cancel}>Descartar</button><button className="btn accent" onClick={mic.stop}><Square size={14} />Terminar</button></div>}
      <Pages items={e.pages} label="lo escrito a mano" follow>{(shown, from) => shown.map((p, k) => { const i = from + k; return <button key={p.id} className="leaf-open" aria-label={`Abrir la hoja ${i + 1} de ${e.pages.length}`} onClick={() => setInk(i)}><Leaf page={p} files={inkFiles} width={1200} /></button>; })}</Pages>
      <Docs files={loose} onRemove={(id) => { const old = now.current.files; set({ files: old.filter((x) => x.id !== id) }); toast('Archivo quitado', () => set({ files: old })); }} />
      {e.audios.map((a) => <div key={a.id} className="clip-row"><Clip {...a} /><button className="round" aria-label="Quitar audio" onClick={() => { const old = now.current.audios; set({ audios: old.filter((x) => x.id !== a.id) }); toast('Audio quitado', () => set({ audios: old })); }}><X size={17} /></button></div>)}
      <button className="page-rest" tabIndex={-1} aria-hidden onClick={() => editor.current?.focus()} />

      <input ref={pick} type="file" multiple hidden onChange={(x) => { const f = [...(x.target.files ?? [])]; x.target.value = ''; if (f.length) void add(f, target.current); }} />
      <input ref={sound} type="file" accept="audio/*" hidden onChange={(x) => { const f = x.target.files?.[0]; x.target.value = ''; if (f) void importAudio(f).then((c) => set({ audios: [...now.current.audios, c] })).catch((y: Error) => toast(y.message)); }} />
      {sheet === 'book' && <NotebookSheet notebook={null} onSaved={(notebook) => set({ notebook })} onClose={() => setSheet('')} />}
      {ink !== null && <Ink first={firstPage(state, e.notebook)} own={{ list: state.papers, save: (p) => store.savePaper(p), remove: store.removePaper }} start={e.pages} at={ink} files={files} onPages={onPages} onDone={inkDone} notify={toast} />}
      {mapping && <MapPicker at={e.geo} onDone={(v) => { mapping.done(v); setMapping(null); }} />}
      {sheet === 'icon' && <Sheet title="Icono de la página" onClose={() => setSheet('')}><div className="emoji-grid">{PAGE_ICONS.map((i) => <button key={i} aria-label={i} aria-pressed={e.icon === i} onClick={() => { set({ icon: i }); setSheet(''); }}>{i}</button>)}</div>
        <label className="field">O escribe otro emoji<input maxLength={16} value={e.icon ?? ''} onChange={(x) => { const all = [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(x.target.value.trim())].map((s) => s.segment); set({ icon: all.at(-1) }); }} /></label>{e.icon && <button className="linkish" onClick={() => { set({ icon: undefined }); setSheet(''); }}>Quitar icono</button>}</Sheet>}
      {sheet === 'place' && <PlaceSheet e={e} set={set} onClose={() => setSheet('')} />}
      {sheet === 'more' && <Sheet title={entryName(e)} onClose={() => { setSheet(''); setSure(false); }}><div className="inset-stack">
        <div className="inset"><button onClick={() => { setSheet(''); void mic.start(); }}><Mic size={20} strokeWidth={1.6} aria-hidden /><b>Grabar nota de voz</b></button><button onClick={() => { setSheet(''); sound.current?.click(); }}><Music size={20} strokeWidth={1.6} aria-hidden /><b>Agregar un audio guardado</b></button>{INK_READY && <button onClick={() => { setSheet(''); setInk(0); }}><Signature size={20} strokeWidth={1.6} aria-hidden /><b>Escribir a mano</b></button>}</div>
        {cover.length > 0 && <div className="inset"><button onClick={() => { setSheet(''); choose('cover'); }}><ImagePlus size={20} strokeWidth={1.6} aria-hidden /><b>Agregar fotos a la portada</b></button><button onClick={() => { const old = now.current.photos; set({ photos: old.filter((p) => placed.has(p)) }); setSheet(''); toast('Portada quitada', () => set({ photos: old })); }}><X size={20} strokeWidth={1.6} aria-hidden /><b>Quitar la portada</b></button></div>}
        {vault && <div className="inset"><a href={`obsidian://open?${vault.name === VAULT_DIR ? '' : `vault=${encodeURIComponent(vault.name)}&`}file=${encodeURIComponent(vault.path)}`}><ExternalLink size={20} strokeWidth={1.6} aria-hidden /><b>Abrir en Obsidian</b></a></div>}
        {e.versions.length > 0 && <div className="inset"><button onClick={() => setSheet('versions')}><FileText size={20} strokeWidth={1.6} aria-hidden /><b>Versiones anteriores</b><small>{e.versions.length}</small></button></div>}
        <div className="inset">{sure ? <><button className="bad" onClick={erase}><Trash2 size={20} strokeWidth={1.6} aria-hidden /><b>Sí, eliminar esta entrada</b></button><button onClick={() => setSure(false)}><X size={20} strokeWidth={1.6} aria-hidden /><b>Cancelar</b></button></> : <button className="bad" onClick={() => setSure(true)}><Trash2 size={20} strokeWidth={1.6} aria-hidden /><b>Eliminar entrada</b></button>}</div></div></Sheet>}
      {sheet === 'versions' && <Sheet title="Versiones anteriores" onClose={() => setSheet('')}><ul className="versions">{e.versions.map((v, i) => <li key={v.at + i}><div><b className="mono">{new Date(v.at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}</b><p className="clip muted">{v.title && `${v.title}. `}{plainText(v.text)}</p></div><button className="btn" onClick={() => { const old = now.current; set(withVersion({ ...old, title: v.title }, old)); editor.current?.set(v.text); setSheet(''); toast('Versión recuperada', () => { set({ title: old.title, versions: old.versions }); editor.current?.set(old.text); }); }}>Recuperar</button></li>)}</ul></Sheet>}
      {shot !== null && <Viewer photos={e.photos} at={shot} onMove={setShot} onClose={() => setShot(null)} />}
      {doc && docs.current.has(doc) && <DocView doc={docs.current.get(doc)!} onClose={() => setDoc(null)} />}
    </article>
  );
}

/** Dibuja una foto o un archivo dentro del texto. */
function fill(el: HTMLElement, b: TextBlock, docs: Map<string, Entry['files'][number]>) {
  const dots = Object.assign(document.createElement('button'), { type: 'button', className: 'block-dots', innerHTML: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01"/></svg>' });
  if (b.type === 'photo') {
    dots.setAttribute('aria-label', 'Opciones de la imagen'); const img = document.createElement('img'); img.alt = 'Imagen de la entrada'; img.draggable = false; el.append(img, dots);
    void getPhoto(b.id!).then((u) => { if (u) img.src = u; else { const p = document.createElement('small'); p.textContent = 'Esta imagen no está en este dispositivo.'; img.replaceWith(p); } });
  } else {
    const f = docs.get(b.id!), n = document.createElement('b'), s = document.createElement('small'), t = document.createElement('span'); dots.setAttribute('aria-label', `Opciones de ${f?.name ?? 'archivo'}`);
    n.textContent = f?.name ?? 'Archivo'; s.textContent = f ? fileInfo(f) : 'No está en este dispositivo'; t.append(n, s); el.setAttribute('role', 'button'); el.setAttribute('aria-label', `Abrir ${f?.name ?? 'archivo'}`);
    el.innerHTML = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8M10 9H8"/></svg>'; el.append(t, dots);
  }
}

/** Datos de la página en renglones, como propiedades. Los vacíos aparecen solo al pedirlos. */
function Properties({ e, all, today, known, books, onBook, set, onPlace, onAll }: { e: Entry; all: boolean; today: string; known: string[]; books: Notebook[]; onBook: () => void; set: (p: Partial<Entry>) => void; onPlace: () => void; onAll: () => void }) {
  const [tags, setTags] = useState<string | null>(null), more = known.filter((t) => !e.tags.includes(t)).slice(0, 5);
  const row = (I: LucideIcon, name: string, on: boolean, field: React.ReactNode) => (on || all) && <div className="prop"><span><I size={17} strokeWidth={1.6} aria-hidden />{name}</span><div>{field}</div></div>;
  const near = dayLabel(e.day, today), empty = !e.notebook || !e.mood || !e.place || !e.tags.length || !e.song?.title;
  return (
    <div className="props">
      {row(CalendarDays, 'Fecha', true, <label className="prop-date">{near ?? <span className="cap">{formatDay(e.day, { weekday: 'long', day: 'numeric', month: 'long', year: e.day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' })}</span>}<input id="j-day" type="date" aria-label="Fecha" value={e.day} max={today} onClick={(x) => { try { x.currentTarget.showPicker(); } catch { /* el sistema abre el suyo */ } }} onChange={(x) => { if (x.target.value && x.target.value <= today) set({ day: x.target.value }); }} /></label>)}
      {row(NotebookIcon, 'Cuaderno', Boolean(e.notebook) && books.some((n) => n.id === e.notebook), <select id="j-book" aria-label="Cuaderno" value={books.some((n) => n.id === e.notebook) ? e.notebook : ''} onChange={(x) => { if (x.target.value === 'nuevo') onBook(); else set({ notebook: x.target.value || undefined }); }}><option value="">Ninguno</option>{books.map((n) => <option key={n.id} value={n.id}>{n.icon} {n.name}</option>)}<option value="nuevo">Crear uno nuevo…</option></select>)}
      {row(Smile, 'Ánimo', Boolean(e.mood), <select id="j-mood" aria-label="Ánimo" value={e.mood ?? ''} onChange={(x) => set({ mood: Number(x.target.value) || undefined })}><option value="">Sin anotar</option>{MOODS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>)}
      {row(MapPin, 'Lugar', Boolean(e.place || e.geo), <div className="prop-place"><input id="j-place" aria-label="Lugar" value={e.place ?? ''} maxLength={120} placeholder={e.geo ? 'Ponle nombre' : 'Escríbelo tú'} onChange={(x) => set({ place: x.target.value || undefined })} /><button className="icon-btn" data-on={Boolean(e.geo)} aria-label={e.geo ? 'Cambiar el lugar en el mapa' : 'Elegir en el mapa'} title={e.geo ? 'Cambiar el lugar en el mapa' : 'Elegir en el mapa'} onClick={onPlace}><MapIcon size={18} strokeWidth={1.6} /></button></div>)}
      {row(Tag, 'Etiquetas', e.tags.length > 0 || tags !== null, tags === null ? <button className="prop-tags" aria-label="Cambiar etiquetas" onClick={() => setTags(e.tags.join(', '))}>{e.tags.length ? e.tags.map((t) => <i key={t}>{t}</i>) : <span className="ph">Vacío</span>}</button>
        : <><input id="j-tags" aria-label="Etiquetas, separadas por comas" autoFocus value={tags} placeholder="Viajes, Familia" onBlur={() => setTags(null)} onKeyDown={(x) => { if (x.key === 'Enter') x.currentTarget.blur(); }} onChange={(x) => { setTags(x.target.value); set({ tags: parseTags(x.target.value) }); }} />{more.length > 0 && <div className="prop-tags">{more.map((t) => <button key={t} onPointerDown={(x) => x.preventDefault()} onClick={() => { const n = [...e.tags, t].slice(0, 12); setTags(n.join(', ')); set({ tags: n }); }}><i>+ {t}</i></button>)}</div>}</>)}
      {row(Music, 'Canción', Boolean(e.song?.title), <div className="prop-song"><input id="j-song" aria-label="Canción" value={e.song?.title ?? ''} maxLength={120} placeholder="Título" onChange={(x) => set({ song: x.target.value || e.song?.artist ? { ...e.song, title: x.target.value } : undefined })} /><input id="j-artist" aria-label="Artista" value={e.song?.artist ?? ''} maxLength={120} placeholder="Artista" onChange={(x) => set({ song: x.target.value || e.song?.title ? { title: e.song?.title ?? '', artist: x.target.value || undefined } : undefined })} /></div>)}
      {empty && <button className="prop-more" aria-expanded={all} onClick={onAll}>{all ? <X size={16} strokeWidth={1.6} aria-hidden /> : <Plus size={16} strokeWidth={1.6} aria-hidden />}{all ? 'Ocultar los vacíos' : 'Agregar un detalle'}</button>}
    </div>
  );
}
