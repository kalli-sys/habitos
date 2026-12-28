import { describe, expect, it } from 'vitest';
import { createStore, createVaultLink, emptyMemory, inRecord, mergeNote, newEntry, RECORD_END, recordNotes, sampleState, syncRecord, syncVault, type AppState, type Vault } from '../src';

const today = '2026-12-24';
let n = 0;
const uuid = () => `00000000-0000-4000-9000-${String(++n).padStart(12, '0')}`;
function setup(edit: (s: AppState) => AppState = (s) => s) {
  const kv = new Map<string, string>(), store = createStore({ get: (k) => kv.get(k) ?? null, set: (k, v) => void kv.set(k, v) }, { uuid, initial: () => edit(sampleState(today)) });
  const disk = new Map<string, string>(), mem = emptyMemory();
  const vault: Vault = { notes: async () => [...disk.keys()].map((path) => ({ path, at: 1 })), read: async (p) => disk.get(p)!, write: async (p, t) => { disk.set(p, t); return 1; }, files: async () => new Set(), audioExt: async () => 'm4a', put: async () => {}, take: async () => null };
  return { store, disk, mem, vault, kv, run: () => syncRecord(store.getState(), vault, mem, today) };
}

describe('registro en Obsidian', () => {
  it('escribe hábitos, metas, mapa, bienestar y un día por nota, y solo una vez', async () => {
    const t = setup(); expect(await t.run()).toBeGreaterThan(20); expect(await t.run()).toBe(0);
    for (const p of ['Resumen.md', 'Mapa de metas.md', 'Mapa de metas.canvas', 'Bienestar.md', 'Hábitos/Leer.md', 'Metas/Entrenar 200 días.md', `Días/2026/${today}.md`]) expect(t.disk.has(`Registro/${p}`), p).toBe(true);
    expect(t.disk.get(`Registro/Días/2026/${today}.md`)).toContain('[[Registro/Hábitos/Leer|Leer]]'); expect(t.disk.get('Registro/Resumen.md')).toContain('[[Registro/Hábitos/Leer\\|Leer]]');
    const h = t.store.getState().habits[0]!; t.store.addLog(h.id, today, 5); expect(await t.run()).toBeGreaterThan(0); expect(await t.run()).toBe(0);
  });
  it('conserva lo que la persona agrega y no toca una nota sin marca', async () => {
    const t = setup(), p = 'Registro/Hábitos/Leer.md', h = t.store.getState().habits[0]!; await t.run();
    t.disk.set(p, `${t.disk.get(p)!.replace('---\n', '---\nmia:\n  - uno\n')}\nMi comentario\n`); t.store.saveHabit({ ...h, name: 'Lectura' }); await t.run();
    expect(t.disk.get(p)).toContain('mia:\n  - uno'); expect(t.disk.get(p)).toContain(`${RECORD_END}\n\nMi comentario\n`); expect(t.disk.get(p)).toContain('# Lectura'); expect([...t.disk.keys()].some((k) => k.includes('Lectura'))).toBe(false);
    t.disk.set(p, 'Ahora es mía'); t.store.saveHabit({ ...h, name: 'Leer más' }); await t.run(); expect(t.disk.get(p)).toBe('Ahora es mía');
    const note = recordNotes(t.store.getState(), today)[0]!; expect(mergeNote(note, mergeNote(note)!)).toBe(mergeNote(note));
  });
  it('el lienzo respeta lo que se movió o agregó en Obsidian', async () => {
    const t = setup(), p = 'Registro/Mapa de metas.canvas', root = t.store.getState().map[0]!; await t.run();
    const c = JSON.parse(t.disk.get(p)!); expect(c.nodes).toHaveLength(t.store.getState().map.length); expect(c.edges).toHaveLength(c.nodes.length - 1);
    c.nodes[0].x = 999; c.nodes.push({ id: 'mio', type: 'text', x: 0, y: 0, width: 1, height: 1, text: 'hola' }); t.disk.set(p, JSON.stringify(c));
    t.store.saveNode({ ...root, label: 'Otro enfoque' }); await t.run(); const d = JSON.parse(t.disk.get(p)!);
    expect(d.nodes.find((x: { id: string }) => x.id === c.nodes[0].id).x).toBe(999); expect(d.nodes.some((x: { id: string }) => x.id === 'mio')).toBe(true); expect(t.disk.get(p)).toContain('Otro enfoque');
  });
  it('lo privado no sale y el registro no entra al diario', async () => {
    const book = uuid(), t = setup((s) => ({ ...s, notebooks: [{ id: book, name: 'Secreto', icon: '🔒', hidden: true, updatedAt: '' }], entries: [...s.entries, newEntry(uuid(), today, { title: 'Carta secreta', notebook: book })] }));
    await syncVault(t.store, t.vault, t.mem, uuid); await t.run(); expect([...t.disk].some(([k, v]) => /secret/i.test(k + v))).toBe(false);
    expect(t.disk.get(`Registro/Días/2026/${today}.md`)).toBeDefined(); const before = t.store.getState().entries.length;
    expect((await syncVault(t.store, t.vault, t.mem, uuid)).got).toBe(0); expect((await syncVault(t.store, t.vault, emptyMemory(), uuid)).got).toBe(0); expect(t.store.getState().entries).toHaveLength(before);
    expect([...t.disk.keys()].filter(inRecord).length).toBeGreaterThan(10);
  });
  it('texto con símbolos no rompe tablas ni enlaces', () => {
    const s = sampleState(today), odd = 'Leer | [x] "a": #1', notes = recordNotes({ ...s, habits: s.habits.map((h, i) => (i ? h : { ...h, name: odd })) }, today);
    const row = notes.find((x) => x.key === 'home')!.body.split('\n').find((l) => l.includes('Leer'))!; expect(row.replace(/\\\|/g, '').split('|')).toHaveLength(6);
  });
  it('se puede apagar, y se recuerda', async () => {
    const t = setup(), io = { get: (k: string) => t.kv.get(k) ?? null, set: (k: string, v: string) => void t.kv.set(k, v) }, l = createVaultLink(t.store, io, uuid);
    await l.connect(t.vault, 'Notas', true); expect([...t.disk.keys()].some(inRecord)).toBe(true); expect(l.status.error).toBeUndefined();
    await l.setRecord(false); t.disk.clear(); t.store.addLog(t.store.getState().habits[0]!.id, today, 5); await l.run(); expect([...t.disk.keys()].some(inRecord)).toBe(false);
    expect(createVaultLink(t.store, io, uuid).status.record).toBe(false); l.disconnect();
  });
});
