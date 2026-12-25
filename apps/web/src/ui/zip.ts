/** Archivos ZIP sencillos: sin comprimir al crear; al leer admite también los comprimidos de siempre. */
const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const LIMIT = 200_000_000;

export function zip(files: Map<string, Uint8Array<ArrayBuffer>>): Blob {
  const parts: BlobPart[] = [], index: BlobPart[] = [], t = new Date(), time = (t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1), date = ((t.getFullYear() - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate(); let at = 0, size = 0;
  for (const [path, data] of files) {
    const name = new TextEncoder().encode(path), sum = crc(data), common = (v: DataView, o: number) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, date, true); v.setUint32(o + 10, sum, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, name.length, true); };
    const a = new DataView(new ArrayBuffer(30)); a.setUint32(0, 0x04034b50, true); common(a, 4);
    const b = new DataView(new ArrayBuffer(46)); b.setUint32(0, 0x02014b50, true); b.setUint16(4, 20, true); common(b, 6); b.setUint32(42, at, true);
    parts.push(a.buffer, name, data); index.push(b.buffer, name); at += 30 + name.length + data.length; size += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.size, true); end.setUint16(10, files.size, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...index, end.buffer], { type: 'application/zip' });
}
export async function unzip(b: Blob): Promise<Map<string, Blob>> {
  const u = new Uint8Array(await b.arrayBuffer()), v = new DataView(u.buffer), out = new Map<string, Blob>(), bad = () => new Error('Ese archivo ZIP no se pudo abrir.');
  let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw bad();
  let o = v.getUint32(e + 16, true), total = 0;
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    if (o + 46 > u.length || v.getUint32(o, true) !== 0x02014b50) throw bad();
    const how = v.getUint16(o + 10, true), size = v.getUint32(o + 20, true), full = v.getUint32(o + 24, true), n = v.getUint16(o + 28, true), at = v.getUint32(o + 42, true), path = new TextDecoder().decode(u.subarray(o + 46, o + 46 + n));
    o += 46 + n + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
    if (path.endsWith('/') || (how !== 0 && how !== 8)) continue;
    if (at + 30 > u.length) throw bad(); if ((total += full) > LIMIT) throw new Error('El ZIP es demasiado grande. Prueba con menos notas.');
    const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = new Blob([u.subarray(from, from + size)]);
    out.set(path, how ? await inflate(raw, full) : raw);
  }
  return out;
}
/** Se detiene si salen más datos de los que el ZIP declaró. */
async function inflate(b: Blob, full: number): Promise<Blob> {
  const r = b.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts: Uint8Array<ArrayBuffer>[] = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) return new Blob(parts); if ((n += value.length) > full) { void r.cancel(); throw new Error('Ese archivo ZIP no se pudo abrir.'); } parts.push(value as Uint8Array<ArrayBuffer>); }
}
