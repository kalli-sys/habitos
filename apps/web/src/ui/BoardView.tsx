'use client';
import { background, BOARD, goalProgress, inkPath, inkWidth, NOTE, type Board, type BoardItem } from '@habitos/core';
import { ImageOff } from 'lucide-react';
import { useUi } from './context';
import { getPhoto, loadImage, usePhoto } from './photos';

const u = (n: number) => `calc(${n} * .1cqw)`;

function Photo({ id, className }: { id?: string; className?: string }) {
  const url = usePhoto(id);
  // eslint-disable-next-line @next/next/no-img-element -- son datos locales, no archivos del servidor
  return url ? <img src={url} alt="" draggable={false} className={className} /> : <span className={`lost ${className ?? ''}`}>{url === '' && <ImageOff aria-hidden />}</span>;
}

export const itemName = (i: BoardItem, goal?: string) => i.text?.trim() || (goal ? `Foto de ${goal}` : 'Foto');

/** Dibujo del tablero. Las medidas usan unidades del contenedor, así que sirve igual de portada que de editor. */
export function BoardView({ board, live, selected, children, ...rest }: { board: Board; live?: BoardItem | null; selected?: string | null; children?: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  const { state, idx, today } = useUi();
  const bg = background(board.background);
  return (
    <div {...rest} className={`vision ${rest.className ?? ''}`} style={{ aspectRatio: `${BOARD.w} / ${BOARD.h}`, background: `linear-gradient(160deg,${bg.from},${bg.to})` }}>
      {board.items.map((saved) => {
        const i = live?.id === saved.id ? live : saved, g = state.goals.find((x) => x.id === i.goalId), pct = g && goalProgress(g, state.habits, idx, today).pct;
        return (
          <div key={i.id} data-item={i.id} data-kind={i.kind} data-on={selected === i.id} className="piece" {...(rest.onPointerDown ? { tabIndex: 0, role: 'button', 'aria-pressed': selected === i.id, 'aria-label': `${itemName(i, g?.name)}. Seleccionar` } : {})}
            style={{ left: u(i.x), top: u(i.y), width: u(i.w), height: i.kind === 'photo' ? u(i.h) : undefined, transform: `translate(-50%,-50%) rotate(${i.r}deg)`, ...(i.kind !== 'photo' && { fontSize: u(i.size ?? 80), color: i.kind === 'note' ? NOTE.ink : i.color }) }}>
            {i.kind === 'photo' ? <><Photo id={i.real ?? i.photo} />{i.real && <Photo id={i.photo} className="before" />}</> : i.text}
            {(pct !== undefined || i.doneOn) && <span className="tag">{i.doneOn ? 'Cumplida' : `${pct}%`}</span>}
          </div>
        );
      })}
      <svg className="ink" viewBox={`0 0 ${BOARD.w} ${BOARD.h}`} aria-hidden>{board.strokes.map((s) => <path key={s.id} d={inkPath(s)} stroke={s.color} strokeWidth={inkWidth(s)} />)}</svg>
      {children}
    </div>
  );
}

function wrap(c: CanvasRenderingContext2D, text: string, width: number): string[] {
  return text.split('\n').flatMap((p) => {
    const out: string[] = []; let line = '';
    for (const word of p.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && c.measureText(next).width > width) { out.push(line); line = word; } else line = next; }
    return [...out, line];
  });
}
/** Redibuja el tablero en un lienzo para guardarlo como imagen. El original sigue editable. */
export async function boardImage(b: Board): Promise<string> {
  const k = 1.6, cv = document.createElement('canvas'); cv.width = BOARD.w * k; cv.height = BOARD.h * k;
  const c = cv.getContext('2d')!; c.scale(k, k);
  const bg = background(b.background), g = c.createLinearGradient(200, 0, 800, BOARD.h); g.addColorStop(0, bg.from); g.addColorStop(1, bg.to); c.fillStyle = g; c.fillRect(0, 0, BOARD.w, BOARD.h);
  const pic = async (id: string | undefined, x: number, y: number, w: number, h: number, radius: number) => {
    const url = id && await getPhoto(id); if (!url) return;
    const img = await loadImage(url), z = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / z, sh = h / z;
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, radius); c.clip(); c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h); c.restore();
  };
  for (const i of b.items) {
    c.save(); c.translate(i.x, i.y); c.rotate((i.r * Math.PI) / 180);
    if (i.kind === 'photo') { await pic(i.real ?? i.photo, -i.w / 2, -i.h / 2, i.w, i.h, 18); if (i.real) { const x = -i.w / 2 + i.w * 0.05, y = i.h / 2 - i.h * 0.33, w = i.w * 0.28, h = i.h * 0.28; c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x - 5, y - 5, w + 10, h + 10, 14); c.fill(); await pic(i.photo, x, y, w, h, 10); } }
    else {
      const note = i.kind === 'note', size = i.size ?? 80, pad = note ? size * NOTE.pad : 0, lh = size * (note ? 1.35 : 1), font = note ? `500 ${size}px "Hanken Grotesk Variable", "Hanken Grotesk", sans-serif` : `800 ${size}px "Big Shoulders", "Big Shoulders Variable", Impact, sans-serif`;
      c.font = font;
      const lines = wrap(c, note ? i.text ?? '' : (i.text ?? '').toLocaleUpperCase('es'), i.w - pad * 2), h = lines.length * lh + pad * 2;
      if (note) { c.fillStyle = NOTE.paper; c.beginPath(); c.roundRect(-i.w / 2, -h / 2, i.w, h, 14); c.fill(); }
      c.fillStyle = note ? NOTE.ink : i.color ?? '#FBF7E8'; c.textBaseline = 'middle'; c.textAlign = note ? 'left' : 'center';
      lines.forEach((l, n) => c.fillText(l, note ? -i.w / 2 + pad : 0, -h / 2 + pad + (n + 0.5) * lh));
    }
    c.restore();
  }
  c.lineCap = c.lineJoin = 'round';
  for (const s of b.strokes) { c.strokeStyle = s.color; c.lineWidth = inkWidth(s); c.stroke(new Path2D(inkPath(s))); }
  return cv.toDataURL('image/jpeg', 0.92);
}
