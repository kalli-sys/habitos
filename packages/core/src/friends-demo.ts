import { addDays, dayOf, diffDays } from './dates';
import { fixedId } from './cloud';
import type { AskResult, FriendApi, Shared } from './friends';

// Servidor de mentira para la vista previa y las pruebas de pantalla. No se incluye en la app: nadie recibe nada.
interface Person { id: string; code: string; name: string; state: 'friend' | 'sent' | 'asks'; mine: unknown; shares: Shared | null }
interface Note { id: string; with: string; name: string; mine: boolean; title: string; text: string; opens: string; sent: string; opened?: string }
interface Data { code: string; name: string; people: Person[]; notes: Note[] }
export function demoFriends(kv: { get(k: string): string | null; set(k: string, v: string): void }, key = 'habitos.ejemplo.amigos', now = () => new Date()): FriendApi {
  const fresh = (): Data => {
    const today = dayOf(now()), ago = (d: number) => new Date(now().getTime() - d * 86_400_000).toISOString(), sofia = fixedId('ejemplo/sofia'), mateo = fixedId('ejemplo/mateo');
    return { code: 'K7MP2QXR', name: '', people: [
      { id: sofia, code: 'SFA48RLN', name: 'Sofía (ejemplo)', state: 'friend', mine: null, shares: { day: today, summary: { pct: 76, streak: 12 }, sleep: 7.4, habits: [{ name: 'Leer', icon: 'book', pct: 80, streak: 9, unit: 'días', week: [1, 1, 0.5, 1, 1, 1, 0.6] }, { name: 'Meditar', icon: 'flower', pct: 64, streak: 3, unit: 'días', week: [0, 1, -1, 0, 1, 1, 1] }, { name: 'Nadar', icon: 'dumbbell', pct: 71, streak: 5, unit: 'semanas', week: [-1, 1, -1, 1, -1, 1, -1] }], goals: [{ name: 'Leer 24 libros', pct: 62 }] } },
      { id: mateo, code: 'MTE73VWK', name: 'Mateo (ejemplo)', state: 'asks', mine: null, shares: null }],
    notes: [{ id: fixedId('ejemplo/nota1'), with: sofia, name: 'Sofía (ejemplo)', mine: false, title: 'Para empezar el año', text: 'Hola:\n\nTe escribo para recordarte lo bien que te hizo salir a caminar este mes. Ojalá el próximo lo hagamos en persona.\n\nUn abrazo.', opens: ago(1), sent: ago(1) },
      { id: fixedId('ejemplo/nota2'), with: sofia, name: 'Sofía (ejemplo)', mine: false, title: 'Oculta', text: 'Feliz cumpleaños.', opens: new Date(now().getTime() + 45 * 86_400_000).toISOString(), sent: ago(3) }] };
  };
  const read = (): Data => { try { return (JSON.parse(kv.get(key) ?? 'null') as Data | null) ?? fresh(); } catch { return fresh(); } }, edit = <T,>(f: (d: Data) => T): T => { const d = read(), r = f(d); kv.set(key, JSON.stringify(d)); return r; };
  const ready = (n: Pick<Note, 'opens'>) => n.opens <= now().toISOString();
  return {
    join: async (name, renew) => edit((d) => { d.name = name.trim(); if (renew) d.code = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b & 31]).join(''); }),
    circle: async () => { const d = read(), today = dayOf(now()); return { me: { code: d.code, name: d.name }, friends: d.people.map((p) => ({ ...p, shares: p.state === 'friend' && p.shares ? { ...p.shares, day: diffDays(today, p.shares.day) > 1 ? addDays(today, -1) : p.shares.day } : null })), notes: d.notes.map(({ text: _, ...n }) => ({ ...n, ready: ready(n), title: n.mine || ready(n) ? n.title : '' })) }; },
    ask: async (code) => edit((d): AskResult => { if (code === d.code) return 'self'; const p = d.people.find((x) => x.code === code); if (!p) { d.people.push({ id: fixedId(`ejemplo/${code}`), code, name: `ID ${code.slice(0, 4)}-${code.slice(4)}`, state: 'sent', mine: null, shares: null }); return 'sent'; } if (p.state === 'asks') { p.state = 'friend'; return 'friend'; } return p.state === 'friend' ? 'already' : 'sent'; }),
    answer: async (id, yes) => edit((d) => { if (yes) d.people.forEach((p) => { if (p.id === id) p.state = 'friend'; }); else d.people = d.people.filter((p) => p.id !== id); }),
    leave: async (id) => edit((d) => { d.people = d.people.filter((p) => p.id !== id); d.notes = d.notes.filter((n) => n.with !== id || n.opened); }),
    share: async (id, choice) => edit((d) => { d.people.forEach((p) => { if (p.id === id) p.mine = choice; }); }),
    send: async (n) => edit((d) => { const p = d.people.find((x) => x.id === n.to); if (!p) throw new Error('Ya no son amigos'); d.notes.push({ id: n.id, with: p.id, name: p.name, mine: true, title: n.title.trim(), text: n.text.trim(), opens: n.opens ?? now().toISOString(), sent: now().toISOString() }); }),
    read: async (id) => edit((d) => { const n = d.notes.find((x) => x.id === id); if (!n) throw new Error('Esta nota ya no está'); if (!n.mine) { if (!ready(n)) throw new Error('Todavía no se puede abrir'); n.opened ??= now().toISOString(); } return n.text; }),
    drop: async (id) => edit((d) => { d.notes = d.notes.filter((n) => n.id !== id); }),
  };
}
