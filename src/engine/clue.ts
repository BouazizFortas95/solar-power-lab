import type { Action, Board } from './types';
import { cableOf, partOf } from './parts';
import { apply } from './board';
import { advance, solve, strays, type Course } from './goals';

/** Whether a change would change anything at all. */
function matters(b: Board, a: Action): boolean {
  if (a.t === 'gauge') return cableOf(b, a.a, a.b)?.mm !== a.mm; const p = 'id' in a && a.id ? partOf(b, a.id) : undefined; if (!p) return true;
  return !((a.t === 'set' && p[a.key] === a.v) || (a.t === 'prof' && p.prof === a.prof) || (a.t === 'swap' && p.kind === a.kind) || (a.t === 'move' && p.at === a.at));
}
/** What is left to do for a step, without changes that are made already. */
export const left = (b: Board, m: Course, i: number): Action[] => solve(b, m, i).filter((a) => matters(b, a));
/** The next small move towards a step: one part, one cable or one setting. A running step needs the clock, unless a wrong cable is in the way. */
export type Clue = { c: 'act'; a: Action } | { c: 'run' } | { c: 'none' };
export function clue(b: Board, start: Board, m: Course, i: number): Clue {
  const g = m.steps[i]; if (!g) return { c: 'none' }; const a = strays(b, start, m, i)[0] ?? left(b, m, i)[0]; return a ? { c: 'act', a } : g.g === 'run' ? { c: 'run' } : { c: 'none' };
}
/** Takes every small move one after another until the step changes. Used to prove that the help reaches the goal. */
export function follow(b: Board, start: Board, m: Course, i: number, max = 40): Board {
  for (let n = 0; n < max && advance(b, m, i, false) === i; n++) { const c = clue(b, start, m, i); if (c.c !== 'act') break; const r = apply(b, c.a); if (!r.ok) break; b = r.board; } return b;
}
