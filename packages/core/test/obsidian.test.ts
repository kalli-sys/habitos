import { beforeEach, describe, expect, it } from 'vitest';
import { createStore, createVaultLink, emptyMemory, newEntry, notePath, openEntries, readNote, safeName, syncVault, toNote, type Entry, type Taken, type Vault } from '../src';

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
function setup() {
  const kv = new Map<string, string>(), store = createStore({ get: (k) => kv.get(k) ?? null, set: (k, v) => void kv.set(k, v) }, { uuid });
  const disk = new Map<string, { text: string; at: number }>(), files = new Map<string, string>(), mem = emptyMemory(); let clock = Date.now() - 1e6;
  const vault: Vault = {
    notes: async () => [...disk].map(([path, f]) => ({ path, at: f.at })), read: async (p) => disk.get(p)!.text,
    write: async (p, text) => { disk.set(p, { text, at: ++clock }); return clock; }, files: async () => new Set(files.keys()), audioExt: async () => 'm4a',
    put: async (f) => void files.set(f.name, f.id), take: async (name, id): Promise<Taken | null> => (files.has(name) ? { id: id ?? uuid(), kind: /jpg|png/.test(name) ? 'photo' : 'file', name, type: '', size: 3 } : null),
  };
  const edit = (p: string, f: (t: string) => string, at = ++clock) => disk.set(p, { text: f(disk.get(p)?.text ?? ''), at });
  return { kv, store, disk, files, mem, vault, edit, run: () => syncVault(store, vault, mem, uuid), all: () => store.getState().entries, only: () => [...disk.values()].map((f) => f.text)[0]! };
}
const text = 'Llegamos\n---\n# Uno\n## Dos\n- mar\n- sol\nfin\n1. a\n2. b\n> frase\n> otra\n! ojo\n! más\n> cita\ncon **negrita** y _cursiva_\n\n---\n- x\n\n\ny\n';
const rich = (): Entry => newEntry(uuid(), '2026-12-20', { title: 'Viaje: "mar" / sol?', text, icon: '🌊', mood: 4, place: 'Mérida', song: { title: 'Sobremesa', artist: 'X' }, tags: ['Mar', 'Costa Rica'], favorite: true });
beforeEach(() => openEntries.clear());

describe('nota de Obsidian', () => {
  it('ida y vuelta sin cambiar nada', () => {
    const e = rich(), p = readNote(toNote(e), 'x.md');
    expect(p.lines.join('\n')).toBe(text);
    expect(p).toMatchObject({ id: e.id, title: e.title, day: e.day, icon: '🌊', mood: 4, place: 'Mérida', song: e.song, favorite: true, tags: ['Mar', 'Costa-Rica'], rest: '' });
    for (const t of ['', '\n', 'a', '- a\n\nb', '> a\n\n! b', 'a\n\n\n---\n---\nb', '! a\nb\n', '> [!tip] a\n> b']) expect(readNote(toNote({ ...e, text: t }), 'x.md').lines.join('\n')).toBe(t);
  });
  it('separa lo que Markdown uniría', () => { const s = toNote(rich()); expect(s).toContain('Llegamos\n\n---'); expect(s).toContain('- sol\n\nfin'); expect(s).toContain('> otra\n\n> [!note] ojo\n\n> [!note] más\n\n> cita\n\ncon'); });
  it('nombres válidos', () => { expect(notePath(rich())).toBe('2026-12-20 Viaje mar sol.md'); expect(safeName('..a/b#c. ')).toBe('a b c'); });
  it('lee notas hechas a mano', () => {
    const p = readNote('---\r\ndate: 2026-03-04\r\ntags: [uno, "dos tres"]\r\nalias:\r\n  - z\r\n---\r\n* a\r\n> [!note]\r\n> b\r\n![[Pasted image.png|300]]\r\n[[Otra nota]]\r\n', 'Mi idea.md');
    expect(p).toMatchObject({ title: 'Mi idea', day: '2026-03-04', tags: ['uno', 'dos tres'], rest: 'date: 2026-03-04\nalias:\n  - z' });
    expect(p.lines).toEqual(['- a', '! b', { name: 'Pasted image.png', embed: true }, '[[Otra nota]]']);
    expect(readNote('---\nsin cierre', '2026-01-02 - Hola.md')).toMatchObject({ title: 'Hola', day: '2026-01-02', lines: ['---', 'sin cierre'] });
    expect(readNote('x', '2026-02-31.md').day).toBeUndefined();
  });
});

describe('sincronizar con Obsidian', () => {
  it('lleva entradas y trae cambios, con versión y propiedades ajenas intactas', async () => {
    const t = setup(); t.store.saveEntry(rich()); expect(await t.run()).toEqual({ sent: 1, got: 0, failed: [] }); expect((await t.run()).sent).toBe(0);
    const path = [...t.disk.keys()][0]!; t.edit(path, (s) => s.replace('Llegamos', 'Salimos').replace('---\nhabitos', '---\nmia: 1\nhabitos'));
    expect((await t.run()).got).toBe(1); expect(t.all()[0]!.text).toBe(text.replace('Llegamos', 'Salimos')); expect(t.all()[0]!.versions[0]!.text).toBe(text); expect(t.all()[0]!.tags).toEqual(['Mar', 'Costa Rica']);
    expect(await t.run()).toEqual({ sent: 0, got: 0, failed: [] });
    t.store.saveEntry({ ...t.all()[0]!, title: 'Nuevo' }); expect((await t.run()).sent).toBe(1); expect(t.only()).toContain('mia: 1'); expect(t.disk.size).toBe(1); expect(t.only()).toContain('Salimos');
  });
  it('notas nuevas entran una sola vez y sin tocarlas', async () => {
    const t = setup(); t.edit('2026-01-05 Idea.md', () => 'hola'); await t.run(); await t.run();
    expect(t.all()).toHaveLength(1); expect(t.all()[0]).toMatchObject({ day: '2026-01-05', title: 'Idea', text: 'hola' }); expect(t.only()).toBe('hola');
    t.edit('vacia.md', () => ''); await t.run(); expect(t.all()).toHaveLength(1);
  });
  it('eliminar en un lado no borra en el otro', async () => {
    const t = setup(); t.store.saveEntry(newEntry(uuid(), '2026-01-01', { text: 'a' })); t.store.saveEntry(newEntry(uuid(), '2026-01-02', { text: 'b' })); await t.run();
    const [a, b] = t.all(); t.store.removeEntry(a!.id); await t.run(); await t.run(); expect(t.all()).toHaveLength(1); expect(t.disk.size).toBe(2);
    t.store.saveEntry(a!); await t.run(); await t.run(); expect(t.all()).toHaveLength(2); expect(t.disk.size).toBe(2);
    t.disk.delete('2026-01-02 b.md'); await t.run(); await t.run(); expect(t.all()).toHaveLength(2); expect(t.disk.size).toBe(1);
    t.store.saveEntry({ ...b!, text: 'b2' }); await t.run(); expect(t.disk.size).toBe(2);
  });
  it('una nota vaciada no borra la entrada', async () => { const t = setup(); t.store.saveEntry(newEntry(uuid(), '2026-01-01', { text: 'a' })); await t.run(); t.edit([...t.disk.keys()][0]!, () => ''); await t.run(); expect(t.all()[0]!.text).toBe('a'); });
  it('renombrar o copiar una nota', async () => {
    const t = setup(); t.store.saveEntry(newEntry(uuid(), '2026-01-01', { text: 'a' })); await t.run(); const [p, f] = [...t.disk][0]!;
    t.disk.delete(p); t.disk.set('Sub/otro.md', f); await t.run(); expect(t.all()).toHaveLength(1); expect(t.disk.size).toBe(1);
    t.disk.set('copia.md', { ...f }); await t.run(); await t.run(); expect(t.all()).toHaveLength(2); expect(t.disk.size).toBe(2);
  });
  it('si ambos cambian gana el más reciente y el otro queda como versión', async () => {
    const t = setup(); t.store.saveEntry(newEntry(uuid(), '2026-01-01', { text: 'a' })); await t.run(); const p = [...t.disk.keys()][0]!;
    t.edit(p, (s) => s.replace(/a\n$/, 'allá\n')); t.store.saveEntry({ ...t.all()[0]!, text: 'aquí' }); await t.run();
    expect(t.all()[0]!.text).toBe('aquí'); expect(t.all()[0]!.versions[0]!.text).toBe('allá'); expect(t.only()).toContain('aquí');
    t.store.saveEntry({ ...t.all()[0]!, text: 'aquí 2' }); t.edit(p, (s) => s.replace('aquí', 'allá 2'), Date.now() + 5000); await t.run();
    expect(t.all()[0]!.text).toBe('allá 2'); expect(t.all()[0]!.versions[0]!.text).toBe('aquí 2'); expect((await t.run())).toEqual({ sent: 0, got: 0, failed: [] });
  });
  it('no cambia una entrada abierta', async () => {
    const t = setup(); t.store.saveEntry(newEntry(uuid(), '2026-01-01', { text: 'a' })); await t.run(); openEntries.add(t.all()[0]!.id);
    t.edit([...t.disk.keys()][0]!, (s) => s.replace(/a\n$/, 'b\n')); await t.run(); expect(t.all()[0]!.text).toBe('a'); openEntries.clear(); await t.run(); expect(t.all()[0]!.text).toBe('b');
  });
  it('fotos y archivos en su lugar, también los agregados en Obsidian', async () => {
    const t = setup(), [a, b, d] = [uuid(), uuid(), uuid()]; t.store.saveEntry(newEntry(uuid(), '2026-01-01', { text: `uno\n![](${b})\n[](${d})`, photos: [a, b], files: [{ id: d, name: 'Boleto.pdf', type: 'application/pdf', size: 9 }] })); await t.run();
    expect(t.files.size).toBe(3); expect(t.only()).toContain(`![[foto-${b}.jpg]]`); expect(t.only()).toContain('[[Boleto (00000000).pdf]]'); expect(t.only()).toContain(`portada:\n  - "[[foto-${a}.jpg]]"`);
    t.files.set('Nueva.png', 'x'); t.edit([...t.disk.keys()][0]!, (s) => `${s}![[Nueva.png]]\n![[Perdida.png]]\n`); await t.run(); const e = t.all()[0]!;
    expect(e.photos).toHaveLength(3); expect(e.photos.slice(0, 2)).toEqual([a, b]); expect(e.files[0]).toMatchObject({ id: d, name: 'Boleto.pdf' }); expect(e.text.endsWith('![[Perdida.png]]')).toBe(true);
  });
  it('otro dispositivo con la misma carpeta recibe las mismas entradas', async () => {
    const t = setup(), u = setup(); t.store.saveEntry(rich()); await t.run(); await syncVault(u.store, t.vault, u.mem, uuid); await syncVault(u.store, t.vault, u.mem, uuid);
    expect(u.all()).toHaveLength(1); expect(u.all()[0]).toMatchObject({ id: t.all()[0]!.id, text, title: t.all()[0]!.title }); expect(t.disk.size).toBe(1);
  });
  it('una nota demasiado larga se avisa y no detiene lo demás', async () => { const t = setup(); t.edit('larga.md', () => 'x'.repeat(60_000)); t.edit('ok.md', () => 'y'); const r = await t.run(); expect(r.failed).toEqual(['larga.md']); expect(r.got).toBe(1); expect((await t.run()).failed).toEqual(['larga.md']); });
  it('la conexión recuerda lo sincronizado', async () => {
    const t = setup(); t.store.saveEntry(newEntry(uuid(), '2026-01-01', { text: 'a' })); const io = { get: (k: string) => t.kv.get(k) ?? null, set: (k: string, v: string) => void t.kv.set(k, v) };
    const l = createVaultLink(t.store, io, uuid); await l.connect(t.vault, 'Notas', true); expect(l.status).toMatchObject({ on: true, sent: 1, busy: false, paused: false }); expect(l.pathOf(t.all()[0]!.id)).toBe('Habitos/2026-01-01 a.md');
    const m = createVaultLink(t.store, io, uuid); expect(m.status).toMatchObject({ on: true, paused: true, name: 'Notas' }); await m.connect(t.vault, 'Notas', false); expect(m.status.sent).toBe(0); m.disconnect(); expect(createVaultLink(t.store, io, uuid).status.on).toBe(false);
  });
});
