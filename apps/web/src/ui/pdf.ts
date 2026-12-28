/** PDF sencillo con una imagen JPEG por página, con la forma de su hoja. */
export async function pdfOf(pages: HTMLCanvasElement[]): Promise<Blob> {
  const parts: BlobPart[] = [], at: number[] = [], text = new TextEncoder(); let size = 0;
  const push = (x: string | Uint8Array<ArrayBuffer>) => { const b = typeof x === 'string' ? text.encode(x) : x; parts.push(b); size += b.length; };
  const obj = (n: number, body: () => void) => { at[n] = size; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  const id = (i: number) => 3 + i * 3;
  push('%PDF-1.4\n');
  obj(1, () => push('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2, () => push(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${id(i)} 0 R`).join(' ')}]>>`));
  for (const [i, c] of pages.entries()) {
    const W = c.width > c.height ? 842 : 595, H = Math.round((W * c.height) / c.width);
    const jpg = new Uint8Array(await (await fetchBlob(c)).arrayBuffer()), draw = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
    obj(id(i), () => push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${id(i) + 1} 0 R>>>>/Contents ${id(i) + 2} 0 R>>`));
    obj(id(i) + 1, () => { push(`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); push(jpg); push('\nendstream'); });
    obj(id(i) + 2, () => push(`<</Length ${draw.length}>>\nstream\n${draw}\nendstream`));
  }
  const xref = size, n = 3 + pages.length * 3;
  push(`xref\n0 ${n}\n0000000000 65535 f \n${Array.from({ length: n - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
const fetchBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('No se pudo crear la imagen'))), 'image/jpeg', 0.92));
