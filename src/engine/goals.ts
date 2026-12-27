import type { Action, Board, Gauge, Kind, Place, Season, Weather } from './types';
import { BEARS, isBattery, isControl, keyOf, partOf, split, zoneOf } from './parts';
import { apply } from './board';
import { Sim, wantOf } from './sim';
import { DAY } from './sun';

/** One thing that must be true after some days. `id` names a device. */
export type Need =
  | { n: 'powered'; id: string; /** Hours for which it must be switched on at least */ h?: number }
  | { n: 'water' | 'harvest' | 'plan' | 'charge' | 'low' | 'loss'; v: number }
  | { n: 'safe' | 'fused' };
/** Needs that are judged together, after `days` days. `sky` and `season` if they differ from those of the board. */
export interface Check { id: string; days: number; sky?: Weather[]; season?: Season; needs: Need[] }
export interface Found { need: Need; ok: boolean; got: number; /** Minute at which it went wrong */ t?: number; code?: string; at?: string }
/** Something that spoils a plant even if everything seems to work */
const BAD = ['blown', 'burnt', 'reversed', 'tooHigh', 'overvolt', 'boil', 'deep'];

/* ---------- playing the days in advance ---------- */
const played = new WeakMap<Board, Map<string, Sim>>();
/** Runs a fresh copy of the board from midnight for some days. Boards never change, so once is enough. */
export function report(b: Board, days: number, sky?: Weather[], season?: Season): Sim { const key = `${days}${sky ?? ''}${season ?? ''}`; let m = played.get(b); if (!m) played.set(b, (m = new Map())); let s = m.get(key); if (!s) m.set(key, (s = new Sim({ ...b, start: 0, ...(sky ? { days: sky } : {}), ...(season ? { season } : {}) }).run(days * DAY))); return s; }
/** Whether every way out of a battery begins with a fuse that its cables can bear. */
export function fused(b: Board): string | null {
  for (const p of b.parts) if (isBattery(p.kind)) for (const c of b.cables) { const ref = `${p.id}.p`; if (c.a !== ref && c.b !== ref) continue; const f = partOf(b, split(c.a === ref ? c.b : c.a)[0]); if (f?.kind !== 'fuse') return keyOf(c); const thin = Math.min(...b.cables.filter((x) => split(x.a)[0] === f.id || split(x.b)[0] === f.id).map((x) => BEARS[x.mm])); if ((f.amp ?? 0) > thin) return f.id; }
  return null;
}
function find(b: Board, s: Sim, need: Need): Found {
  const days = s.days, is = (ok: boolean, got: number, more: Partial<Found> = {}): Found => ({ need, ok, got, ...more });
  switch (need.n) {
    case 'powered': { let on = 0, got = 0; for (const d of days) { on += d.need.get(need.id) ?? 0; got += d.got.get(need.id) ?? 0; } const h = on / 60 / days.length; return got < on || !on ? is(false, on ? got / on : 0, { at: need.id, code: on ? 'dark' : 'never' }) : is(h >= (need.h ?? 0) - 0.01, h, { at: need.id, code: 'hours' }); }
    case 'water': { const v = Math.min(...days.map((d) => d.litres)); return is(v >= need.v, v); }
    case 'harvest': { const v = Math.min(...days.map((d) => d.harvest)); return is(v >= need.v, v); }
    case 'plan': { const v = wantOf(b); return is(v <= need.v, v); }
    case 'charge': { const v = days.at(-1)!.end; return is(v >= need.v, v); }
    case 'low': { const v = Math.min(...days.map((d) => d.low)); return is(v >= need.v && s.charge.size > 0, v); }
    case 'loss': { const v = days.reduce((n, d) => n + d.loss, 0) / Math.max(1, days.reduce((n, d) => n + Math.max(d.used, d.harvest), 0)); return is(v <= need.v && days.some((d) => d.used > 1), v); }
    case 'fused': { const at = fused(b), bat = b.parts.some((p) => isBattery(p.kind)); return is(!at && bat, 0, at ? { at } : {}); }
    case 'safe': { const e = s.events.find((x) => BAD.includes(x.code)); return e ? is(false, 0, { t: e.t, code: e.code, at: e.id }) : is(true, 1); }
  }
}
export const judge = (b: Board, c: Check): Found[] => { const s = report(b, c.days, c.sky, c.season); return c.needs.map((n) => find(b, s, n)); };
/** The first need that is not met, or null */
export const missing = (b: Board, c: Check): Found | null => judge(b, c).find((f) => !f.ok) ?? null;

/* ---------- steps of a mission ---------- */
/** Parts the player adds in a mission: kind and place, and what "Show me" does with them after placing them. */
export type Plan = Record<string, [Kind, Place]>;
/** A planned cable, such as "s.p-c.pvp". A number behind @ is its cross-section. */
export type Goal =
  | { g: 'build'; parts: string[]; net: string[]; /** Cables that must go first */ off: string[] }
  | { g: 'tune'; check: Check; do: Action[] }
  /** The running plant reaches this moment. `lit`: a device that has power. */
  | { g: 'run'; hour?: number; day?: number; lit?: string; water?: number; soc?: number };
export interface Course { plan: Plan; steps: Goal[]; /** Any plant that passes this is as good as the planned one */ check: Check }
export type Names = Record<string, string>;
const cut = (l: string): [string, string, Gauge] => { const [w, mm] = l.split('@'), [a, b] = w.split('-'); return [a, b, (Number(mm) || 4) as Gauge]; };
/** The name on the player's board. A fuse that is used the other way round has a "~" behind its name. */
const rename = (names: Names, ref: string) => { const [id, pin] = split(ref), n = names[id] ?? id; return n.endsWith('~') ? `${n.slice(0, -1)}.${pin === 'a' ? 'b' : 'a'}` : `${n}.${pin}`; };
/** Terminals that cables join. Inside a controller all minus terminals are one. */
const joints = new WeakMap<Board, (a: string, b: string) => boolean>();
export function joined(b: Board): (x: string, y: string) => boolean {
  const known = joints.get(b); if (known) return known; const root = new Map<string, string>(), find = (x: string): string => { const r = root.get(x); if (r === undefined || r === x) return x; const top = find(r); root.set(x, top); return top; }, join = (x: string, y: string) => { const p = find(x), q = find(y); if (p !== q) root.set(p, q); };
  for (const c of b.cables) join(c.a, c.b); for (const p of b.parts) if (isControl(p.kind)) { join(`${p.id}.pvn`, `${p.id}.batn`); join(`${p.id}.outn`, `${p.id}.batn`); } const f = (x: string, y: string) => find(x) === find(y); joints.set(b, f); return f;
}
const linked = (b: Board, names: Names, l: string) => { const [x, y] = cut(l); return joined(b)(rename(names, x), rename(names, y)); };
/** Parts may stand in any place and be used for any job. This gives each planned part the one on the board that has most of its cables. */
export function match(b: Board, plan: Plan, ids: string[], net: string[]): Names {
  let best: Names = {}, top = -1; const free = b.parts.filter((p) => !p.fixed);
  const walk = (i: number, names: Names, used: Set<string>) => {
    if (i === ids.length) { const n = Object.keys(names).length + net.filter((l) => linked(b, names, l)).length * 2 + ids.filter((id) => names[id] === id).length * 0.1; if (n > top) { top = n; best = { ...names }; } return; }
    const id = ids[i], same = free.filter((p) => p.kind === plan[id][0] && !used.has(p.id));
    for (const p of same) { used.add(p.id); walk(i + 1, { ...names, [id]: p.id }, used); if (p.kind === 'fuse') walk(i + 1, { ...names, [id]: `${p.id}~` }, used); used.delete(p.id); }
    if (same.length < ids.slice(i).filter((x) => plan[x][0] === plan[id][0]).length) walk(i + 1, names, used);
  };
  walk(0, {}, new Set()); return best;
}
/** Everything that should be there after step `i` */
export function sofar(steps: Goal[], i: number) { const l = steps.slice(0, i + 1).flatMap((g) => (g.g === 'build' ? [g] : [])), off = new Set(l.flatMap((g) => g.off)); return { parts: l.flatMap((g) => g.parts), net: l.flatMap((g) => g.net).filter((x) => !off.has(x)) }; }
const apart = (b: Board, names: Names, l: string) => { const [x, y] = cut(l).slice(0, 2).map((r) => rename(names, String(r))); return !b.cables.some((c) => (c.a === x && c.b === y) || (c.a === y && c.b === x)); };
function built(b: Board, m: Course, i: number): boolean { const { parts, net } = sofar(m.steps, i), names = match(b, m.plan, parts, net), g = m.steps[i]; return parts.every((id) => names[id]) && net.every((l) => linked(b, names, l)) && (g.g !== 'build' || g.off.every((l) => apart(b, names, l))); }
const reached = (b: Board, m: Course, i: number, works: boolean) => { const g = m.steps[i]; return g.g === 'build' ? works || built(b, m, i) : g.g === 'tune' && !missing(b, g.check); };
/** The step the player is on. Undoing something that is needed brings its step back. Steps that let time pass stay done. */
export function advance(b: Board, m: Course, step: number, seen: boolean): number {
  const works = !missing(b, m.check); if (!works) { const back = m.steps.findIndex((g, i) => i < step && g.g !== 'run' && !reached(b, m, i, works)); if (back >= 0) return back; }
  if (seen && m.steps[step]?.g === 'run') step++; while (step < m.steps.length && m.steps[step].g !== 'run' && reached(b, m, step, works)) step++; return step;
}
/** Changes that bring the board from where it is to step `i`, and nothing more than that. */
export function solve(b0: Board, m: Course, i: number): Action[] {
  const goal = m.steps[i], out: Action[] = []; let b = b0; const run = (a: Action) => { const r = apply(b, a); if (r.ok) { b = r.board; out.push(a); } return r; };
  if (goal.g === 'run') return out; const { parts, net } = sofar(m.steps, i), names = match(b, m.plan, parts, net);
  if (goal.g === 'tune') { for (const a of goal.do) run('id' in a && a.id && names[a.id] ? { ...a, id: names[a.id].replace('~', '') } as Action : a.t === 'cut' || a.t === 'wire' || a.t === 'gauge' ? { ...a, a: rename(names, a.a), b: rename(names, a.b) } : a); return out; }
  for (const l of goal.off) { const [x, y] = cut(l); if (!apart(b, names, l)) run({ t: 'cut', a: rename(names, x), b: rename(names, y) }); }
  for (const id of parts) if (!names[id]) { const [kind, at] = m.plan[id], r = run({ t: 'add', kind, id, at }); if (r.ok) names[id] = String(r.p.id); }
  for (const l of net) if (!linked(b, names, l)) { const [x, y, mm] = cut(l); run({ t: 'wire', a: rename(names, x), b: rename(names, y), mm }); }
  return out;
}
/** Cables the plan knows nothing about. They can keep a finished plant from working. */
export function strays(b: Board, start: Board, m: Course, i: number): Action[] {
  const { parts, net } = sofar(m.steps, i), names = match(b, m.plan, parts, net), good = new Set([...start.cables.map(keyOf), ...net.map((l) => cut(l).slice(0, 2).map((r) => rename(names, String(r))).sort().join('|')), ...m.steps.slice(0, i + 1).flatMap((g) => (g.g === 'tune' ? g.do.flatMap((a) => (a.t === 'wire' ? [[a.a, a.b].sort().join('|')] : [])) : []))]); return b.cables.filter((c) => !good.has(keyOf(c))).map((c) => ({ t: 'cut', a: c.a, b: c.b }));
}
/** Builds a mission up to its end, for tests. */
export function finish(start: Board, m: Course): Board { let b = start; m.steps.forEach((g, i) => { if (g.g !== 'run') for (const a of solve(b, m, i)) { const r = apply(b, a); if (!r.ok) throw new Error(r.code); b = r.board; } }); return b; }
/** Whether the running plant has reached what a step waits for. `from`: minute at which the step began. */
export function holds(s: Sim, g: Goal, from: number): boolean {
  if (g.g !== 'run') return false; const day = Math.floor(s.t / DAY) - Math.floor(from / DAY), h = (s.t % DAY) / 60, d = s.now.devices;
  return (g.hour === undefined || day > (g.day ?? 0) || (day === (g.day ?? 0) && h >= g.hour)) && (!g.lit || !!(d.get(g.lit)?.on && d.get(g.lit)?.powered)) && (g.water === undefined || s.days.some((x) => x && x.litres >= g.water!)) && (g.soc === undefined || s.mean() >= g.soc);
}
export const nearTo = (b: Board, ref: string) => { const p = partOf(b, split(ref)[0]); return p && zoneOf(p.at); };
