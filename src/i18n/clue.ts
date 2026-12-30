import type { Board } from '../engine/types';
import { cableOf, partOf } from '../engine/parts';
import type { Clue } from '../engine/clue';
import { dicts, partName, refName, say, type Lang } from './index';

/** What to do next, in one sentence. It names the part and the button, but never gives a number away. */
export function clueText(lang: Lang, b: Board, c: Clue): string {
  const T = dicts[lang], U = T.ui, C = T.clue; if (c.c === 'none') return ''; if (c.c === 'run') return C.run;
  const a = c.a, out = (key: string, id = '') => say(lang, C[key], { part: id && partName(lang, b, id), swap: U.swap, place: U.place, profile: U.profile, tilt: U.tilt, dir: U.dir, rating: U.rating, hours: U.hours }), ends = (key: string, x: string, y: string) => say(lang, C[key], { a: refName(lang, b, x), b: refName(lang, b, y), unplug: U.unplug });
  switch (a.t) {
    case 'add': return say(lang, C.add, { kind: T.kind[a.kind] });
    case 'wire': case 'cut': return ends(a.t, a.a, a.b);
    case 'gauge': return ends(a.mm > (cableOf(b, a.a, a.b)?.mm ?? 0) ? 'thicker' : 'thinner', a.a, a.b);
    case 'swap': case 'move': case 'prof': return out(a.t, a.id);
    case 'set': { const more = a.v > (partOf(b, a.id)?.[a.key] ?? 0); return out(a.key === 'dir' ? 'south' : a.key === 'tilt' ? (more ? 'steeper' : 'flatter') : a.key === 'amp' ? (more ? 'stronger' : 'weaker') : `${a.key}${more ? 'Later' : 'Earlier'}`, a.id); }
    default: return '';
  }
}
