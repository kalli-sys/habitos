import { blocksOf, textOf, type BlockType, type Span, type TextBlock } from '@habitos/core';

export interface Active { type: BlockType; bold: boolean; italic: boolean; empty: boolean }
interface Events {
  change: (text: string) => void;
  /** Lo que se busca después de «/», con el lugar donde va el menú. */
  slash: (s: { q: string; at: DOMRect } | null) => void;
  active: (a: Active | null) => void;
  /** Se tocó una foto, un archivo o el asa de un bloque. */
  open: (id: string) => void;
  menu: (at: DOMRect) => void;
  plus: (at: DOMRect) => void;
  /** Verdadero si el menú abierto usó la tecla. */
  key: (e: KeyboardEvent) => boolean;
  files: (f: File[]) => void;
  /** Llena una foto o un archivo. */
  media: (el: HTMLElement, b: TextBlock) => void;
}
type El = HTMLElement;
interface Spot { i: number; at: number }
const solid = (e: Element | null | undefined) => Boolean(e && /^(rule|photo|file)$/.test((e as El).dataset.t ?? ''));
const shortcuts: Record<string, BlockType> = { '#': 'title', '##': 'sub', '-': 'item', '*': 'item', '1.': 'num', '>': 'quote', '!': 'note' };

/**
 * Editor de bloques. Todo vive en una sola superficie editable: así funcionan la selección de varios bloques,
 * el corrector y el dictado del sistema. No usa HTML ajeno: lo pegado entra siempre como texto.
 */
export class BlockEditor {
  private last = ''; private off = new AbortController(); private spot: Spot | null = null;
  private past: { text: string; spot: Spot | null }[] = []; private next: { text: string; spot: Spot | null }[] = []; private typed = 0;
  private grip = document.createElement('div'); private over: El | null = null; private current: El | null = null;

  constructor(private root: El, private wrap: El, text: string, private on: Events) {
    const o = { signal: this.off.signal };
    this.fill(text);
    root.addEventListener('input', this.input, o); root.addEventListener('beforeinput', this.before, o); root.addEventListener('keydown', this.keydown, o);
    root.addEventListener('paste', this.paste, o); root.addEventListener('click', this.click, o);
    root.addEventListener('copy', this.copy, o); root.addEventListener('cut', (e) => { this.copy(e); document.execCommand('delete'); }, o);
    root.addEventListener('drop', (e) => e.preventDefault(), o); root.addEventListener('dragstart', (e) => e.preventDefault(), o);
    document.addEventListener('selectionchange', this.select, o);
    this.gutter(o);
  }
  destroy() { this.off.abort(); this.grip.remove(); }
  get value() { return this.last; }

  // Contenido ------------------------------------------------------------------
  private fill(text: string) { this.last = text; this.root.replaceChildren(...blocksOf(text).map((b) => this.make(b))); this.tidy(); }
  set(text: string) { if (text !== this.last) { this.remember(true); this.fill(text); this.on.change(text); } }
  private make(b: TextBlock): El {
    const d = document.createElement('div'); d.dataset.t = b.type;
    if (b.type === 'rule') { d.contentEditable = 'false'; d.append(document.createElement('hr')); return d; }
    if (b.id) { d.contentEditable = 'false'; d.dataset.id = b.id; this.on.media(d, b); return d; }
    for (const s of b.spans) { let n: Node = document.createTextNode(s.text); if (s.italic) { const i = document.createElement('i'); i.append(n); n = i; } if (s.bold) { const g = document.createElement('b'); g.append(n); n = g; } d.append(n); }
    if (!d.textContent) d.replaceChildren(document.createElement('br'));
    return d;
  }
  private read(): TextBlock[] {
    return [...this.root.children].map((c) => {
      const e = c as El, type = (e.dataset.t ?? 'text') as BlockType;
      if (solid(e)) return { type, spans: [], ...(e.dataset.id && { id: e.dataset.id }) };
      const spans: Span[] = [];
      const walk = (n: Node, bold: boolean, italic: boolean) => {
        if (n.nodeType === 3) { const text = n.textContent!.replace(/\u00a0/g, ' ').replace(/[\n\u200b]/g, ''), p = spans[spans.length - 1]; if (!text) return; if (p && Boolean(p.bold) === bold && Boolean(p.italic) === italic) p.text += text; else spans.push({ text, ...(bold && { bold }), ...(italic && { italic }) }); return; }
        const t = (n as El).tagName; n.childNodes.forEach((k) => walk(k, bold || t === 'B' || t === 'STRONG', italic || t === 'I' || t === 'EM'));
      };
      walk(e, false, false); return { type, spans };
    });
  }
  /** Cada hijo directo debe ser un bloque; el navegador a veces deja texto suelto, estilos o bloques dentro de otros. */
  private tidy() {
    const s = getSelection(), node = s?.anchorNode, at = s?.anchorOffset ?? 0; let moved = false;
    for (const n of [...this.root.childNodes]) {
      if (n.nodeType !== 1 || !/^(DIV|P)$/.test((n as El).tagName)) { if (n.nodeType === 3 && !n.textContent) { n.remove(); continue; } const d = document.createElement('div'); d.dataset.t = 'text'; n.replaceWith(d); if ((n as El).tagName !== 'BR') d.append(n); else d.append(document.createElement('br')); moved = true; continue; }
      const e = n as El; e.dataset.t ??= 'text'; if (solid(e)) continue;
      for (const k of [...e.querySelectorAll('div,p')]) { const d = document.createElement('div'); d.dataset.t = (k as El).dataset.t ?? 'text'; d.append(...k.childNodes); k.remove(); e.after(d); moved = true; }
      for (const k of [...e.querySelectorAll('span,font,a')]) { k.replaceWith(...k.childNodes); moved = true; }
      for (const k of e.querySelectorAll('[style]')) k.removeAttribute('style');
      if (!e.textContent && !e.querySelector('br')) e.append(document.createElement('br'));
    }
    if (!this.root.lastElementChild || solid(this.root.lastElementChild)) this.root.append(this.make({ type: 'text', spans: [] }));
    if (moved && node?.isConnected && this.root.contains(node) && node !== this.root) s!.collapse(node, Math.min(at, node.nodeType === 3 ? node.textContent!.length : node.childNodes.length));
    this.root.dataset.blank = String(this.root.children.length === 1 && !this.root.textContent && (this.root.firstElementChild as El).dataset.t === 'text');
  }
  private changed(big = false) {
    this.tidy(); const blocks = this.read();
    // El renglón vacío que se agrega después de una foto no forma parte del texto.
    while (blocks.length > 1 && blocks.at(-1)!.type === 'text' && !blocks.at(-1)!.spans.length && blocks.at(-2)!.id) blocks.pop();
    const text = textOf(blocks); if (text === this.last) return;
    this.remember(big); this.last = text; this.spot = this.place(); this.on.change(text); this.select();
  }

  // Deshacer -------------------------------------------------------------------
  private remember(big: boolean) {
    const t = Date.now(); if (big || t - this.typed > 700 || !this.past.length) { this.past.push({ text: this.last, spot: this.spot }); if (this.past.length > 100) this.past.shift(); }
    this.typed = t; this.next = [];
  }
  travel(back: boolean) {
    const from = back ? this.past : this.next, to = back ? this.next : this.past, s = from.pop(); if (!s) return;
    to.push({ text: this.last, spot: this.place() }); this.fill(s.text); this.typed = 0; if (s.spot) this.put(s.spot); this.on.change(s.text);
  }

  // Cursor ---------------------------------------------------------------------
  private block(n?: Node | null): El | null { let x: Node | null | undefined = n ?? getSelection()?.anchorNode; if (!x || !this.root.contains(x) || x === this.root) return x === this.root ? (this.root.children[Math.min(getSelection()!.anchorOffset, this.root.children.length - 1)] as El) : null; while (x!.parentNode !== this.root) x = x!.parentNode; return x as El; }
  private place(): Spot | null { const b = this.block(), s = getSelection(); if (!b || !s) return null; const r = document.createRange(); r.selectNodeContents(b); if (b.contains(s.anchorNode)) r.setEnd(s.anchorNode!, s.anchorOffset); return { i: [...this.root.children].indexOf(b), at: r.toString().length }; }
  private put({ i, at }: Spot) {
    const b = this.root.children[Math.min(i, this.root.children.length - 1)] as El | undefined; if (!b) return; this.root.focus({ preventScroll: true });
    const w = document.createTreeWalker(b, 4); let n: Node | null, left = at;
    while ((n = w.nextNode())) { if (left <= n.textContent!.length) { getSelection()!.collapse(n, left); return; } left -= n.textContent!.length; }
    getSelection()!.collapse(b, 0);
  }
  focus(end = true) { const i = end ? this.root.children.length - 1 : 0; this.put({ i, at: end ? (this.root.children[i]?.textContent?.length ?? 0) : 0 }); }
  private select = () => {
    const b = this.block(), s = getSelection(); if (this.current !== b) { this.current?.classList.remove('here'); b?.classList.add('here'); if (b) this.current = b; }
    if (!b || !s) { if (document.activeElement !== this.root) this.on.active(null); return; }
    this.spot = this.place();
    this.on.active({ type: (b.dataset.t ?? 'text') as BlockType, bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), empty: !b.textContent });
  };

  // Teclado --------------------------------------------------------------------
  private before = (e: InputEvent) => {
    const t = e.inputType, b = this.block(), s = getSelection();
    if (t === 'historyUndo' || t === 'historyRedo') { e.preventDefault(); this.travel(t === 'historyUndo'); return; }
    if (t === 'formatUnderline' || t.startsWith('formatJustify') || t.startsWith('formatFont')) { e.preventDefault(); return; }
    if (!b || !s?.rangeCount) return;
    if (t === 'insertParagraph' || t === 'insertLineBreak') { e.preventDefault(); this.enter(); return; }
    if (t === 'deleteContentBackward' && s.isCollapsed && this.place()?.at === 0 && e.cancelable) {
      const prev = b.previousElementSibling as El | null;
      if (b.dataset.t !== 'text') { e.preventDefault(); this.turn('text'); }
      else if (prev && solid(prev)) { e.preventDefault(); if (!b.textContent && b.nextElementSibling) b.remove(); else prev.remove(); this.changed(true); }
      else if (prev) { e.preventDefault(); const at = prev.textContent!.length; if (!at) prev.replaceChildren(); if (b.textContent) prev.append(...b.childNodes); b.remove(); if (!prev.childNodes.length) prev.append(document.createElement('br')); this.put({ i: [...this.root.children].indexOf(prev), at }); this.changed(true); }
    }
  };
  private enter() {
    const s = getSelection()!; if (!s.isCollapsed) { document.execCommand('delete'); this.tidy(); }
    const b = this.block(); if (!b) return; const type = (b.dataset.t ?? 'text') as BlockType, at = this.place()!.at, size = b.textContent!.length;
    if (solid(b)) { const d = this.make({ type: 'text', spans: [] }); b.after(d); this.put({ i: [...this.root.children].indexOf(d), at: 0 }); this.changed(true); return; }
    if (!size && type !== 'text') { this.turn('text'); return; }
    if (!at && size) { b.before(this.make({ type: type === 'item' || type === 'num' ? type : 'text', spans: [] })); this.changed(true); return; }
    const r = document.createRange(); r.setStart(s.anchorNode!, s.anchorOffset); r.setEnd(b, b.childNodes.length);
    const d = document.createElement('div'); d.dataset.t = type === 'item' || type === 'num' ? type : 'text'; d.append(r.extractContents());
    for (const x of [b, d]) if (!x.textContent) x.replaceChildren(document.createElement('br'));
    b.after(d); this.put({ i: [...this.root.children].indexOf(d), at: 0 }); this.changed(true); d.scrollIntoView({ block: 'nearest' });
  }
  private keydown = (e: KeyboardEvent) => {
    if (this.on.key(e)) { e.preventDefault(); return; }
    const c = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (c && k === 'z') { e.preventDefault(); this.travel(!e.shiftKey); } else if (c && k === 'y') { e.preventDefault(); this.travel(false); }
    else if (k === 'tab') { e.preventDefault(); }
  };
  private input = (e: Event) => {
    const i = e as InputEvent; this.tidy(); const b = this.block();
    if (b && b.dataset.t === 'text' && !i.isComposing) {
      const t = b.textContent!.replace(/\u00a0/g, ' '), m = /^(\S{1,2}) /.exec(t), to = m && i.data === ' ' && this.place()!.at === m[0].length ? shortcuts[m[1]!] : undefined;
      if (to) { this.trim(b, m![0].length); b.dataset.t = to; this.put({ i: [...this.root.children].indexOf(b), at: 0 }); this.changed(true); return; }
      if (t === '---') { this.turn('rule'); return; }
    }
    this.changed(); this.look();
  };
  private look() {
    const b = this.block(), m = b && b.dataset.t === 'text' ? /^\/([\p{L} ]{0,20})$/u.exec(b.textContent!) : null;
    this.on.slash(m ? { q: m[1]!, at: b!.getBoundingClientRect() } : null);
  }
  private trim(b: El, n: number) { const w = document.createTreeWalker(b, 4); let x: Node | null; while (n > 0 && (x = w.nextNode())) { const k = Math.min(n, x.textContent!.length); x.textContent = x.textContent!.slice(k); n -= k; } if (!b.textContent) b.replaceChildren(document.createElement('br')); }
  private paste = (e: ClipboardEvent) => {
    e.preventDefault(); const files = [...(e.clipboardData?.files ?? [])], text = e.clipboardData?.getData('text/plain').replace(/\r/g, '') ?? '';
    if (files.length && !text) { this.on.files(files); return; }
    const lines = text.split('\n'); if (lines.length === 1) { document.execCommand('insertText', false, text); return; }
    // Las referencias a fotos o archivos de otra página no se pegan: apuntarían a algo que no está aquí.
    this.insert(blocksOf(lines.join('\n')).map((x) => (x.id ? { type: 'text', spans: [] } : x)));
  };
  private copy = (e: ClipboardEvent) => {
    const s = getSelection(); if (!s?.rangeCount || s.isCollapsed) return; e.preventDefault();
    const r = s.getRangeAt(0), picked = [...this.root.children].filter((x) => r.intersectsNode(x) && !solid(x));
    e.clipboardData!.setData('text/plain', picked.length < 2 ? s.toString() : picked.map((x) => { const q = document.createRange(); q.selectNodeContents(x); if (x.contains(r.startContainer)) q.setStart(r.startContainer, r.startOffset); if (x.contains(r.endContainer)) q.setEnd(r.endContainer, r.endOffset); return q.toString(); }).join('\n'));
  };
  private click = (e: MouseEvent) => {
    const b = this.block(e.target as Node); if (!b || !solid(b)) return;
    if ((e.target as El).closest('.block-dots')) { this.current = b; this.on.menu((e.target as El).getBoundingClientRect()); } else if (b.dataset.id) this.on.open(b.dataset.id);
  };

  // Acciones -------------------------------------------------------------------
  /** El bloque donde está el cursor, o el último si no hay cursor. */
  private here(): El { const b = this.block() ?? this.current; return b?.isConnected ? b : (this.root.lastElementChild as El); }
  mark(f: 'bold' | 'italic') { this.root.focus({ preventScroll: true }); if (this.spot && !this.block()) this.put(this.spot); document.execCommand('styleWithCSS', false, 'false'); document.execCommand(f); this.changed(true); this.select(); }
  turn(type: BlockType) {
    const b = this.here(); if (/^\/[\p{L} ]*$/u.test(b.textContent!)) b.replaceChildren(document.createElement('br'));
    if (type === 'rule') { if (b.textContent && b.textContent !== '---') { this.insert([{ type: 'rule', spans: [] }]); return; } const r = this.make({ type, spans: [] }), d = this.make({ type: 'text', spans: [] }); b.replaceWith(r); r.after(d); this.put({ i: [...this.root.children].indexOf(d), at: 0 }); }
    else if (solid(b)) { const d = this.make({ type, spans: [] }); b.after(d); this.put({ i: [...this.root.children].indexOf(d), at: 0 }); }
    else { const at = this.place()?.at ?? b.textContent!.length; b.dataset.t = type; this.put({ i: [...this.root.children].indexOf(b), at }); }
    this.on.slash(null); this.changed(true); this.select();
  }
  /** Abre un renglón nuevo debajo, salvo que el actual ya esté vacío. */
  open() { const b = this.here(); if (!solid(b) && !b.textContent && b.dataset.t === 'text') { this.put({ i: [...this.root.children].indexOf(b), at: 0 }); return; } const d = this.make({ type: 'text', spans: [] }); b.after(d); this.put({ i: [...this.root.children].indexOf(d), at: 0 }); this.changed(true); }
  insert(blocks: TextBlock[]) {
    const b = this.here(), els = blocks.map((x) => this.make(x)); if (/^\/[\p{L} ]*$/u.test(b.textContent!)) b.replaceChildren(document.createElement('br'));
    if (!solid(b) && !b.textContent && b.dataset.t === 'text') b.replaceWith(...els); else b.after(...els);
    this.current = els.at(-1)!; this.on.slash(null); this.changed(true); const l = els.at(-1)!; if (document.activeElement === this.root) { const i = [...this.root.children].indexOf(l); this.put(solid(l) ? { i: i + 1, at: 0 } : { i, at: l.textContent!.length }); }
  }
  move(d: -1 | 1) { const b = this.here(), n = (d < 0 ? b.previousElementSibling : b.nextElementSibling) as El | null; if (!n) return; if (d < 0) n.before(b); else n.after(b); this.changed(true); b.scrollIntoView({ block: 'nearest' }); }
  twin() { const b = this.here(), d = b.cloneNode(true) as El; d.classList.remove('here'); b.after(d); this.current = d; this.changed(true); }
  remove() { const b = this.here(); b.remove(); this.current = null; this.changed(true); }
  type(): BlockType { return (this.here().dataset.t ?? 'text') as BlockType; }

  // Asa para la computadora ----------------------------------------------------
  private gutter(o: { signal: AbortSignal }) {
    if (!matchMedia('(hover: hover) and (min-width: 860px)').matches) return;
    const g = this.grip; g.className = 'block-grip'; g.contentEditable = 'false';
    const btn = (label: string, path: string) => { const x = document.createElement('button'); x.type = 'button'; x.tabIndex = -1; x.setAttribute('aria-label', label); x.title = label; x.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">${path}</svg>`; g.append(x); return x; };
    const plus = btn('Agregar un bloque', '<path d="M12 5v14M5 12h14"/>'), dots = btn('Mover o cambiar el bloque', '<path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01" stroke-width="2.6"/>'), line = document.createElement('i'); line.className = 'drop-line'; line.hidden = true;
    this.wrap.append(g, line); g.hidden = true;
    this.wrap.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons) return; const b = [...this.root.children].find((x) => { const r = x.getBoundingClientRect(); return e.clientY >= r.top - 3 && e.clientY <= r.bottom + 3; }) as El | undefined;
      if (!b) return; this.over = b; const r = b.getBoundingClientRect(), w = this.wrap.getBoundingClientRect(); g.hidden = false; g.style.top = `${r.top - w.top + (solid(b) ? 4 : (Math.min(r.height, parseFloat(getComputedStyle(b).lineHeight) + parseFloat(getComputedStyle(b).paddingTop)) - 26) / 2 + parseFloat(getComputedStyle(b).paddingTop) / 2)}px`;
    }, o);
    this.wrap.addEventListener('pointerleave', () => { g.hidden = true; }, o);
    plus.addEventListener('click', () => { const b = this.over; if (!b?.isConnected) return; this.put({ i: [...this.root.children].indexOf(b), at: b.textContent!.length }); this.current = b; this.open(); this.on.plus((this.block() ?? b).getBoundingClientRect()); }, o);
    dots.addEventListener('pointerdown', (e) => {
      const b = this.over; if (!b) return; e.preventDefault(); dots.setPointerCapture(e.pointerId); const y = e.clientY; let to: Element | null = null, moved = false;
      const go = (m: PointerEvent) => {
        if (!moved && Math.abs(m.clientY - y) < 5) return; moved = true; b.style.opacity = '.35';
        const kids = [...this.root.children], w = this.wrap.getBoundingClientRect(); to = kids.find((k) => { const r = k.getBoundingClientRect(); return m.clientY < r.top + r.height / 2; }) ?? null;
        line.hidden = false; line.style.top = `${(to ? to.getBoundingClientRect().top : kids.at(-1)!.getBoundingClientRect().bottom) - w.top - 1}px`;
      };
      const end = () => { dots.removeEventListener('pointermove', go); dots.removeEventListener('pointerup', end); dots.removeEventListener('pointercancel', end); b.style.opacity = ''; b.removeAttribute('style'); line.hidden = true; if (moved) { if (to !== b) { if (to) to.before(b); else this.root.append(b); this.changed(true); } } else { this.current = b; if (!solid(b)) this.put({ i: [...this.root.children].indexOf(b), at: b.textContent!.length }); this.on.menu(dots.getBoundingClientRect()); } };
      dots.addEventListener('pointermove', go); dots.addEventListener('pointerup', end); dots.addEventListener('pointercancel', end);
    }, o);
  }
}
