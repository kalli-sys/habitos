import {
  emptySheet, eraseAt, inkOrder, lasso, LINE, PAGE, paperPath, paperText, paperTones, selectionBox, shapePoints, straighten, strokeBox, strokePath, textBox, touches, transform,
  type Box, type InkPage, type InkSheet, type InkTool, type PenStroke, type PenText, type Shape,
} from '@habitos/core';

export const INK_FONT = "'Newsreader Variable', 'Newsreader', Georgia, serif";
export type InkMode = 'pen' | 'eraser' | 'lasso' | 'shape' | 'text';
export interface InkConfig { mode: InkMode; tool: InkTool; color: string; width: number; alpha: number; shape: Shape; whole: boolean; reach: number; size: number; penOnly: boolean }
type Look = Pick<InkPage, 'paper' | 'tone'>;
interface View { k: number; x: number; y: number }

const paths = new WeakMap<PenStroke, Path2D>();
const pathOf = (s: PenStroke) => { let p = paths.get(s); if (!p) { p = new Path2D(strokePath(s)); paths.set(s, p); } return p; };
const papers = new Map<string, Path2D>();
const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function drawStroke(c: CanvasRenderingContext2D, s: PenStroke) { c.globalAlpha = s.alpha; c.fillStyle = s.color; c.fill(pathOf(s)); c.globalAlpha = 1; }
function drawText(c: CanvasRenderingContext2D, t: PenText) {
  c.font = `${t.size}px ${INK_FONT}`; c.fillStyle = t.color; c.textBaseline = 'alphabetic';
  t.lines.forEach((l, i) => c.fillText(l, t.x, t.y + t.size * (LINE * i + 0.98)));
}
/** Dibuja la hoja en sus propias unidades. El lienzo ya debe tener la escala puesta. */
export function paintSheet(c: CanvasRenderingContext2D, sheet: InkSheet, look: Look, o: { skip?: Set<string>; near?: Box } = {}) {
  const tone = paperTones[look.tone];
  c.save(); c.beginPath(); c.rect(0, 0, PAGE.w, PAGE.h); c.fillStyle = tone.fill; c.fill(); c.clip();
  if (look.paper !== 'blank') {
    let p = papers.get(look.paper); if (!p) { p = new Path2D(paperPath(look.paper)); papers.set(look.paper, p); }
    c.strokeStyle = tone.rule; c.lineCap = 'round'; c.lineWidth = look.paper === 'dots' ? 5 : 1.5; c.stroke(p);
    c.fillStyle = tone.soft; c.textBaseline = 'alphabetic'; for (const t of paperText(look.paper)) { c.font = `${t.size}px ${INK_FONT}`; c.fillText(t.text, t.x, t.y); }
  }
  const seen = (b: Box) => !o.near || meets(b, o.near);
  for (const s of inkOrder(sheet.strokes)) if (!o.skip?.has(s.id) && seen(strokeBox(s))) drawStroke(c, s);
  for (const t of sheet.texts) if (!o.skip?.has(t.id) && seen(textBox(t))) drawText(c, t);
  c.restore();
}
let gauge: CanvasRenderingContext2D | null = null;
/** Parte un texto en renglones que caben en `w`. */
export function wrapText(text: string, w: number, size: number): string[] {
  gauge ??= document.createElement('canvas').getContext('2d')!; gauge.font = `${size}px ${INK_FONT}`;
  const out: string[] = [], fits = (s: string) => gauge!.measureText(s).width <= w;
  for (const line of text.split('\n')) {
    let cur = '';
    for (let word of line.split(/(?<= )/)) {
      if (fits((cur + word).trimEnd())) { cur += word; continue; }
      if (cur) out.push(cur.trimEnd());
      while (!fits(word) && word.length > 1) { let n = word.length - 1; while (n > 1 && !fits(word.slice(0, n))) n--; out.push(word.slice(0, n)); word = word.slice(n); }
      cur = word;
    }
    out.push(cur.trimEnd());
  }
  return out;
}
export function sheetCanvas(sheet: InkSheet, look: Look, width: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), k = width / PAGE.w; c.width = width; c.height = Math.round(PAGE.h * k);
  const x = c.getContext('2d')!; x.scale(k, k); paintSheet(x, sheet, look);
  return c;
}

interface Events {
  change: (s: InkSheet) => void;
  select: (n: number) => void;
  /** Se tocó la hoja con la herramienta de texto. Debe responder en el mismo toque para que el teclado se abra. */
  text: (t: PenText) => void;
  view: () => void;
  pen: () => void;
}
type Act =
  | { kind: 'ink'; id: number; pts: number[]; last: [number, number]; t: number; held: boolean; press: number }
  | { kind: 'shape'; id: number; a: [number, number]; b: [number, number] }
  | { kind: 'erase'; id: number; last: [number, number]; before: InkSheet }
  | { kind: 'lasso'; id: number; poly: [number, number][] }
  | { kind: 'move'; id: number; a: [number, number]; dx: number; dy: number }
  | { kind: 'scale'; id: number; box: Box; k: number }
  | { kind: 'tap'; id: number; at: [number, number]; sx: number; sy: number }
  | { kind: 'pan'; ids: number[]; from: View; pts: [number, number][] };

/** Superficie para escribir: recibe el lápiz, el dedo o el ratón y dibuja la hoja. No sabe de botones ni de guardado. */
export class InkSurface {
  sheet: InkSheet = emptySheet();
  view: View = { k: 1, x: 0, y: 0 };
  selected = new Set<string>();
  locked = false;
  private look: Look = { paper: 'dots', tone: 'light' };
  private hidden = new Set<string>();
  private base = document.createElement('canvas');
  private live = document.createElement('canvas');
  private fingers = new Map<number, [number, number]>();
  private act: Act | null = null;
  private hold: ReturnType<typeof setTimeout> | undefined;
  private frame = 0; private stale = false; private w = 0; private h = 0; private dpr = 1; private fitted = true;
  /** La vista antes de subir la hoja, y si el último toque fue con ratón: sin teclado en pantalla no hace falta moverla. */
  private before: View | null = null; private mouse = false;
  private hover: [number, number] | null = null;
  private watch: ResizeObserver; private off = new AbortController();

  constructor(private root: HTMLElement, private cfg: InkConfig, private on: Events) {
    for (const c of [this.base, this.live]) { c.setAttribute('aria-hidden', 'true'); root.append(c); }
    const o = { signal: this.off.signal }, l = this.live;
    l.addEventListener('pointerdown', this.down, o); l.addEventListener('pointermove', this.move, o);
    l.addEventListener('pointerup', this.up, o); l.addEventListener('pointercancel', this.cancel, o);
    l.addEventListener('pointerleave', () => { this.hover = null; this.draw(); }, o);
    l.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    // Sin esto, el iPad muestra la lupa o selecciona texto al escribir rápido.
    l.addEventListener('touchstart', (e) => e.preventDefault(), { ...o, passive: false }); l.addEventListener('touchmove', (e) => e.preventDefault(), { ...o, passive: false });
    l.addEventListener('wheel', this.wheel, { ...o, passive: false });
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(root);
    void document.fonts.load(`20px ${INK_FONT}`).then(() => this.draw(true)).catch(() => {});
    this.resize();
  }
  destroy() { this.off.abort(); this.watch.disconnect(); clearTimeout(this.hold); cancelAnimationFrame(this.frame); this.base.remove(); this.live.remove(); }
  configure(c: InkConfig) { this.cfg = c; if (c.mode !== 'lasso') this.pick(new Set()); this.live.style.cursor = c.mode === 'eraser' ? 'none' : c.mode === 'text' ? 'text' : 'crosshair'; this.draw(); }
  show(sheet: InkSheet, look: Look, keep = false) { this.sheet = sheet; this.look = look; if (!keep) this.selected = new Set(); else this.selected = new Set([...this.selected].filter((id) => sheet.strokes.some((s) => s.id === id) || sheet.texts.some((t) => t.id === id))); this.on.select(this.selected.size); this.draw(true); }
  hide(ids: string[]) { this.hidden = new Set(ids); this.draw(true); }
  pick(ids: Set<string>) { if (!ids.size && !this.selected.size) return; this.selected = ids; this.on.select(ids.size); this.draw(true); }
  toScreen(x: number, y: number): [number, number] { return [x * this.view.k + this.view.x, y * this.view.k + this.view.y]; }
  get zoom() { return this.view.k / this.fitScale(); }
  fit() { this.fitted = true; const k = this.fitScale(); this.view = { k, x: (this.w - PAGE.w * k) / 2, y: Math.max(12, (this.h - PAGE.h * k) / 2) }; this.on.view(); this.draw(true); }
  /** Sube la hoja para que el teclado no tape lo que se escribe. */
  reveal(y: number) { if (this.mouse) return; const top = this.h * 0.18, at = this.toScreen(0, y)[1]; if (at > this.h * 0.4) { this.before = { ...this.view }; this.view = { ...this.view, y: this.view.y - (at - top) }; this.on.view(); this.draw(true); } }
  /** Al terminar el texto, la hoja vuelve a donde estaba. */
  settleBack() { const b = this.before; this.before = null; if (b && b.k === this.view.k) { this.view = b; this.on.view(); this.draw(true); } }
  zoomBy(f: number) { this.zoomAt(this.w / 2, this.h / 2, f); }

  private fitScale() { return Math.min((this.w - 24) / PAGE.w, 1.15) || 1; }
  private resize() {
    const r = this.root.getBoundingClientRect(); if (!r.width || !r.height) return;
    this.w = r.width; this.h = r.height; this.dpr = Math.min(2.5, devicePixelRatio || 1);
    for (const c of [this.base, this.live]) { c.width = Math.round(this.w * this.dpr); c.height = Math.round(this.h * this.dpr); }
    if (this.fitted) this.fit(); else { this.settle(); this.draw(true); }
    // Cambiar el tamaño borra el lienzo: se dibuja ya para que no parpadee.
    this.render();
  }
  private zoomAt(x: number, y: number, f: number) {
    const fit = this.fitScale(), k = Math.min(fit * 8, Math.max(fit * 0.5, this.view.k * f)), r = k / this.view.k;
    this.view = { k, x: x - (x - this.view.x) * r, y: y - (y - this.view.y) * r }; this.fitted = false; this.settle(); this.on.view(); this.draw(true);
  }
  /** La hoja nunca se pierde de vista. */
  private settle() {
    const { k } = this.view, w = PAGE.w * k, h = PAGE.h * k, m = 12, hold = (v: number, size: number, room: number, tail: number) => (size + 2 * m <= room ? (room - size) / 2 : Math.min(m, Math.max(room - size - m - tail, v)));
    this.view = { k, x: hold(this.view.x, w, this.w, 0), y: hold(this.view.y, h, this.h, 90) };
  }
  private at(e: { clientX: number; clientY: number }): [number, number] { const r = this.live.getBoundingClientRect(); return [(e.clientX - r.left - this.view.x) / this.view.k, (e.clientY - r.top - this.view.y) / this.view.k]; }
  private emit(s: InkSheet) { this.sheet = s; this.on.change(s); this.draw(true); }

  // Entrada ----------------------------------------------------------------------
  private down = (e: PointerEvent) => {
    e.preventDefault(); if (e.pointerType === 'mouse' && e.button > 1) return;
    try { this.live.setPointerCapture(e.pointerId); } catch { /* el puntero ya se soltó */ }
    const pen = e.pointerType === 'pen'; this.mouse = e.pointerType === 'mouse';
    if (pen) { this.on.pen(); if (this.act?.kind === 'pan' || (this.act && this.fingers.size)) this.drop(); this.fingers.clear(); }
    if (e.pointerType === 'touch') {
      // Mientras el lápiz escribe, la palma no hace nada.
      if (this.act && !this.fingers.size) return;
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.fingers.size === 2 || this.cfg.penOnly) { if (this.act && this.act.kind !== 'pan') this.drop(); this.act = { kind: 'pan', ids: [...this.fingers.keys()], from: { ...this.view }, pts: [...this.fingers.values()] }; return; }
      if (this.fingers.size > 2) return;
    } else if (this.act) return;
    if (e.pointerType === 'mouse' && e.button === 1) { this.fingers.set(e.pointerId, [e.clientX, e.clientY]); this.act = { kind: 'pan', ids: [e.pointerId], from: { ...this.view }, pts: [[e.clientX, e.clientY]] }; return; }
    if (this.locked) return;
    const p = this.at(e), id = e.pointerId, mode: InkMode = pen && (e.buttons & 32) ? 'eraser' : this.cfg.mode;
    if (mode === 'pen') { this.act = { kind: 'ink', id, pts: [], last: p, t: e.timeStamp, held: false, press: 0.45 }; this.add(e, true); this.arm(); }
    else if (mode === 'shape') this.act = { kind: 'shape', id, a: p, b: p };
    else if (mode === 'eraser') { this.act = { kind: 'erase', id, last: p, before: this.sheet }; this.rub(p, p); this.hover = p; }
    else if (mode === 'text') this.act = { kind: 'tap', id, at: p, sx: e.clientX, sy: e.clientY };
    else {
      const b = this.selected.size ? selectionBox(this.sheet, this.selected) : null, m = 26 / this.view.k;
      if (b && Math.hypot(p[0] - b.x - b.w, p[1] - b.y - b.h) < m) this.act = { kind: 'scale', id, box: b, k: 1 };
      else if (b && p[0] > b.x - m / 2 && p[0] < b.x + b.w + m / 2 && p[1] > b.y - m / 2 && p[1] < b.y + b.h + m / 2) this.act = { kind: 'move', id, a: p, dx: 0, dy: 0 };
      else { this.pick(new Set()); this.act = { kind: 'lasso', id, poly: [p] }; }
    }
    this.draw(this.act.kind === 'move' || this.act.kind === 'scale');
  };
  private move = (e: PointerEvent) => {
    const a = this.act;
    if (!a) { if (this.cfg.mode === 'eraser' && e.pointerType !== 'touch') { this.hover = this.at(e); this.draw(); } return; }
    if (a.kind === 'pan') {
      if (!this.fingers.has(e.pointerId)) return;
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]); const now = a.ids.map((i) => this.fingers.get(i)!); if (now.some((q) => !q)) return;
      const r = this.live.getBoundingClientRect(), mid = (q: [number, number][]) => [q.reduce((n, v) => n + v[0], 0) / q.length - r.left, q.reduce((n, v) => n + v[1], 0) / q.length - r.top] as const, [ax, ay] = mid(a.pts), [bx, by] = mid(now);
      const far = (q: [number, number][]) => (q.length > 1 ? Math.max(20, Math.hypot(q[0]![0] - q[1]![0], q[0]![1] - q[1]![1])) : 1), fit = this.fitScale(), k = Math.min(fit * 8, Math.max(fit * 0.5, (a.from.k * far(now)) / far(a.pts))), z = k / a.from.k;
      this.view = { k, x: bx - (ax - a.from.x) * z, y: by - (ay - a.from.y) * z }; this.fitted = false; this.settle(); this.on.view(); this.draw(true); return;
    }
    if (e.pointerId !== a.id) return;
    const p = this.at(e);
    if (a.kind === 'ink') { if (!a.held) { const all = e.getCoalescedEvents?.() ?? []; for (const q of all.length ? all : [e]) this.add(q); } }
    else if (a.kind === 'shape') a.b = p;
    else if (a.kind === 'erase') { this.rub(a.last, p); a.last = p; this.hover = p; }
    else if (a.kind === 'lasso') a.poly.push(p);
    else if (a.kind === 'move') { a.dx = p[0] - a.a[0]; a.dy = p[1] - a.a[1]; }
    else if (a.kind === 'scale') a.k = Math.min(8, Math.max(0.15, Math.hypot(p[0] - a.box.x, p[1] - a.box.y) / Math.max(1, Math.hypot(a.box.w, a.box.h))));
    this.draw();
  };
  private up = (e: PointerEvent) => {
    const a = this.act; this.fingers.delete(e.pointerId);
    if (!a) return;
    if (a.kind === 'pan') { this.act = this.fingers.size && a.ids.length < 3 && this.cfg.penOnly ? { kind: 'pan', ids: [...this.fingers.keys()], from: { ...this.view }, pts: [...this.fingers.values()] } : this.fingers.size ? { ...a, ids: [-1] } : null; return; }
    if (e.pointerId !== a.id) return;
    clearTimeout(this.hold); this.act = null;
    if (a.kind === 'ink') { if (!a.held) this.add(e, true, a); this.addStroke(a.pts); }
    else if (a.kind === 'shape') { if (Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]) > 8) this.addStroke(shapePoints(this.cfg.shape, ...a.a, ...a.b)); }
    else if (a.kind === 'erase') { const now = this.sheet; if (now !== a.before) this.emit(now); if (e.pointerType === 'touch') this.hover = null; }
    else if (a.kind === 'lasso') this.pick(lasso(this.sheet, a.poly));
    else if (a.kind === 'move' && (a.dx || a.dy)) this.emit(transform(this.sheet, this.selected, { dx: a.dx, dy: a.dy }));
    else if (a.kind === 'scale' && a.k !== 1) { const s = transform(this.sheet, this.selected, { k: a.k, ox: a.box.x, oy: a.box.y }); this.emit({ ...s, texts: s.texts.map((t) => (this.selected.has(t.id) ? { ...t, lines: wrapText(t.text, t.w, t.size) } : t)) }); }
    else if (a.kind === 'tap' && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) < 12) this.write(a.at);
    this.draw(true);
  };
  private cancel = (e: PointerEvent) => { this.fingers.delete(e.pointerId); if (this.act && (this.act.kind === 'pan' || this.act.id === e.pointerId)) this.drop(); };
  /** Abandona lo que se estaba haciendo sin guardarlo. */
  private drop() { clearTimeout(this.hold); if (this.act?.kind === 'erase') this.sheet = this.act.before; this.act = null; this.hover = null; this.draw(true); }
  private wheel = (e: WheelEvent) => {
    e.preventDefault(); const r = this.live.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) this.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01));
    else { this.view = { ...this.view, x: this.view.x - e.deltaX, y: this.view.y - e.deltaY }; this.fitted = false; this.settle(); this.on.view(); this.draw(true); }
  };

  private add(e: PointerEvent, force = false, to = this.act) {
    if (to?.kind !== 'ink') return;
    const pen = e.pointerType === 'pen', [rx, ry] = this.at(e), n = to.pts.length;
    // Un suavizado leve quita el temblor sin que la línea se atrase.
    const f = !n || force ? 1 : pen ? 0.78 : 0.55, x = to.last[0] + (rx - to.last[0]) * f, y = to.last[1] + (ry - to.last[1]) * f, d = Math.hypot(x - to.last[0], y - to.last[1]);
    if (n && d < (force ? 0.05 : Math.max(0.9, 1.1 / this.view.k))) return;
    if (pen) to.press += ((e.pressure || 0.3) - to.press) * (n ? 0.5 : 1);
    // El dedo y el ratón no miden la fuerza: escribir rápido adelgaza la línea.
    else if (n) { const speed = (d * this.view.k) / Math.max(1, e.timeStamp - to.t); to.press += (Math.max(0.22, 0.68 - speed * 0.22) - to.press) * 0.22; }
    const alt = e.altitudeAngle ?? (Math.PI / 2 - Math.min(1.4, Math.hypot(e.tiltX || 0, e.tiltY || 0) * (Math.PI / 180))), tilt = pen ? Math.min(1, Math.max(0, (0.55 - alt / (Math.PI / 2)) / 0.4)) : 0;
    to.pts.push(Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(to.press * 100) / 100, Math.round(tilt * 100) / 100); to.t = e.timeStamp;
    if (n && Math.hypot(x - to.last[0], y - to.last[1]) * this.view.k > 1.5) this.arm();
    to.last = [x, y];
  }
  /** Al dejar quieto el lápiz al final de un trazo, la figura se endereza. */
  private arm() {
    clearTimeout(this.hold);
    this.hold = setTimeout(() => { const a = this.act; if (a?.kind !== 'ink' || a.held) return; const s = straighten(a.pts); if (s) { a.pts = s; a.held = true; this.draw(); } }, 600);
  }
  private stroke(pts: number[]): PenStroke { const { tool, color, width, alpha } = this.cfg; return { id: 'nuevo', tool, color, width, alpha, pts }; }
  private addStroke(pts: number[]) {
    if (pts.length < 4) return;
    this.emit({ ...this.sheet, strokes: [...this.sheet.strokes, { ...this.stroke(pts), id: crypto.randomUUID() }] });
  }
  private rub(a: [number, number], b: [number, number]) {
    const r = this.cfg.reach / this.view.k, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(1, r)));
    let s = this.sheet;
    for (let i = 1; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n, y = a[1] + ((b[1] - a[1]) * i) / n;
      if (s.strokes.some((q) => touches(q, x, y, r))) s = { ...s, strokes: this.cfg.whole ? s.strokes.filter((q) => !touches(q, x, y, r)) : s.strokes.flatMap((q) => eraseAt(q, x, y, r, () => crypto.randomUUID())) };
      if (this.cfg.whole) { const left = s.texts.filter((t) => { const q = textBox(t); return x < q.x || y < q.y || x > q.x + q.w || y > q.y + q.h; }); if (left.length < s.texts.length) s = { ...s, texts: left }; }
    }
    if (s !== this.sheet) { this.sheet = s; this.draw(true); }
  }
  private write([x, y]: [number, number]) {
    const old = [...this.sheet.texts].reverse().find((t) => { const b = textBox(t); return x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 8 && y <= b.y + b.h + 8; });
    if (!old && (x < 0 || y < 0 || x > PAGE.w || y > PAGE.h)) return;
    const { size, color } = this.cfg, left = Math.min(PAGE.w - 240, Math.max(20, x));
    this.on.text(old ?? { id: crypto.randomUUID(), x: Math.round(left), y: Math.round(y - size * 0.7), w: Math.round(Math.min(720, PAGE.w - left - 30)), size, color, text: '', lines: [] });
  }

  // Dibujo -----------------------------------------------------------------------
  private draw(all = false) { this.stale ||= all; if (!this.frame) this.frame = requestAnimationFrame(() => this.render()); }
  private set(c: CanvasRenderingContext2D) { const { k, x, y } = this.view, d = this.dpr; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.setTransform(k * d, 0, 0, k * d, x * d, y * d); }
  private render() {
    cancelAnimationFrame(this.frame); this.frame = 0; if (!this.w) return;
    const a = this.act, drag = a?.kind === 'move' || a?.kind === 'scale', { k, x, y } = this.view;
    if (this.stale) {
      this.stale = false; const c = this.base.getContext('2d')!; this.set(c);
      paintSheet(c, this.sheet, this.look, { skip: drag ? new Set([...this.hidden, ...this.selected]) : this.hidden, near: { x: -x / k, y: -y / k, w: this.w / k, h: this.h / k } });
    }
    const c = this.live.getContext('2d')!; this.set(c); c.save();
    if (a?.kind === 'ink' || a?.kind === 'shape') {
      c.beginPath(); c.rect(0, 0, PAGE.w, PAGE.h); c.clip(); const pts = a.kind === 'ink' ? a.pts : shapePoints(this.cfg.shape, ...a.a, ...a.b);
      if (pts.length >= 4) drawStroke(c, this.stroke(pts));
    }
    c.restore();
    const line = this.look.tone === 'dark' ? '#D9C08C' : '#7A6331'; c.strokeStyle = line; c.lineWidth = 1.5 / k; c.setLineDash([6 / k, 5 / k]);
    if (a?.kind === 'lasso') { c.beginPath(); a.poly.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke(); }
    const box = this.selected.size && selectionBox(this.sheet, this.selected);
    if (box) {
      c.save();
      if (a?.kind === 'move') c.translate(a.dx, a.dy); else if (a?.kind === 'scale') { c.translate(box.x, box.y); c.scale(a.k, a.k); c.translate(-box.x, -box.y); }
      if (drag) { for (const s of inkOrder(this.sheet.strokes)) if (this.selected.has(s.id)) drawStroke(c, s); for (const t of this.sheet.texts) if (this.selected.has(t.id)) drawText(c, t); }
      const m = 8 / k; c.beginPath(); c.roundRect(box.x - m, box.y - m, box.w + 2 * m, box.h + 2 * m, 8 / k); c.stroke();
      c.setLineDash([]); c.beginPath(); c.arc(box.x + box.w + m, box.y + box.h + m, 7 / k, 0, 7); c.fillStyle = line; c.fill(); c.restore();
    }
    if (this.hover && (this.cfg.mode === 'eraser' || a?.kind === 'erase')) { c.setLineDash([]); c.beginPath(); c.arc(...this.hover, this.cfg.reach / k, 0, 7); c.stroke(); }
  }
}
