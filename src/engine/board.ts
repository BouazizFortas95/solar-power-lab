import type { Action, Board, Cable, Kind, Params, Part, Place, Result } from './types';
import { AMPS, GAUGES, isBattery, isControl, isDevice, isPanel, LOAD, onRoof, partOf, pinOf, pinsOf, places, signOf, split } from './parts';

export const emptyBoard = (more: Partial<Board> = {}): Board => ({ parts: [], cables: [], season: 'summer', days: ['sunny'], soc: 0.6, start: 480, ...more });
/** A free place for a part of this kind */
export const freePlace = (b: Board, k: Kind): Place | undefined => places(k).find((at) => !b.parts.some((p) => p.at === at));
/** What a part is like when it comes out of the box */
export const fresh = (id: string, kind: Kind, at: Place): Part => ({ id, kind, at, ...(isPanel(kind) ? { tilt: 30, dir: 0 } : isControl(kind) ? { prof: 'lead' as const } : kind === 'fuse' ? { amp: 10 } : isDevice(kind) ? { from: LOAD[kind].from, to: LOAD[kind].to } : {}) });
const freeId = (b: Board, kind: Kind) => { let n = 1; while (partOf(b, `${kind}${n}`)) n++; return `${kind}${n}`; };

/** Whether plus and minus of a battery would touch: a way through cables and fuses only. */
export function shorted(b: Board): boolean {
  const root = new Map<string, string>(), find = (x: string): string => { const r = root.get(x) ?? x; if (r === x) return x; const top = find(r); root.set(x, top); return top; }, join = (a: string, z: string) => root.set(find(a), find(z));
  for (const c of b.cables) join(c.a, c.b); for (const p of b.parts) if (p.kind === 'fuse') join(`${p.id}.a`, `${p.id}.b`); return b.parts.some((p) => isBattery(p.kind) && find(`${p.id}.p`) === find(`${p.id}.n`));
}

/** Whether a cable between these terminals makes sense at all: plus to plus, minus to minus, or two panels or batteries in a row. */
export function suits(b: Board, x: string, y: string): boolean { const p = pinOf(b, x), q = pinOf(b, y); return !!p && !!q && p !== q && (signOf(x) * signOf(y) >= 0 || (isPanel(p.kind) && isPanel(q.kind)) || (isBattery(p.kind) && isBattery(q.kind))); }

/** The only way to change a board. It never touches the one it was given. */
export function apply(b: Board, a: Action): Result {
  const fail = (code: string, p: Params = {}): Result => ({ ok: false, board: b, code, p }), ok = (code: string, board: Partial<Board>, p: Params = {}): Result => ({ ok: true, board: { ...b, ...board }, code, p });
  const change = (id: string, to: Partial<Part>) => ({ parts: b.parts.map((p) => (p.id === id ? { ...p, ...to } : p)) });
  const same = (c: Cable, x: string, y: string) => (c.a === x && c.b === y) || (c.a === y && c.b === x);
  if (a.t === 'sky') return ok('sky', { season: a.season, days: a.days.length ? a.days : ['sunny'] });
  if (a.t === 'add') {
    const at = a.at && places(a.kind).includes(a.at) && !b.parts.some((p) => p.at === a.at) ? a.at : freePlace(b, a.kind); if (!at) return fail('noRoom', { kind: a.kind });
    const id = a.id && !partOf(b, a.id) ? a.id : freeId(b, a.kind); return ok('added', { parts: [...b.parts, fresh(id, a.kind, at)] }, { id, kind: a.kind });
  }
  if (a.t === 'wire') {
    const p = pinOf(b, a.a), q = pinOf(b, a.b); if (!p || !q) return fail('gone'); if (p === q) return fail('itself');
    if (b.cables.some((c) => same(c, a.a, a.b))) return fail('double');
    // Plus belongs to plus. Only two panels or two batteries in a row join plus and minus.
    if (!suits(b, a.a, a.b)) return fail('polarity');
    const [x, y] = [a.a, a.b].sort(), next = { cables: [...b.cables, { a: x, b: y, mm: a.mm ?? 4 } as Cable] }; return shorted({ ...b, ...next }) ? fail('short') : ok('wired', next);
  }
  if (a.t === 'cut') return b.cables.some((c) => same(c, a.a, a.b)) ? ok('cut', { cables: b.cables.filter((c) => !same(c, a.a, a.b)) }) : fail('gone');
  if (a.t === 'gauge') return b.cables.some((c) => same(c, a.a, a.b)) && GAUGES.includes(a.mm) ? ok('gauge', { cables: b.cables.map((c) => (same(c, a.a, a.b) ? { ...c, mm: a.mm, fit: (c.fit ?? 0) + 1 } : c)) }, { mm: a.mm }) : fail('gone');
  const p = partOf(b, a.id); if (!p) return fail('gone');
  switch (a.t) {
    case 'remove': return p.fixed ? fail('fixed') : ok('removed', { parts: b.parts.filter((x) => x !== p), cables: b.cables.filter((c) => split(c.a)[0] !== p.id && split(c.b)[0] !== p.id) }, { kind: p.kind });
    case 'move': return !places(p.kind).includes(a.at) ? fail('noPlace') : b.parts.some((x) => x !== p && x.at === a.at) ? fail('taken') : ok('moved', change(p.id, { at: a.at }));
    case 'clean': return isPanel(p.kind) ? ok('cleaned', change(p.id, { dust: 0, snow: 0, fit: (p.fit ?? 0) + 1 })) : fail('noClean');
    case 'renew': return p.kind === 'fuse' ? ok('renewed', change(p.id, { blown: undefined, fit: (p.fit ?? 0) + 1 }), { amp: p.amp ?? 20 }) : fail('noRenew');
    case 'swap': { // Another kind of the same family takes over the place and the cables.
      const kin = [isPanel, isControl, isBattery].find((f) => f(p.kind)); if (p.fixed) return fail('fixed'); if (!kin?.(a.kind)) return fail('noSwap'); if (a.kind === p.kind) return fail('sameKind');
      return ok('swapped', change(p.id, { kind: a.kind, dust: undefined, snow: undefined, fit: (p.fit ?? 0) + 1 }), { kind: a.kind }); }
    case 'prof': return isControl(p.kind) ? ok('prof', change(p.id, { prof: a.prof }), { kind: a.prof }) : fail('noSet');
    case 'save': return isControl(p.kind) ? ok(a.v ? 'saverOn' : 'saverOff', change(p.id, { save: a.v })) : fail('noSet');
    case 'set': {
      const v = a.v; if (a.key === 'tilt' || a.key === 'dir') return !isPanel(p.kind) ? fail('noSet') : onRoof(p) ? fail('roof') : ok('set', change(p.id, { [a.key]: a.key === 'tilt' ? Math.max(0, Math.min(90, v)) : Math.max(-90, Math.min(90, v)) }));
      if (a.key === 'amp') return p.kind === 'fuse' && AMPS.includes(v) ? ok('amp', change(p.id, { amp: v, blown: undefined, fit: (p.fit ?? 0) + 1 }), { amp: v }) : fail('noSet');
      return isDevice(p.kind) ? ok('set', change(p.id, { [a.key]: Math.max(0, Math.min(24, Math.round(v))) })) : fail('noSet');
    }
  }
}
/** Several changes at once, for tests and model solutions. Throws at the first one that is refused. */
export const build = (b: Board, ...l: Action[]): Board => l.reduce((x, a) => { const r = apply(x, a); if (!r.ok) throw new Error(`${JSON.stringify(a)}: ${r.code}`); return r.board; }, b);
export const terminals = (b: Board) => b.parts.flatMap((p) => pinsOf(p.kind).map((n) => `${p.id}.${n}`));
