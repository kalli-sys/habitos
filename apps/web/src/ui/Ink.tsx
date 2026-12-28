'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { BringToFront, Brush, ChevronLeft, ChevronRight, Circle, Copy, Ellipsis, Eraser, Frame, Highlighter, ImagePlus, Lasso, Map as MapIcon, Minus, MoveUpRight, PenLine, PenTool, Pencil, Plus, Redo2, SendToBack, Shapes, Square, Sticker as StickerIcon, Trash2, Triangle, Type, Undo2, X, type LucideIcon } from 'lucide-react';
import { emptySheet, fitSheet, GAP, INK_TOOLS, keepCorner, lookOf, PAPER_SIZES, PAPER_TINTS, paperColors, paperSizeNames, pageSize, inkSizes, inkToolNames, isBlankSheet, LINE, MAX_SHEET_PHOTOS, PAPERS, paperNames, penColorNames, PEN_COLORS, photosOf, readSheet, textBox, SHAPES, shapeNames, STICKERS, stickerParts, swapInk, type FirstPage, type InkPage, type InkSheet, type InkTool, type OwnPaper, type PaperLook, type Paste, type PenText, type Shape, type Sticker } from '@habitos/core';
import { INK_FONT, InkSurface, layText, loadPhotos, sheetCanvas, type InkConfig, type InkMode } from './ink-surface';

/** Dónde viven las hojas y cómo salen de la app. Cambia entre la web y la app móvil. */
export interface InkFiles {
  get: (id: string) => Promise<string | undefined>;
  put: (json: string, id: string) => Promise<unknown>;
  /** Una foto como dirección `data:`, o nada si no está en este dispositivo. */
  photo: (id: string) => Promise<string | undefined>;
  /** Deja elegir fotos y guarda una copia de cada una. */
  pick: (limit: number) => Promise<{ id: string; w: number; h: number }[]>;
  /** Deja elegir una zona del mapa y la guarda como imagen. Nada si la persona se arrepiente. */
  map?: () => Promise<{ id: string; w: number; h: number } | null>;
  share: (pages: HTMLCanvasElement[], kind: 'png' | 'pdf') => Promise<void>;
  /** Al terminar, la imagen de cada hoja que cambió. La usa la app móvil para Obsidian. */
  picture?: (page: HTMLCanvasElement, id: string) => Promise<unknown>;
}
export const newPage = (like?: Partial<InkPage>): InkPage => ({ id: crypto.randomUUID(), ...lookOf({ ...like, paper: like?.paper ?? 'dots', tone: like?.tone ?? 'light' }) });
/** Los papeles propios, que viven con los demás datos. */
export interface OwnPapers { list: OwnPaper[]; save: (p: OwnPaper) => Promise<unknown> | void; remove: (id: string) => void }

const toolIcons: Record<InkTool, LucideIcon> = { pen: PenLine, pencil: Pencil, fountain: PenTool, brush: Brush, marker: Highlighter };
const shapeIcons: Record<Shape, LucideIcon> = { line: Minus, arrow: MoveUpRight, rect: Square, ellipse: Circle, triangle: Triangle };
interface Prefs { mode: InkMode; tool: InkTool; colors: Partial<Record<InkTool, string>>; widths: Partial<Record<InkTool, number>>; alphas: Partial<Record<InkTool, number>>; shape: Shape; whole: boolean; reach: number; size: number; penOnly: boolean; seenPen: boolean }
const first: Prefs = { mode: 'pen', tool: 'pen', colors: { marker: '#D9C08C' }, widths: {}, alphas: {}, shape: 'line', whole: false, reach: 14, size: 34, penOnly: false, seenPen: false };
const KEY = 'habitos.lapiz';
const load = (): Prefs => { try { return { ...first, ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), mode: 'pen' }; } catch { return first; } };
interface Past { undo: InkSheet[]; redo: InkSheet[] }
let clip: Pick<InkSheet, 'strokes' | 'texts' | 'items'> | null = null;

export function Ink({ start, at = 0, first: like, own, files, onPages, onDone, notify }: { start: InkPage[]; at?: number; /** Cómo empieza la primera hoja. */ first?: FirstPage; own: OwnPapers; files: InkFiles; onPages: (p: InkPage[]) => void; onDone: () => void; notify: (text: string, undo?: () => void) => void }) {
  const [pages, setPages] = useState(() => (start.length ? start : [newPage(like)])), [i, setI] = useState(Math.min(at, Math.max(0, start.length - 1)));
  const [prefs, setPrefs] = useState(load), [panel, setPanel] = useState<'' | 'tool' | 'page' | 'add'>(''), [picked, setPicked] = useState(0), [edit, setEdit] = useState<PenText | null>(null), [tab, setTab] = useState<'paper' | 'page'>('paper'), [naming, setNaming] = useState<string | null>(null), [status, setStatus] = useState(''), [lost, setLost] = useState(false), [, tick] = useState(0);
  const root = useRef<HTMLDivElement>(null), area = useRef<HTMLTextAreaElement>(null), surface = useRef<InkSurface | null>(null);
  const live = useRef({ pages, i }), sheets = useRef(new Map<string, InkSheet>()), past = useRef(new Map<string, Past>()), session = useRef(new Map<string, string>()), dirty = useRef(new Set<string>()), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Hojas que empiezan con el contenido de un papel propio y todavía no se tocan. */
  const seeds = useRef(new Map<string, string>(start.length || !like?.ink ? [] : [[pages[0]!.id, like.ink]]));
  const page = pages[i]!, tone = paperColors(page);
  // El texto nunca usa el color del resaltador, que casi no se lee.
  const inkOf: InkTool = prefs.mode === 'text' && prefs.tool === 'marker' ? 'pen' : prefs.tool;
  const color = prefs.colors[inkOf] ?? PEN_COLORS[page.tone === 'dark' ? 6 : 0]!, width = prefs.widths[prefs.tool] ?? inkSizes[prefs.tool].start, alpha = prefs.alphas[prefs.tool] ?? inkSizes[prefs.tool].alpha;
  const cfg: InkConfig = { mode: prefs.mode, tool: prefs.tool, color, width, alpha, shape: prefs.shape, whole: prefs.whole, reach: prefs.reach, size: prefs.size, penOnly: prefs.penOnly };
  const editing = useRef<PenText | null>(null);

  const change = (p: Partial<Prefs>) => setPrefs((o) => { const n = { ...o, ...p }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* sin espacio: solo se olvida al cerrar */ } return n; });
  const update = (next: InkPage[], to = live.current.i) => { live.current = { pages: next, i: to }; setPages(next); setI(to); onPages(next); };
  const history = (id: string) => { let h = past.current.get(id); if (!h) { h = { undo: [], redo: [] }; past.current.set(id, h); } return h; };

  /** Escribe en el dispositivo las hojas que cambiaron. */
  const save = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current); const todo = [...dirty.current]; dirty.current.clear();
    try {
      for (const id of todo) {
        // Cada sesión escribe en un archivo nuevo: así la hoja anterior queda como versión y no se pierde.
        const file = session.current.get(id) ?? crypto.randomUUID(); session.current.set(id, file);
        await files.put(JSON.stringify(sheets.current.get(id)), file);
        const p = live.current.pages.find((x) => x.id === id);
        const photos = [...new Set([...(p?.photos ?? []), ...photosOf(sheets.current.get(id)!)])];
        if (p && (p.ink !== file || photos.length !== (p.photos?.length ?? 0))) { const next = live.current.pages.map((x) => (x.id === id ? { ...x, ink: file, photos: photos.length ? photos : undefined, old: x.ink && x.ink !== file ? [{ at: new Date().toISOString(), ink: x.ink }, ...(x.old ?? [])].slice(0, 5) : x.old } : x)); live.current.pages = next; setPages(next); onPages(next); }
      }
      if (todo.length) setStatus('Guardado');
      return true;
    } catch (x) { todo.forEach((id) => dirty.current.add(id)); setStatus('Sin guardar'); notify((x as Error).message); return false; }
  }, [files, notify, onPages]);
  const mark = (id: string) => { dirty.current.add(id); setStatus('Guardando'); clearTimeout(timer.current); timer.current = setTimeout(() => void save(), 700); };
  function put(next: InkSheet, id = live.current.pages[live.current.i]!.id, remember = true) {
    const h = history(id), old = sheets.current.get(id) ?? emptySheet();
    if (remember) { h.undo = [...h.undo.slice(-99), old]; h.redo = []; }
    sheets.current.set(id, next); mark(id);
  }
  function travel(from: 'undo' | 'redo') {
    const id = page.id, h = history(id), s = h[from][h[from].length - 1]; if (!s || edit) return;
    h[from] = h[from].slice(0, -1); h[from === 'undo' ? 'redo' : 'undo'].push(sheets.current.get(id)!);
    sheets.current.set(id, s); mark(id); surface.current?.show(s, page, true);
  }
  const apply = (s: InkSheet, keep = false) => { put(s); surface.current?.show(s, live.current.pages[live.current.i]!, keep); };

  function commit() {
    const t = editing.current; if (!t) return; editing.current = null; setEdit(null); surface.current?.hide([]); surface.current?.settleBack();
    const now = surface.current!.sheet, text = t.text.trimEnd(), old = now.texts.find((x) => x.id === t.id);
    if (!text ? !old : old?.text === text && old.size === t.size && old.color === t.color) return;
    const texts = text ? [...now.texts.filter((x) => x.id !== t.id), old ? keepCorner(old, layText({ ...t, text })) : layText({ ...t, text })] : now.texts.filter((x) => x.id !== t.id);
    apply({ ...now, texts });
  }
  const on = useRef({ put, commit, change, save, travel });
  useEffect(() => { on.current = { put, commit, change, save, travel }; });

  useEffect(() => {
    const s = new InkSurface(root.current!, cfg, {
      change: (x) => on.current.put(x), select: setPicked, view: () => tick((n) => n + 1),
      photo: files.photo,
      pen: () => setPrefs((o) => (o.seenPen ? o : { ...o, seenPen: true, penOnly: true })),
      text: (t) => { if (editing.current) { on.current.commit(); return; } editing.current = t; flushSync(() => setEdit(t)); surface.current?.hide([t.id]); surface.current?.reveal(t.y); const a = area.current; a?.focus({ preventScroll: true }); a?.setSelectionRange(a.value.length, a.value.length); },
    });
    surface.current = s; return () => { s.destroy(); surface.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la superficie vive lo mismo que la pantalla; los cambios llegan por configure
  }, []);
  const same = JSON.stringify(cfg);
  useEffect(() => { surface.current?.configure(JSON.parse(same) as InkConfig); }, [same]);

  // Al cambiar de hoja se abre su archivo.
  useEffect(() => {
    let alive = true; const p = live.current.pages.find((x) => x.id === page.id)!, s = surface.current!, ready = sheets.current.get(p.id);
    s.locked = !ready;
    if (ready) { s.show(ready, p); return; }
    s.show(emptySheet(), p);
    const seed = seeds.current.get(p.id);
    void (p.ink ? files.get(p.ink) : seed ? files.get(seed).then((j) => j ?? JSON.stringify(emptySheet())) : Promise.resolve(JSON.stringify(emptySheet()))).then((json) => { if (!alive) return; const sheet = readSheet(json); setLost(!sheet); if (sheet) { sheets.current.set(p.id, sheet); s.locked = false; s.show(sheet, live.current.pages.find((x) => x.id === p.id) ?? p); tick((n) => n + 1); } });
    return () => { alive = false; setLost(false); };
  }, [page.id, files]);

  useEffect(() => {
    const hide = () => { on.current.commit(); void on.current.save(); }, body = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => {
      if (editing.current) { if (e.key === 'Escape') on.current.commit(); return; }
      if ((e.target as HTMLElement).closest?.('input,select')) return;
      const s = surface.current!, ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (ctrl && k === 'z') { e.preventDefault(); on.current.travel(e.shiftKey ? 'redo' : 'undo'); }
      else if (ctrl && k === 'y') { e.preventDefault(); on.current.travel('redo'); }
      else if ((k === 'delete' || k === 'backspace') && s.selected.size) { e.preventDefault(); remove(); }
      else if (s.selected.size && k.startsWith('arrow')) { e.preventDefault(); const d = e.shiftKey ? 50 : 10; s.nudge({ dx: k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0, dy: k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0 }); }
      else if (s.selected.size && !ctrl && '+=-[]'.includes(k)) { e.preventDefault(); s.nudge(k === '[' ? { a: -Math.PI / 36 } : k === ']' ? { a: Math.PI / 36 } : { k: k === '-' ? 0.9 : 1.1 }); }
      else if (k === 'escape') { s.pick(new Set()); setPanel(''); }
    };
    addEventListener('pagehide', hide); document.addEventListener('visibilitychange', hide); addEventListener('keydown', key);
    return () => { removeEventListener('pagehide', hide); document.removeEventListener('visibilitychange', hide); removeEventListener('keydown', key); document.body.style.overflow = body; void on.current.save(); };
  }, []);
  useLayoutEffect(() => { const a = area.current; if (a && edit) { a.style.height = 'auto'; a.style.height = `${a.scrollHeight}px`; } });

  // Selección
  const chosen = (s: InkSheet, inside: boolean) => { const ids = surface.current!.selected; return { strokes: s.strokes.filter((x) => ids.has(x.id) === inside), texts: s.texts.filter((x) => ids.has(x.id) === inside), items: s.items.filter((x) => ids.has(x.id) === inside) }; };
  function remove() { const s = surface.current!; const next = { ...s.sheet, ...chosen(s.sheet, false) }; s.pick(new Set()); on.current.put(next); s.show(next, live.current.pages[live.current.i]!); }
  function paste(from = clip, by = 30) {
    if (!from) return; const s = surface.current!, strokes = from.strokes.map((x) => ({ ...x, id: crypto.randomUUID(), pts: x.pts.map((v, n) => (n % 4 < 2 ? v + by : v)) })), texts = from.texts.map((x) => ({ ...x, id: crypto.randomUUID(), x: x.x + by, y: x.y + by })), items = from.items.map((x) => ({ ...x, id: crypto.randomUUID(), x: x.x + by, y: x.y + by }));
    apply({ ...s.sheet, items: [...s.sheet.items, ...items], strokes: [...s.sheet.strokes, ...strokes], texts: [...s.sheet.texts, ...texts] }); s.pick(new Set([...strokes, ...texts, ...items].map((x) => x.id)));
  }
  /** Pega fotos o un sticker en el centro de lo que se ve, ya elegidos para acomodarlos. */
  function stick(list: Omit<Paste, 'id' | 'x' | 'y' | 'r'>[]) {
    const s = surface.current!, [cx, cy] = s.center(), n = (list.length - 1) / 2, items = list.map((x, q) => ({ ...x, id: crypto.randomUUID(), x: cx - x.w / 2 + (q - n) * 50, y: cy - x.h / 2 + (q - n) * 50, r: 0 }));
    change({ mode: 'lasso' }); setPanel(''); apply({ ...s.sheet, items: [...s.sheet.items, ...items] }); s.configure({ ...cfg, mode: 'lasso' }); s.pick(new Set(items.slice(-1).map((x) => x.id)));
  }
  async function addPhotos() {
    commit(); const s = surface.current!, id = page.id, room = Math.min(MAX_SHEET_PHOTOS - s.sheet.items.filter((x) => x.photo).length, 300 - s.sheet.items.length);
    if (room < 1) { notify(`Cada hoja admite ${MAX_SHEET_PHOTOS} fotos`); return; }
    try {
      const got = (await files.pick(Math.min(10, room))).slice(0, room); if (!got.length || live.current.pages[live.current.i]?.id !== id) return;
      stick(got.map((p) => { const z = Math.min(460 / p.w, 460 / p.h); return { photo: p.id, w: Math.round(p.w * z), h: Math.round(p.h * z), frame: true }; }));
    } catch (x) { notify((x as Error).message); }
  }
  async function addMap() {
    commit(); const id = page.id; try { const m = await files.map!(); if (!m || live.current.pages[live.current.i]?.id !== id) return; const { w, h } = pageSize(live.current.pages[live.current.i]!), z = Math.min((w * 0.86) / m.w, (h * 0.6) / m.h); stick([{ photo: m.id, w: Math.round(m.w * z), h: Math.round(m.h * z), frame: true }]); } catch (x) { notify((x as Error).message); }
  }
  function addSticker(x: Sticker) { commit(); if (surface.current!.sheet.items.length >= 300) { notify('La hoja ya está llena'); return; } const z = x.w > 200 ? 1.2 : x.w > 100 ? 1.6 : 1.8; stick([{ sticker: x.id, w: x.w * z, h: x.h * z }]); }
  /** Cambia solo las fotos y los stickers elegidos. */
  const arrange = (f: (mine: Paste[], rest: Paste[]) => Paste[]) => { const s = surface.current!, ids = s.selected; apply({ ...s.sheet, items: f(s.sheet.items.filter((x) => ids.has(x.id)), s.sheet.items.filter((x) => !ids.has(x.id))) }, true); };
  function tint(c: string) {
    if (picked) { const s = surface.current!, ids = s.selected, f = <T extends { id: string; color: string }>(x: T): T => (ids.has(x.id) ? { ...x, color: c } : x); apply({ ...s.sheet, strokes: s.sheet.strokes.map(f), texts: s.sheet.texts.map(f) }, true); return; }
    change({ colors: { ...prefs.colors, [inkOf]: c } });
    if (editing.current) { editing.current = { ...editing.current, color: c }; setEdit(editing.current); }
  }

  // Hojas
  const go = (n: number) => { commit(); setPanel(''); live.current.i = n; setI(n); };
  function addPage() { commit(); setPanel(''); if (pages.length >= 60) { notify('Cada entrada admite 60 hojas'); return; } const p = newPage(page); update([...live.current.pages.slice(0, i + 1), p, ...live.current.pages.slice(i + 1)], i + 1); }
  function twin() { commit(); if (pages.length >= 60) { notify('Cada entrada admite 60 hojas'); return; } const p = newPage(page); sheets.current.set(p.id, surface.current!.sheet); update([...live.current.pages.slice(0, i + 1), p, ...live.current.pages.slice(i + 1)], i + 1); mark(p.id); setPanel(''); }
  function shift(d: number) { const l = [...live.current.pages]; [l[i], l[i + d]] = [l[i + d]!, l[i]!]; update(l, i + d); }
  function drop() {
    commit(); const all = live.current.pages, was = i, rest = all.filter((x) => x.id !== page.id), next = rest.length ? rest : [newPage(page)]; update(next, Math.min(i, next.length - 1)); setPanel('');
    notify('Hoja eliminada', () => update([...live.current.pages.filter((x) => rest.length || x.ink).slice(0, was), page, ...live.current.pages.filter((x) => rest.length || x.ink).slice(was)], was));
  }
  function look(p: Partial<PaperLook>) {
    commit(); const next = { ...page, ...p }, s = surface.current!, a = pageSize(page), b = pageSize(next); update(live.current.pages.map((x) => (x.id === page.id ? next : x)));
    let t = s.sheet; if (!isBlankSheet(t)) { if (next.tone !== page.tone) t = swapInk(t, next.tone); if (a.w !== b.w || a.h !== b.h) t = fitSheet(t, next); }
    if (t !== s.sheet) { put(t, page.id); s.show(t, next); } else s.show(t, next, true);
  }
  /** Usa un papel propio en esta hoja si está vacía; si no, agrega otra. */
  async function usePaper(o: OwnPaper) {
    commit(); const sheet = o.ink ? readSheet(await files.get(o.ink)) : null; if (o.ink && !sheet) { notify('Ese papel no está completo en este dispositivo.'); return; }
    const s = surface.current; if (!s || s.locked) return;
    if (isBlankSheet(s.sheet)) { const next = { ...live.current.pages[live.current.i]!, ...lookOf(o) }; update(live.current.pages.map((x) => (x.id === next.id ? next : x))); if (sheet) { put(sheet, next.id); s.show(sheet, next); } else s.show(s.sheet, next); setPanel(''); return; }
    const all = live.current.pages, n = live.current.i + 1; if (all.length >= 60) { notify('Cada entrada admite 60 hojas'); return; }
    const p = newPage(o); if (o.ink) seeds.current.set(p.id, o.ink); update([...all.slice(0, n), p, ...all.slice(n)], n); setPanel(''); notify('Se agregó una hoja con ese papel');
  }
  async function keepPaper(name: string) {
    commit(); const s = surface.current!.sheet, blank = isBlankSheet(s), ink = blank ? undefined : crypto.randomUUID(), photos = photosOf(s);
    try { if (ink) await files.put(JSON.stringify(s), ink); await own.save({ id: crypto.randomUUID(), name, ...lookOf(page), ink, photos: photos.length ? photos : undefined, updatedAt: '' }); setNaming(null); notify('Papel guardado'); } catch (x) { notify((x as Error).message); }
  }
  async function recover(ink: string) {
    const s = readSheet(await files.get(ink)); if (!s) { notify('Esa versión no está en este dispositivo.'); return; }
    apply(s); setPanel(''); notify('Versión recuperada', () => travelTo());
  }
  const travelTo = () => on.current.travel('undo');
  async function share(kind: 'png' | 'pdf') {
    commit(); if (!(await save())) return; setPanel('');
    const list: HTMLCanvasElement[] = [];
    for (const p of kind === 'png' ? [page] : live.current.pages) { const s = sheets.current.get(p.id) ?? (p.ink ? readSheet(await files.get(p.ink)) : emptySheet()); if (s) await loadPhotos(s, files.photo); if (s) list.push(sheetCanvas(s, p, kind === 'png' ? 2000 : 1600)); }
    try { await files.share(list, kind); } catch (x) { if ((x as Error).name !== 'AbortError') notify('No se pudo exportar la hoja.'); }
  }
  async function done() {
    commit(); if (!(await save())) return;
    // Las hojas que se quedaron en blanco no se guardan.
    const kept = live.current.pages.filter((p) => { const s = sheets.current.get(p.id); return p.old?.length || (p.ink && (!s || !isBlankSheet(s))); });
    if (kept.length !== live.current.pages.length || kept.some((p, n) => p !== live.current.pages[n])) onPages(kept);
    if (files.picture) for (const p of kept) { const file = session.current.get(p.id), s = sheets.current.get(p.id); if (file && s) await loadPhotos(s, files.photo); if (file && s) await files.picture(sheetCanvas(s, p, 1600), file).catch(() => {}); }
    onDone();
  }

  const h = past.current.get(page.id), zoom = surface.current?.zoom ?? 1, spot = edit && surface.current ? surface.current.toScreen(edit.x, edit.y) : null, k = surface.current?.view.k ?? 1;
  const tools: [InkMode, string, LucideIcon][] = [['pen', inkToolNames[prefs.tool], toolIcons[prefs.tool]], ['eraser', 'Borrador', Eraser], ['lasso', 'Seleccionar', Lasso], ['shape', 'Figuras', Shapes], ['text', 'Texto', Type]];
  const press = (m: InkMode) => { commit(); if (prefs.mode === m) setPanel(panel === 'tool' ? '' : 'tool'); else { change({ mode: m }); setPanel(''); } };
  const pivot = edit?.r ? textBox(edit) : null, turnAt = pivot ? `${(pivot.w / 2) * k}px ${(pivot.h / 2) * k}px` : undefined;
  const mine = picked && surface.current ? chosen(surface.current.sheet, true) : null, snaps = mine?.items.filter((x) => x.photo) ?? [];
  const colors = <div className="ink-colors" role="group" aria-label="Color">{PEN_COLORS.map((c, n) => <button key={c} aria-label={penColorNames[n]} title={penColorNames[n]} aria-pressed={!picked && color === c} style={{ background: c }} onClick={() => tint(c)} />)}
    <label title="Otro color" aria-label="Otro color"><input type="color" value={color} onChange={(e) => tint(e.target.value.toUpperCase())} /><Plus size={16} aria-hidden /></label></div>;
  const range = (label: string, v: number, min: number, max: number, step: number, set: (n: number) => void, unit = '') => <label className="ink-range"><span>{label}</span><input type="range" min={min} max={max} step={step} value={v} style={{ '--at': `${((v - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => set(Number(e.target.value))} /><b>{Math.round(v * 10) / 10}{unit}</b></label>;
  const choose = <T extends string>(label: string, list: readonly T[], now: T, names: Record<T, string>, icons: Record<T, LucideIcon> | null, set: (t: T) => void) => <div className="ink-choice" role="group" aria-label={label}>{list.map((t) => { const I: LucideIcon | undefined = icons?.[t]; return <button key={t} aria-pressed={now === t} onClick={() => set(t)}>{I && <I size={21} strokeWidth={1.6} aria-hidden />}<span>{names[t]}</span></button>; })}</div>;

  return createPortal(
    <div className="inked" role="dialog" aria-modal="true" aria-label="Escribir a mano">
      <header><button className="btn accent" onClick={() => void done()}>Listo</button><span className="when" role="status">{status}</span>
        <button className="icon-btn" aria-label="Deshacer" title="Deshacer" disabled={!h?.undo.length} onClick={() => travel('undo')}><Undo2 size={20} strokeWidth={1.6} /></button>
        <button className="icon-btn" aria-label="Rehacer" title="Rehacer" disabled={!h?.redo.length} onClick={() => travel('redo')}><Redo2 size={20} strokeWidth={1.6} /></button>
        <button className="icon-btn" aria-label="Opciones de la hoja" title="Opciones de la hoja" aria-expanded={panel === 'page'} onClick={() => { commit(); setPanel(panel === 'page' ? '' : 'page'); }}><Ellipsis size={20} strokeWidth={1.6} /></button></header>
      <div className="ink-stage" ref={root} onPointerDownCapture={() => { if (panel) setPanel(''); }}>
        {edit && spot && <textarea ref={area} aria-label="Texto en la hoja" value={edit.text} maxLength={2000} rows={1} onBlur={commit} onChange={(e) => { editing.current = { ...edit, text: e.target.value }; setEdit(editing.current); }}
          style={{ left: spot[0], top: spot[1], width: edit.w * k + 4, fontSize: edit.size * k, lineHeight: LINE, color: edit.color, fontFamily: INK_FONT, outlineColor: tone.rule, transform: edit.r ? `rotate(${edit.r}rad)` : undefined, transformOrigin: turnAt }} />}
        {lost && <p className="ink-lost">Esta hoja no está en este dispositivo.</p>}
      </div>
      <nav className="ink-pages" aria-label="Hojas"><button aria-label="Hoja anterior" disabled={!i} onClick={() => go(i - 1)}><ChevronLeft size={18} /></button><span>{i + 1} de {pages.length}</span>{i < pages.length - 1 ? <button aria-label="Hoja siguiente" onClick={() => go(i + 1)}><ChevronRight size={18} /></button> : <button aria-label="Agregar una hoja" title="Agregar una hoja" onClick={addPage}><Plus size={18} /></button>}
        {Math.abs(zoom - 1) > 0.02 && <button className="ink-zoom" aria-label="Ajustar a la pantalla" onClick={() => surface.current?.fit()}>{Math.round(zoom * 100)}%</button>}</nav>
      <footer>
        {panel === 'tool' && <section className="ink-panel" aria-label="Opciones de la herramienta">
          {prefs.mode === 'pen' && <>{choose('Punta', INK_TOOLS, prefs.tool, inkToolNames, toolIcons, (t) => change({ tool: t }))}{colors}{range('Grosor', width, inkSizes[prefs.tool].min, inkSizes[prefs.tool].max, 0.5, (n) => change({ widths: { ...prefs.widths, [prefs.tool]: n } }))}{range('Opacidad', Math.round(alpha * 100), 10, 100, 5, (n) => change({ alphas: { ...prefs.alphas, [prefs.tool]: n / 100 } }), '%')}<p className="muted">Al terminar una línea o figura, deja quieto el lápiz un momento para enderezarla.</p></>}
          {prefs.mode === 'eraser' && <>{choose('Qué borra', ['part', 'whole'] as const, prefs.whole ? 'whole' : 'part', { part: 'Solo lo que toca', whole: 'El trazo completo' }, null, (t) => change({ whole: t === 'whole' }))}{range('Tamaño', prefs.reach, 4, 50, 1, (n) => change({ reach: n }))}</>}
          {prefs.mode === 'lasso' && <><p className="muted">Toca una foto, un sticker o un texto para moverlo, o encierra varias cosas. Con el punto de arriba giras y con el de la esquina cambias el tamaño. También puedes usar dos dedos.</p>{clip && <button className="btn" onClick={() => { paste(); setPanel(''); }}>Pegar</button>}</>}
          {prefs.mode === 'shape' && <>{choose('Figura', SHAPES, prefs.shape, shapeNames, shapeIcons, (t) => { change({ shape: t }); setPanel(''); })}{colors}{range('Grosor', width, inkSizes[prefs.tool].min, inkSizes[prefs.tool].max, 0.5, (n) => change({ widths: { ...prefs.widths, [prefs.tool]: n } }))}</>}
          {prefs.mode === 'text' && <><p className="muted">Toca la hoja donde quieras escribir. Toca un texto para corregirlo.</p>{colors}{range('Tamaño', prefs.size, 18, 120, 2, (n) => change({ size: n }))}</>}
        </section>}
        {panel === 'add' && <section className="ink-panel" aria-label="Fotos y stickers">
          <div className="ink-add"><button className="btn accent" onClick={() => void addPhotos()}><ImagePlus size={18} strokeWidth={1.7} aria-hidden />Fotos</button>{files.map && <button className="btn" onClick={() => void addMap()}><MapIcon size={18} strokeWidth={1.7} aria-hidden />Mapa</button>}</div>
          <div className="ink-stickers" role="group" aria-label="Stickers">{STICKERS.map((x) => <button key={x.id} aria-label={x.name} title={x.name} className={x.w > 200 ? 'long' : undefined} onClick={() => addSticker(x)}><svg viewBox={`-6 -4 ${x.w + 12} ${x.h + 10}`} aria-hidden strokeLinecap="round" strokeLinejoin="round">{stickerParts(x).map((p, q) => <path key={q} d={p.d} fill={p.fill ?? 'none'} stroke={p.line} strokeWidth={p.width} opacity={p.alpha} transform={p.dy ? `translate(0 ${p.dy})` : undefined} />)}</svg></button>)}</div>
        </section>}
        {panel === 'page' && <section className="ink-panel" aria-label="Opciones de la hoja">
          <div className="ink-tabs" role="group" aria-label="Opciones">{([['paper', 'Papel'], ['page', `Hoja ${i + 1}`]] as const).map(([t, l]) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{l}</button>)}</div>
          {tab === 'paper' ? <>{choose('Papel', PAPERS, page.paper, paperNames, null, (t) => look({ paper: t }))}
          <div className="ink-colors" role="group" aria-label="Color del papel">{PAPER_TINTS.map((t) => <button key={t.name} aria-label={t.name} title={t.name} aria-pressed={page.tone === t.tone && page.tint === t.tint} style={{ background: paperColors(t).fill }} onClick={() => look({ tone: t.tone, tint: t.tint })} />)}</div>
          {page.paper !== 'blank' && range('Espacio', page.gap ?? GAP, 28, 100, 2, (n) => look({ gap: n === GAP ? undefined : n }))}
          {choose('Tamaño', PAPER_SIZES, page.size ?? 'a4', paperSizeNames, null, (t) => look({ size: t === 'a4' ? undefined : t, wide: t === 'square' ? undefined : page.wide }))}
          {page.size !== 'square' && choose('Orientación', ['tall', 'wide'] as const, page.wide ? 'wide' : 'tall', { tall: 'Vertical', wide: 'Horizontal' }, null, (t) => look({ wide: t === 'wide' || undefined }))}
          <h3>Mis papeles</h3>{own.list.length > 0 && <ul className="ink-own">{own.list.map((o) => <li key={o.id}><button onClick={() => void usePaper(o)}><i style={{ background: paperColors(o).fill }} aria-hidden />{o.name}</button><button aria-label={`Eliminar el papel ${o.name}`} onClick={() => { own.remove(o.id); notify('Papel eliminado', () => void own.save(o)); }}><X size={17} aria-hidden /></button></li>)}</ul>}
          {naming === null ? <button className="btn" onClick={() => setNaming('')}>Guardar esta hoja como papel</button> : <div className="ink-name"><input aria-label="Nombre del papel" placeholder="Nombre" autoFocus maxLength={40} value={naming} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && naming.trim()) void keepPaper(naming); }} /><button className="btn accent" disabled={!naming.trim()} onClick={() => void keepPaper(naming)}>Guardar</button></div>}</> : <>
          <div className="ink-choice"><button disabled={!i} onClick={() => shift(-1)}>Mover antes</button><button disabled={i === pages.length - 1} onClick={() => shift(1)}>Mover después</button><button onClick={twin}>Duplicar</button><button className="bad" onClick={drop}>Eliminar</button></div>
          <h3>Exportar</h3><div className="ink-choice"><button onClick={() => void share('png')}>Esta hoja como imagen</button><button onClick={() => void share('pdf')}>{pages.length > 1 ? 'Todas en PDF' : 'PDF'}</button></div>
          <button className="switch-row" role="switch" aria-checked={prefs.penOnly} onClick={() => change({ penOnly: !prefs.penOnly, seenPen: true })}><span><b>Escribir solo con el lápiz</b><small>El dedo mueve la hoja y la palma no deja marcas.</small></span><i aria-hidden /></button>
          {page.old?.length ? <><h3>Versiones anteriores</h3><div className="ink-choice">{page.old.map((o) => <button key={o.ink} onClick={() => void recover(o.ink)}>{new Date(o.at).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</button>)}</div></> : null}</>}
        </section>}
        {picked > 0 && !panel && <section className="ink-panel" aria-label="Selección"><div className="ink-choice">{mine && mine.items.length > 0 && <><button onClick={() => arrange((m, r) => [...r, ...m])}><BringToFront size={18} aria-hidden /><span>Al frente</span></button><button onClick={() => arrange((m, r) => [...m, ...r])}><SendToBack size={18} aria-hidden /><span>Atrás</span></button></>}{snaps.length > 0 && <button aria-pressed={snaps.every((x) => x.frame)} onClick={() => { const on = !snaps.every((x) => x.frame), ids = surface.current!.selected, s = surface.current!; apply({ ...s.sheet, items: s.sheet.items.map((x) => (x.photo && ids.has(x.id) ? { ...x, frame: on } : x)) }, true); }}><Frame size={18} aria-hidden /><span>Marco</span></button>}<button onClick={() => paste({ ...chosen(surface.current!.sheet, true) })}><Plus size={18} aria-hidden /><span>Duplicar</span></button><button onClick={() => { clip = chosen(surface.current!.sheet, true); surface.current!.pick(new Set()); notify('Copiado. Para pegarlo, toca el lazo.'); }}><Copy size={18} aria-hidden /><span>Copiar</span></button><button className="bad" onClick={remove}><Trash2 size={18} aria-hidden /><span>Borrar</span></button></div>{mine && mine.strokes.length + mine.texts.length > 0 && colors}</section>}
        <div className="ink-tools" role="toolbar" aria-label="Herramientas">{tools.map(([m, name, I]) => <button key={m} aria-label={name} title={name} aria-pressed={prefs.mode === m} onPointerDown={(e) => e.preventDefault()} onClick={() => press(m)}><I size={22} strokeWidth={1.6} /></button>)}
          <button aria-label="Fotos y stickers" title="Fotos y stickers" aria-expanded={panel === 'add'} onPointerDown={(e) => e.preventDefault()} onClick={() => { commit(); surface.current?.pick(new Set()); setPanel(panel === 'add' ? '' : 'add'); }}><StickerIcon size={22} strokeWidth={1.6} /></button>
          <button className="ink-dot" aria-label={`Color y grosor: ${penColorNames[PEN_COLORS.indexOf(color)] ?? 'personalizado'}`} onPointerDown={(e) => e.preventDefault()} onClick={() => { if (prefs.mode === 'eraser' || prefs.mode === 'lasso') { change({ mode: 'pen' }); setPanel('tool'); } else setPanel(panel === 'tool' ? '' : 'tool'); }}><i style={{ background: color }} /></button></div>
      </footer>
    </div>, document.body);
}

/** Una hoja ya escrita, para verla sin editarla. */
export function Leaf({ page, files, width = 900, label }: { page: InkPage; files: Pick<InkFiles, 'get' | 'photo'>; width?: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), [lost, setLost] = useState(false);
  useEffect(() => {
    let on = true;
    void Promise.all([page.ink ? files.get(page.ink) : undefined, document.fonts.load(`20px ${INK_FONT}`).catch(() => [])]).then(async ([json]) => {
      const s = readSheet(json); if (s && on) await loadPhotos(s, files.photo); const c = ref.current; if (!on || !c) return; setLost(!s);
      const d = sheetCanvas(s ?? emptySheet(), page, width); c.width = d.width; c.height = d.height; c.getContext('2d')!.drawImage(d, 0, 0);
    });
    return () => { on = false; };
  }, [page, files, width]);
  return <><canvas ref={ref} className="leaf-page" role="img" aria-label={label ?? 'Hoja escrita a mano'} width={10} height={14} />{lost && <small className="muted">Esta hoja no está en este dispositivo.</small>}</>;
}
