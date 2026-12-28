import { addDays, formatDay, monthEnd, monthStart, type DayKey } from './dates';
import { amountText, goalPace, hoursText, paceNames } from './day';
import { goalProgress } from './goals';
import { consistency, formatNumber, isBinary, ruleText, scheduleOn, statusOn, streakOf, targetOn, valueOn, type DayStatus, type Habit } from './habits';
import { entryName, isHidden } from './journal';
import { digest, MOOD_WORDS, RECORD_DIR, safeName, type Vault, type VaultMemory } from './obsidian';
import { logIndex, type AppState } from './store';
import { areaNames } from './tokens';
import { branchesOf, mapProgress } from './tree';

/**
 * El registro: hábitos, metas, mapa, bienestar y un resumen de cada día, como notas de Obsidian.
 * Va en un solo sentido, de la app a la carpeta. Lo que la persona escriba debajo de la marca final se conserva.
 */
export const RECORD_START = '%% habitos:inicio (Habitos escribe esta parte) %%';
export const RECORD_END = '%% habitos:fin (lo que escribas debajo se conserva) %%';
export interface RecordNote { key: string; path: string; props: [string, string | number | string[]][]; body: string }

const MARK: Record<DayStatus, string> = { completed: '✓', partial: '◐', pending: '○', missed: '○', paused: '–', rest: '–', none: '–' };
/** Texto escrito por la persona, sin que Markdown lo tome como formato, enlace o tabla. */
const plain = (s: string) => s.replace(/\s+/g, ' ').replace(/([\\`*_[\]|<>#%~$=^])/g, '\\$1').trim();
const alias = (s: string) => s.replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
const link = (path: string, name: string) => `[[${path}|${alias(name)}]]`;
/** Dentro de una tabla la barra del enlace se escapa. */
const cell = (s: string) => s.replace(/(^|[^\\])\|/g, '$1\\|');
const table = (head: string[], rows: string[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- |').join('')}`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
const longDay = (d: DayKey) => { const t = formatDay(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return t[0]!.toUpperCase() + t.slice(1); };

/** Todas las notas del registro. `paths` conserva el archivo de cada nota aunque el hábito o la meta cambie de nombre. */
export function recordNotes(state: AppState, today: DayKey, paths: Record<string, string> = {}, diary: (id: string) => string | undefined = () => undefined): RecordNote[] {
  const idx = logIndex(state), out: RecordNote[] = [], used = new Set(Object.values(paths).map((p) => p.toLowerCase())), at = new Map<string, string>();
  const place = (key: string, folder: string, name: string) => {
    const base = `${RECORD_DIR}/${folder}${safeName(name) || 'Sin nombre'}`; let p = paths[key];
    if (!p) { p = `${base}.md`; for (let i = 2; used.has(p.toLowerCase()); i++) p = `${base} ${i}.md`; used.add(p.toLowerCase()); }
    at.set(key, p); return p;
  };
  const go = (key: string, name: string) => (at.has(key) ? link(at.get(key)!.replace(/\.md$/, ''), name) : plain(name));
  for (const h of state.habits) place(`habit:${h.id}`, 'Hábitos/', h.name);
  for (const g of state.goals) place(`goal:${g.id}`, 'Metas/', g.name);
  const add = (key: string, props: RecordNote['props'], body: string[]) => { out.push({ key, path: at.get(key)!, props: [['registro', key.split(':')[0]!], ...props], body: body.join('\n') }); };
  const amount = (h: Habit, d: DayKey) => (isBinary(h.kind) ? '' : amountText(h, valueOn(h, idx, d) ?? 0, targetOn(h, d)));

  // Un día por nota, solo si hay algo que contar.
  const entries = state.entries.filter((e) => !isHidden(state, e.notebook)), sleep = new Map(state.sleep.map((s) => [s.day, s])), mood = new Map(state.checkins.map((c) => [c.day, c])), written = new Map<DayKey, typeof entries>();
  for (const e of entries) written.set(e.day, [...(written.get(e.day) ?? []), e]);
  const days = new Set<DayKey>([...sleep.keys(), ...mood.keys(), ...written.keys()]);
  for (const h of state.habits) for (const [d, v] of idx.get(h.id) ?? []) if (v > 0) days.add(d);
  const past = [...days].filter((d) => d <= today).sort();
  for (const d of past) place(`day:${d}`, `Días/${d.slice(0, 4)}/`, d);
  const day = (d: DayKey, text = formatDay(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })) => go(`day:${d}`, text);
  for (const d of past) {
    const list = state.habits.map((h) => ({ h, st: statusOn(h, idx, d, today) })).filter(({ h, st }) => (st !== 'none' && st !== 'rest' && st !== 'paused') || (valueOn(h, idx, d) ?? 0) > 0);
    const done = list.filter((x) => x.st === 'completed'), s = sleep.get(d), m = mood.get(d), notes = written.get(d) ?? [];
    add(`day:${d}`, [
      ['fecha', d], ...(list.length ? [['habitos_cumplidos', done.length], ['habitos_del_dia', list.length], ['avance', Math.round((done.length / list.length) * 100)]] as RecordNote['props'] : []),
      ...(s ? [['sueno_horas', s.hours]] as RecordNote['props'] : []), ...(m?.mood ? [['animo', MOOD_WORDS[m.mood - 1]!]] as RecordNote['props'] : []), ...(m?.energy ? [['energia', m.energy]] as RecordNote['props'] : []),
    ], [
      `# ${longDay(d)}`,
      ...(list.length ? ['', `## Hábitos, ${done.length} de ${list.length}`, '', ...list.map(({ h, st }) => `- ${MARK[st]} ${go(`habit:${h.id}`, h.name)}${amount(h, d) && `: ${amount(h, d)}`}`)] : []),
      ...(s || m?.mood || m?.energy ? ['', '## Bienestar', '', ...(s ? [`- Sueño: ${hoursText(s.hours)}${s.from && s.to ? `, de ${s.from} a ${s.to}` : ''}`] : []), ...(m?.mood ? [`- Ánimo: ${MOOD_WORDS[m.mood - 1]}`] : []), ...(m?.energy ? [`- Energía: ${m.energy} de 5`] : [])] : []),
      ...(notes.length ? ['', '## Diario', '', ...notes.map((e) => { const p = diary(e.id); return `- ${p ? link(p.replace(/\.md$/, ''), entryName(e)) : plain(entryName(e))}`; })] : []),
    ]);
  }

  const streak = (h: Habit) => { const s = streakOf(h, idx, today); const say = (n: number) => `${n} ${n === 1 ? s.unit.replace(/s$/, '') : s.unit}`; return { now: say(s.current), best: say(s.best) }; };
  const month = (h: Habit, d = today) => consistency(h, idx, monthStart(d), monthEnd(d), today).pct, pct = (n: number | null) => (n === null ? 'Sin datos' : `${n}%`);
  for (const h of state.habits) {
    const s = streak(h), goals = state.goals.filter((g) => g.habitId === h.id), months: string[][] = [];
    for (let d = monthStart(today), i = 0; i < 12 && monthEnd(d) >= h.start; i++, d = monthStart(addDays(d, -1))) { const r = consistency(h, idx, d, monthEnd(d), today); if (r.due) months.push([formatDay(d, { month: 'long', year: 'numeric' }), pct(r.pct), `${r.done} de ${r.due}`]); }
    add(`habit:${h.id}`, [['nombre', h.name], ['categoria', areaNames[h.area]], ['racha', streakOf(h, idx, today).current], ['mejor_racha', streakOf(h, idx, today).best], ...(month(h) === null ? [] : [['constancia_mes', month(h)!]] as RecordNote['props']), ['archivado', h.archived ? 'sí' : 'no']], [
      `# ${plain(h.name)}`, '', `${ruleText(scheduleOn(h, today).rule)}${isBinary(h.kind) ? '' : `, ${amountText(h, 0, targetOn(h, today)).replace(/^0 de /, '')}`}.`, ...(h.motivation.trim() ? ['', `> ${plain(h.motivation)}`] : []),
      '', `- Racha: ${s.now}`, `- Mejor racha: ${s.best}`, `- Constancia de este mes: ${pct(month(h))}`, ...goals.map((g) => `- Suma a la meta ${go(`goal:${g.id}`, g.name)}`),
      ...(months.length ? ['', '## Por mes', '', table(['Mes', 'Constancia', 'Cumplidos'], months)] : []),
    ]);
  }
  const progress = new Map(state.goals.map((g) => [g.id, goalProgress(g, state.habits, idx, today)]));
  for (const g of state.goals) {
    const p = progress.get(g.id)!, h = state.habits.find((x) => x.id === g.habitId), pace = goalPace(g, p, today), full = Math.round(p.pct / 5), steps = g.steps.length > 0 && !h && !g.manual;
    add(`goal:${g.id}`, [['nombre', g.name], ['categoria', areaNames[g.area]], ['avance', p.pct], ['inicio', g.start], ...(g.due ? [['limite', g.due]] as RecordNote['props'] : [])], [
      `# ${plain(g.name)}`, '', `${'█'.repeat(full)}${'░'.repeat(20 - full)} **${p.pct}%**`, '', `- Llevas: ${steps ? `${g.steps.filter((x) => x.done).length} de ${g.steps.length} etapas` : `${formatNumber(p.value)} de ${formatNumber(g.target)} ${plain(g.unit)}`}`,
      ...(pace ? [`- ${paceNames[pace]}`] : []), ...(g.due ? [`- Fecha límite: ${formatDay(g.due, { day: 'numeric', month: 'long', year: 'numeric' })}`] : []), ...(h ? [`- Avanza con ${go(`habit:${h.id}`, h.name)}`] : []),
      ...(g.steps.length ? ['', '## Etapas', '', ...g.steps.map((x) => `- ${x.done ? '✓' : '○'} ${plain(x.name)}`)] : []),
    ]);
  }

  const root = state.map.find((n) => !n.parent), all = mapProgress(state, idx, today);
  if (root) {
    place('map', '', 'Mapa de metas');
    const walk = (id: string, deep: number): string[] => branchesOf(state.map, id).flatMap((n) => { const g = state.goals.find((x) => x.id === n.goalId); return [`${'\t'.repeat(deep)}- ${deep ? plain(n.label) : `**${plain(n.label)}**`}${g ? `: ${progress.get(g.id)!.pct}%, ${go(`goal:${g.id}`, g.name)}` : ''}`, ...walk(n.id, deep + 1)]; });
    add('map', [...(all.goals ? [['avance', all.pct]] as RecordNote['props'] : [])], [`# ${plain(root.label)}`, '', ...(all.goals ? [`Promedio de tus metas: **${all.pct}%**`, ''] : []), `![[${canvasPath()}]]`, '', ...walk(root.id, 0)]);
  }
  const well = [...new Set([...sleep.keys(), ...mood.keys()])].filter((d) => d <= today).sort().reverse(), wheels = [...state.wheels].sort((a, b) => (a.day < b.day ? 1 : -1));
  if (well.length || wheels.length) {
    place('wellness', '', 'Bienestar');
    add('wellness', [], ['# Bienestar',
      ...(wheels.length ? ['', '## Rueda de la vida', '', table(['Área', ...wheels.slice(0, 6).map((w) => formatDay(w.day, { day: 'numeric', month: 'short', year: 'numeric' }))], state.areas.map((a) => [plain(a.name), ...wheels.slice(0, 6).map((w) => String(w.scores[a.id] ?? '–'))]))] : []),
      ...(well.length ? ['', '## Sueño y ánimo', '', table(['Día', 'Sueño', 'Ánimo', 'Energía'], well.slice(0, 365).map((d) => { const s = sleep.get(d), m = mood.get(d); return [day(d), s ? hoursText(s.hours) : '–', m?.mood ? MOOD_WORDS[m.mood - 1]! : '–', m?.energy ? String(m.energy) : '–']; }))] : [])]);
  }
  const live = state.habits.filter((h) => !h.archived), goals = state.goals.filter((g) => !g.archived);
  if (!out.length) return out;
  place('home', '', 'Resumen');
  add('home', [], ['# Mi registro', '', [root && go('map', 'Mapa de metas'), at.has('wellness') && go('wellness', 'Bienestar')].filter(Boolean).join(' · '),
    ...(live.length ? ['', '## Hábitos', '', table(['Hábito', 'Racha', 'Mejor racha', 'Este mes'], live.map((h) => { const s = streak(h); return [go(`habit:${h.id}`, h.name), s.now, s.best, pct(month(h))]; }))] : []),
    ...(goals.length ? ['', '## Metas', '', table(['Meta', 'Avance'], goals.map((g) => [go(`goal:${g.id}`, g.name), `${progress.get(g.id)!.pct}%`]))] : []),
    ...(past.length ? ['', '## Últimos días', '', ...past.slice(-14).reverse().map((d) => `- ${day(d, longDay(d))}`)] : [])]);
  return out;
}

// Mapa visual ----------------------------------------------------------------------
/** Función y no constante: este archivo y `obsidian.ts` se usan entre sí. */
const canvasPath = () => `${RECORD_DIR}/Mapa de metas.canvas`;
interface CanvasNode { id: string; x: number; y: number; width: number; height: number; color?: string; [k: string]: unknown }
interface CanvasFile { nodes: CanvasNode[]; edges: { id: string; [k: string]: unknown }[] }
/** El mapa como lienzo de Obsidian. Con `old`, respeta lo que la persona movió, coloreó o agregó allá. */
export function recordCanvas(state: AppState, today: DayKey, paths: Record<string, string>, old?: string): string | null {
  const root = state.map.find((n) => !n.parent); if (!root) return null;
  const idx = logIndex(state), own = (id: string) => `habitos-${id}`, W = 280, H = 100, nodes: CanvasNode[] = [], edges: CanvasFile['edges'] = []; let y = 0;
  const walk = (id: string, deep: number): number => {
    const n = state.map.find((x) => x.id === id)!, g = state.goals.find((x) => x.id === n.goalId), p = g && goalProgress(g, state.habits, idx, today), path = g && paths[`goal:${g.id}`], kids = branchesOf(state.map, id);
    const mids = kids.map((k) => { edges.push({ id: own(`${id}-${k.id}`), fromNode: own(id), fromSide: 'right', toNode: own(k.id), toSide: 'left' }); return walk(k.id, deep + 1); });
    const mid = mids.length ? (mids[0]! + mids[mids.length - 1]!) / 2 : (y += H + 24) - H - 24;
    nodes.push({ id: own(id), type: 'text', x: deep * (W + 90), y: Math.round(mid), width: W, height: H, text: `${deep < 2 ? `**${plain(n.label)}**` : plain(n.label)}${p ? `\n${p.pct}%, ${path ? link(path.replace(/\.md$/, ''), g.name) : plain(g.name)}` : ''}`, ...(deep === 0 ? { color: '4' } : p?.done ? { color: '4' } : {}) });
    return mid;
  };
  walk(root.id, 0);
  let was: CanvasFile | null = null; try { const f = JSON.parse(old ?? 'null') as CanvasFile | null; if (Array.isArray(f?.nodes) && Array.isArray(f.edges)) was = f; } catch { /* no se entiende: se hace de nuevo */ }
  if (was) {
    const before = new Map(was.nodes.map((n) => [n.id, n])), theirs = was.nodes.filter((n) => !n.id.startsWith('habitos-'));
    const kept = nodes.map((n) => { const b = before.get(n.id); return b ? { ...b, text: n.text } : n; }), ids = new Set([...kept, ...theirs].map((n) => n.id));
    return JSON.stringify({ ...was, nodes: [...theirs, ...kept], edges: [...was.edges.filter((e) => !e.id.startsWith('habitos-') && ids.has(String(e.fromNode)) && ids.has(String(e.toNode))), ...edges] }, null, '\t');
  }
  return JSON.stringify({ nodes, edges }, null, '\t');
}

// Guardar --------------------------------------------------------------------------
const yaml = (v: string | number | string[]) => (typeof v === 'number' || (typeof v === 'string' && /^(\d{4}-\d{2}-\d{2}|[\p{Ll}]+)$/u.test(v)) ? String(v) : JSON.stringify(v));
/** Une lo nuevo con lo que la persona agregó: sus propiedades y lo que está debajo de la marca. null si quitó la marca: esa nota ya es suya. */
export function mergeNote(n: RecordNote, old = ''): string | null {
  const src = old.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), end = src.indexOf(RECORD_END);
  if (src.trim() && end < 0) return null;
  const mine = new Set(['registro', ...n.props.map(([k]) => k), ...PROPS]), extra: string[] = []; let keep = false;
  for (const l of /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(src)?.[1]?.split('\n') ?? []) { const k = /^([^\s#:-][^:]*):/.exec(l)?.[1]?.trim(); if (k) keep = !mine.has(k); if (keep) extra.push(l); }
  const head = src.slice(0, Math.max(0, src.indexOf(RECORD_START))).replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '').trim();
  return `---\n${[...n.props.map(([k, v]) => `${k}: ${yaml(v)}`), ...extra].join('\n')}\n---\n${head && `${head}\n\n`}${RECORD_START}\n\n${n.body}\n\n${RECORD_END}\n${end < 0 ? '' : src.slice(end + RECORD_END.length).replace(/^\n/, '')}`;
}
const PROPS = ['fecha', 'habitos_cumplidos', 'habitos_del_dia', 'avance', 'sueno_horas', 'animo', 'energia', 'nombre', 'categoria', 'racha', 'mejor_racha', 'constancia_mes', 'archivado', 'inicio', 'limite'];

/** Escribe solo lo que cambió desde la última vez. Nunca borra: lo que se elimina en la app se queda como estaba. */
export async function syncRecord(state: AppState, vault: Vault, mem: VaultMemory, today: DayKey): Promise<number> {
  const log = (mem.record ??= {}), known = Object.fromEntries(Object.entries(log).map(([k, v]) => [k, v.path]));
  const diary = (id: string) => { const l = mem.links[id]; return l && !l.gone && !l.off ? l.path : undefined; };
  const notes = recordNotes(state, today, known, diary), print = (n: RecordNote) => digest(JSON.stringify([n.props, n.body]));
  const paths = Object.fromEntries(notes.map((n) => [n.key, n.path])), plan = recordCanvas(state, today, paths), due = notes.filter((n) => log[n.key]?.print !== print(n)), draw = plan && log.canvas?.print !== digest(plan);
  if (!due.length && !draw) return 0;
  const have = new Map((await vault.notes()).map((n) => [n.path.toLowerCase(), n])); let sent = 0;
  for (const n of due) {
    const there = have.get(n.path.toLowerCase()); if (there?.away) continue;
    const old = there ? await vault.read(there.path) : '', text = mergeNote(n, old);
    if (text !== null && text !== old) { await vault.write(there?.path ?? n.path, text); sent++; }
    log[n.key] = { path: n.path, print: print(n) };
  }
  if (draw) {
    const there = have.get(canvasPath().toLowerCase());
    if (!there?.away) {
      const old = there ? await vault.read(there.path) : undefined, text = old && digest(old) !== log.canvas?.file ? recordCanvas(state, today, paths, old)! : plan;
      if (text !== old) { await vault.write(canvasPath(), text); sent++; }
      log.canvas = { path: canvasPath(), print: digest(plan), file: digest(text) };
    }
  }
  return sent;
}
