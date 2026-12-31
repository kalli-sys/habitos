import { dotsOf, fieldCols, formatNumber, type Slide } from '@habitos/core';
import { getPhoto, loadImage } from './photos';

const W = 1080, H = 1920, PAD = 96;
/** La tarjeta como imagen vertical, con los colores que la persona usa. */
export async function slideImage(s: Slide): Promise<Blob> {
  await document.fonts.ready;
  const css = getComputedStyle(document.documentElement), v = (n: string) => css.getPropertyValue(`--${n}`).trim(), cv = document.createElement('canvas'), c = cv.getContext('2d')!;
  cv.width = W; cv.height = H;
  const photo = s.photos?.length === 1, ink = photo ? '#FFFFFF' : v('ink'), ink2 = photo ? 'rgba(255,255,255,.82)' : v('ink2'), font = (size: number, weight = 400, mono = false) => { c.font = `${weight} ${size}px ${mono ? '"Geist Mono Variable","Geist Mono",monospace' : '"Outfit Variable","Outfit",sans-serif'}`; };
  const base = c.createLinearGradient(0, 0, 0, H); base.addColorStop(0, v('top')); base.addColorStop(0.6, v('card')); base.addColorStop(1, v('bg')); c.fillStyle = base; c.fillRect(0, 0, W, H);
  const pic = async (id: string, x: number, y: number, w: number, h: number, r = 0) => {
    const url = await getPhoto(id); if (!url) return;
    const img = await loadImage(url), z = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / z, sh = h / z;
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, r); c.clip(); c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h); c.restore();
  };
  const lines = (t: string, w: number, max: number) => {
    const out: string[] = []; let line = '';
    for (const word of t.split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (line && c.measureText(next).width > w) { out.push(line); line = word; } else line = next; }
    out.push(line); if (out.length > max) { out.length = max; out[max - 1] = `${out[max - 1]!.replace(/\s+\S*$/, '')}…`; }
    return out;
  };
  // Primero se mide todo, para apoyarlo abajo como en la pantalla.
  const parts: { h: number; draw: (y: number) => void }[] = [], inner = W - PAD * 2;
  const words = (t: string, size: number, weight: number, color: string, gap: number, max = 6, mono = false) => { font(size, weight, mono); const ls = lines(t, inner, max), lh = size * (size > 70 ? 1.08 : 1.35); parts.push({ h: ls.length * lh + gap, draw: (y) => { font(size, weight, mono); c.fillStyle = color; c.textBaseline = 'alphabetic'; ls.forEach((l, i) => c.fillText(l, PAD, y + size * 0.92 + i * lh)); } }); };
  words(s.over, 40, 400, ink2, 26, 2);
  if (s.value !== undefined) { const t = formatNumber(s.value); let size = 330; do { font(size, 200); size -= 10; } while (c.measureText(t).width > inner); const z = size; parts.push({ h: z * 0.9 + 18, draw: (y) => { font(z, 200); c.fillStyle = ink; c.fillText(t, PAD - z * 0.04, y + z * 0.8); } }); if (s.unit) words(s.unit, 56, 400, ink, 44, 2); }
  if (s.title) words(s.title, s.id === 'cover' && s.title.length < 6 ? 300 : 104, s.id === 'cover' ? 250 : 350, ink, 34, 5);
  if (s.text) words(s.text, 54, 350, ink, 34, 11);
  if (s.bars) { const { rows, cols } = dotsOf(s), step = inner / cols.length, d = Math.min(38, step * 0.72), h = rows * (d + 10); parts.push({ h: h + 100, draw: (y) => { cols.forEach((b, i) => { const x = PAD + step * (i + 0.5); for (let k = 0; k < rows; k++) { c.beginPath(); c.arc(x, y + h - d / 2 - k * (d + 10), k < b.on ? d / 2 : 3, 0, 7); c.fillStyle = k < b.on ? v('glow') : v('track'); c.fill(); } if (cols.length <= 12 || i % 7 === 0) { font(26, 400, true); c.textAlign = 'center'; c.fillStyle = ink2; c.fillText(b.label, x, y + h + 40); c.textAlign = 'left'; } }); } }); }
  for (const r of s.rows ?? []) parts.push({ h: r.share === undefined ? 92 : 126, draw: (y) => {
    font(34, 400, true); const w = r.value ? c.measureText(r.value).width : 0; c.fillStyle = ink2; c.textAlign = 'right'; if (r.value) c.fillText(r.value, W - PAD, y + 48); c.textAlign = 'left';
    font(44, 400); c.fillStyle = ink; c.fillText(lines(r.label, inner - w - 40, 1)[0]!, PAD, y + 48);
    if (r.share !== undefined) for (let x = 0; x < inner; x += 18) { c.fillStyle = x / inner < r.share ? v('glow') : v('track'); c.fillRect(PAD + x, y + 74, 10, 28); }
    else { c.fillStyle = v('line'); c.fillRect(PAD, y + 80, inner, 2); }
  } });
  if (s.note) words(s.note, 38, 400, ink2, 0, 3);
  const total = parts.reduce((a, p) => a + p.h, 0), room = 210; let y = H - room - total;
  if (photo) { await pic(s.photos![0]!, 0, 0, W, H); const g = c.createLinearGradient(0, H * 0.3, 0, H); g.addColorStop(0, 'rgba(6,9,8,0)'); g.addColorStop(0.62, 'rgba(6,9,8,.72)'); g.addColorStop(1, 'rgba(6,9,8,.92)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  else if (s.photos) { const w = inner, h = Math.min(1400, y - 190), n = s.photos.length, half = (h - 18) / 2; if (n === 2) { await pic(s.photos[0]!, PAD, 120, w, half, 40); await pic(s.photos[1]!, PAD, 138 + half, w, half, 40); } else { const q = (w - 18) / 2; await pic(s.photos[0]!, PAD, 120, n === 3 ? w : q, half, 40); if (n === 3) { await pic(s.photos[1]!, PAD, 138 + half, q, half, 40); await pic(s.photos[2]!, PAD + q + 18, 138 + half, q, half, 40); } else { await pic(s.photos[1]!, PAD + q + 18, 120, q, half, 40); await pic(s.photos[2]!, PAD, 138 + half, q, half, 40); await pic(s.photos[3]!, PAD + q + 18, 138 + half, q, half, 40); } } }
  else if (s.field) {
    const cols = fieldCols(s.field.length), rows = Math.ceil(s.field.length / cols), step = Math.min(inner / cols, (y - 200) / rows, 110), top = y - 60 - rows * step;
    s.field.forEach((on, i) => { c.beginPath(); c.arc(PAD + ((i % cols) + 0.4) * step, top + (Math.floor(i / cols) + 0.5) * step, step * (on ? 0.32 : 0.1), 0, 7); c.fillStyle = on ? v('glow') : v('ink3'); c.fill(); });
  } else if (!s.rows && !s.bars && !s.text) y = (H - total) / 2;
  for (const p of parts) { p.draw(y); y += p.h; }
  font(32, 500); c.fillStyle = ink2; c.fillText('Habitos', PAD, H - 90);
  return new Promise((ok, bad) => cv.toBlob((b) => (b ? ok(b) : bad(new Error('No se pudo crear la imagen.'))), 'image/png'));
}
