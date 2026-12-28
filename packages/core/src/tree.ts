import { goalProgress } from './goals';
import type { LogIndex } from './habits';
import type { MapNode } from './schema';
import type { AppState } from './store';

/** Ideas que salen de otra, en el orden elegido. Las nuevas quedan al final. */
export function branchesOf(map: readonly MapNode[], id: string): MapNode[] {
  return map.filter((n) => n.parent === id).sort((a, b) => (a.order ?? Infinity) === (b.order ?? Infinity) ? 0 : (a.order ?? Infinity) - (b.order ?? Infinity));
}

/** Dónde puede ir una idea: en cualquier otra, menos en ella misma o en sus propias ramas. */
export function homesFor(map: readonly MapNode[], id: string): MapNode[] {
  const own = new Set([id]);
  for (let size = 0; size !== own.size;) { size = own.size; for (const n of map) if (n.parent && own.has(n.parent)) own.add(n.id); }
  const out: MapNode[] = [], walk = (n: MapNode) => { if (own.has(n.id)) return; out.push(n); branchesOf(map, n.id).forEach(walk); };
  const root = map.find((n) => !n.parent); if (root) walk(root);
  return out;
}

/** Promedio de las metas vinculadas al mapa; cada meta cuenta una vez. */
export function mapProgress(state: AppState, idx: LogIndex, today: string): { pct: number; goals: number } {
  const ids = new Set(state.map.map((n) => n.goalId)), goals = state.goals.filter((g) => ids.has(g.id));
  return { goals: goals.length, pct: goals.length ? Math.round(goals.reduce((a, g) => a + goalProgress(g, state.habits, idx, today).pct, 0) / goals.length) : 0 };
}
