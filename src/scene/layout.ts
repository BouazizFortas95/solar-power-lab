import type { Board, Cable, Device, Kind, Part, Place } from '../engine/types';
import { isBattery, isControl, isPanel, onRoof, partOf, pinOf, pinsOf, signOf, split, zoneOf } from '../engine/parts';
import { axes, centreOf, roofAt, SIZE, TERRACE, type V3 } from '../engine/site';

export type { V3 };
/** x points east, y up and z south, towards the player. One unit is one metre, but the small parts in the cabin are drawn larger than they are. */
export const WALL = -3.9, FLOOR = 0.1;
export const COLOR = { plus: '#e0412f', minus: '#2b2f52', want: '#ffb400', pick: '#5a48c8', ink: '#1d2048' };
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/* ---------- where parts stand ---------- */
const INSIDE: Partial<Record<Place, V3>> = { C: [3.1, 2.02, WALL + 0.14], B1: [2.42, FLOOR, -3.42], B2: [3.86, FLOOR, -3.42], F1: [1.82, 1.2, WALL + 0.09], F2: [3.5, 1.16, WALL + 0.09], F3: [4.42, 1.2, WALL + 0.09], F4: [4.42, 1.95, WALL + 0.09], lamp: [7.0, 2.36, WALL + 0.05], fridge: [5.2, FLOOR, -3.42], router: [6.15, 1.72, -3.62], laptop: [6.2, 0.95, -3.3], fan: [7.08, 0.95, -3.35], heater: [6.45, FLOOR, -1.35], pump: [-2.6, 0, 1.25] };
/** The foot of a part, or the middle of a panel */
export const baseOf = (at: Place): V3 => INSIDE[at] ?? centreOf(at);
const PINS: Record<Device, [V3, V3]> = { lamp: [[-0.15, 0.14, 0.08], [0.15, 0.14, 0.08]], fridge: [[-0.16, 1.72, 0.1], [0.16, 1.72, 0.1]], router: [[-0.15, -0.12, 0.26], [0.15, -0.12, 0.26]], laptop: [[-0.15, 0.05, 0.44], [0.15, 0.05, 0.44]], fan: [[-0.15, 0.05, 0.42], [0.15, 0.05, 0.42]], heater: [[-0.15, 0.78, 0], [0.15, 0.78, 0]], pump: [[0.42, 0.98, 0.12], [0.74, 0.98, 0.12]] };
/** Where the middle of a terminal is */
export function pinAt(p: Part, pin: string): V3 {
  const c = baseOf(p.at), i = pinsOf(p.kind).indexOf(pin);
  if (isPanel(p.kind)) { const { n, u, v } = axes(p), h = SIZE[p.kind][1]; return add(add(add(c, u, pin === 'p' ? -0.24 : 0.24), v, -h / 2 + 0.1), n, 0.07); }
  if (isControl(p.kind)) return add(c, [(i - 2.5) * 0.3, -0.52, 0.06]);
  if (isBattery(p.kind)) return add(c, [pin === 'p' ? -0.35 : 0.35, 0.86, 0]);
  if (p.kind === 'fuse') return add(c, [pin === 'a' ? -0.27 : 0.27, 0, 0.08]);
  return add(c, PINS[p.kind as Device][pin === 'p' ? 0 : 1]);
}
export const socketAt = (b: Board, ref: string): V3 | null => { const p = pinOf(b, ref); return p ? pinAt(p, split(ref)[1]) : null; };
/** The space a part takes up: for clicks, frames and names */
export function boxOf(kind: Kind, at: Place): { c: V3; s: V3 } {
  const b = baseOf(at), up = (s: V3, d: V3 = [0, 0, 0]) => ({ c: add(b, [d[0], s[1] / 2 + d[1], d[2]]), s });
  if (isPanel(kind)) return { c: b, s: [SIZE[kind][0] + 0.1, 1.5, 1.7] }; if (isControl(kind)) return { c: add(b, [0, -0.08, 0.02]), s: [1.96, 1.06, 0.34] }; if (isBattery(kind)) return up([1.2, 0.95, 0.66]); if (kind === 'fuse') return { c: b, s: [0.78, 0.36, 0.28] };
  return { lamp: { c: add(b, [0, -0.1, 0.2]), s: [0.62, 0.8, 0.6] as V3 }, fridge: up([0.86, 1.8, 0.86]), router: { c: add(b, [0, 0.1, 0.05]), s: [0.7, 0.56, 0.5] as V3 }, laptop: up([0.76, 0.6, 0.8], [0, -0.02, 0.1]), fan: up([0.56, 0.72, 0.6], [0, -0.02, 0.1]), heater: up([1.0, 0.86, 0.4]), pump: up([2.1, 1.5, 1.5], [-0.1, 0, 0]) }[kind as Device];
}
/** Point above a part for its name */
export function topOf(p: Part): V3 {
  const b = baseOf(p.at); if (isPanel(p.kind)) { const { v } = axes(p), h = SIZE[p.kind][1]; return add(add(b, v, h / 2), [0, 0.08, 0]); }
  const { c, s } = boxOf(p.kind, p.at); return [c[0], c[1] + s[1] / 2 + 0.03, c[2] + s[2] / 2];
}

/* ---------- cables ---------- */
/** Small way out of a terminal, so that a cable does not begin inside the part. */
function away(p: Part, pin: string): V3 {
  if (isPanel(p.kind)) { const { n, v } = axes(p); return add([n[0] * 0.2, n[1] * 0.2, n[2] * 0.2], v, -0.22); }
  if (isControl(p.kind)) return [0, -0.17, 0.06]; if (isBattery(p.kind)) return [0, 0.17, 0.07]; if (p.kind === 'fuse') return [pin === 'a' ? -0.13 : 0.13, -0.06, 0.04];
  return ({ lamp: [0, 0.12, 0.05], fridge: [0, 0.16, 0], router: [0, -0.14, 0.04], laptop: [0, 0.06, 0.14], fan: [0, 0.06, 0.14], heater: [0, 0.16, 0], pump: [0, 0.2, 0.05] } as Record<Device, V3>)[p.kind as Device];
}
/** Points between the wall and a device, in the order from the wall */
const TO: Partial<Record<Device, V3[]>> = {
  lamp: [[4.76, 2.3, -3.72], [5.7, 2.64, -3.78], [6.6, 2.66, -3.78]], fridge: [[4.78, 1.98, -3.6]], router: [[4.76, 2.12, -3.72], [5.55, 2.08, -3.78], [5.72, 1.42, -3.74]], laptop: [[4.7, 1.1, -3.74], [5.72, 1.3, -3.78], [5.86, 1.02, -3.3]], fan: [[4.7, 1.06, -3.74], [5.74, 1.38, -3.8], [6.62, 1.32, -3.8], [6.72, 1.02, -3.3]], heater: [[4.62, 0.6, -3.7], [4.62, 0.13, -2.75], [5.3, 0.13, -1.9], [6.0, 0.13, -1.75]],
  pump: [[4.6, 0.5, -3.66], [4.56, 0.13, -2.6], [3.4, 0.12, 0.5], [1.2, 0.05, 1.5], [-1.3, 0.05, 1.62]],
};
/** Between the terrace and the wall with the controller: over the ground, through the west wall and down inside. */
const WEST: V3[] = [[0.45, TERRACE + 0.05, -0.98], [1.1, TERRACE + 0.04, -1.1], [1.26, 2.72, -2.6], [1.36, 2.5, -3.7], [1.8, 1.75, -3.72]];
const shift = (l: V3[], k: number): V3[] => l.map((p) => (p[1] > TERRACE - 0.1 ? [p[0], p[1], p[2] - k * 0.075] : p[2] < -3.5 ? [p[0] + (p[0] < 1.95 ? k * 0.045 : 0), p[1] - k * 0.05, p[2] + (k % 3) * 0.02] : [p[0], p[1], p[2] + k * 0.07]));
/** Corner points of a cable. `k` counts the cables that take a similar way, so that they lie next to each other. */
function corners(b: Board, c: Cable, k: number): V3[] {
  let [x, y] = [c.a, c.b].map((r) => { const [id, pin] = split(r), p = partOf(b, id)!; return { p, pin, at: pinAt(p, pin), out: add(pinAt(p, pin), away(p, pin)), z: zoneOf(p.at) }; }); const rank = { yard: 0, roof: 1, wall: 2, cabin: 3, well: 4 }; if (rank[x.z] > rank[y.z] || (x.z === y.z && x.out[0] > y.out[0])) [x, y] = [y, x];
  const via = ((): V3[] => {
    const ground = (e: typeof x): V3[] => (onRoof(e.p) ? [] : [[e.out[0], TERRACE + 0.05, Math.max(-1.3, Math.min(-0.95, e.out[2] + 0.15)) - k * 0.075]]), under = (e: typeof x): V3[] => (onRoof(e.p) ? [[e.out[0], roofAt(e.out[2]) - 0.05, e.out[2] + 0.03], [e.out[0] - 0.3, roofAt(e.out[2]) - 0.6, e.out[2] - 0.6]] : []);
    if (x.z === y.z) {
      if (x.z === 'yard') return [[(x.out[0] + y.out[0]) / 2, Math.min(x.out[1], y.out[1]) - 0.18 - (k % 4) * 0.05, Math.max(x.out[2], y.out[2]) + 0.1]];
      if (x.z === 'roof') return [[(x.out[0] + y.out[0]) / 2, roofAt(x.out[2] + 0.12) + 0.06, x.out[2] + 0.12 + (k % 4) * 0.06]];
      if (x.z === 'cabin') return shift([[(x.out[0] + y.out[0]) / 2, Math.min(x.out[1], y.out[1]) - 0.12, (x.out[2] + y.out[2]) / 2 + 0.1]], k % 4);
      const wide = Math.abs(y.out[0] - x.out[0]), low = Math.min(x.out[1], y.out[1]); return [[(x.out[0] + y.out[0]) / 2, isBattery(x.p.kind) && isBattery(y.p.kind) ? low + 0.1 + (k % 3) * 0.06 : (x.out[1] + y.out[1]) / 2 - Math.min(0.12, wide * 0.1) - (k % 4) * 0.035, Math.max(x.out[2], y.out[2]) + 0.05 + (k % 3) * 0.035]];
    }
    const wall = y.z === 'wall' ? y : null, dev = y.z === 'cabin' || y.z === 'well' ? y : null, way = dev ? shift(TO[dev.p.kind as Device]!, k) : [];
    if (x.z === 'wall') return way; if (x.z === 'cabin') return [...shift(TO[x.p.kind as Device]!, k)].reverse().slice(0, 2).concat(way.slice(-2));
    if (y.z === 'roof') return [...ground(x), [0.8, TERRACE + 0.1, -0.95], [1.0, 4.6, -0.6], [y.out[0] - 0.4, roofAt(y.out[2] + 0.2) + 0.06, y.out[2] + 0.2]];
    if (wall) return onRoof(x.p) ? [...under(x), ...shift(WEST.slice(3), k)] : [...ground(x), ...shift(WEST, k)];
    if (y.z === 'well' && !onRoof(x.p)) return [...ground(x), [x.out[0] + (y.out[0] - x.out[0]) * 0.25, TERRACE + 0.02, -0.62], [x.out[0] + (y.out[0] - x.out[0]) * 0.5, 1.6, -0.52], [x.out[0] + (y.out[0] - x.out[0]) * 0.8, 0.12, 0.1 + k * 0.05]];
    return onRoof(x.p) ? [...under(x), ...shift([WEST[4]], k), ...way] : [...ground(x), ...shift(WEST, k), ...way];
  })();
  const l = [x.at, x.out, ...via, y.out, y.at]; return split(c.a)[0] === x.p.id && c.a.endsWith(`.${x.pin}`) ? l : l.reverse();
}
/** Rounds the corners (centripetal Catmull-Rom, which does not swing out in tight bends). */
function smooth(p: V3[]): V3[] {
  const out: V3[] = [p[0]], d = (a: V3, b: V3) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
  for (let i = 0; i < p.length - 1; i++) {
    const b = p[i], c = p[i + 1], a = p[i - 1] ?? add(b, add(b, c, -1)), e = p[i + 2] ?? add(c, add(c, b, -1)), t1 = d(a, b), t2 = t1 + d(b, c), t3 = t2 + d(c, e), n = Math.max(4, Math.min(12, Math.round((t2 - t1) ** 2 * 9)));
    for (let k = 1; k <= n; k++) { const t = t1 + ((t2 - t1) * k) / n, mix = (u: V3, v: V3, s: number, f: number): V3 => u.map((q, j) => (q * (f - t) + v[j] * (t - s)) / (f - s)) as V3, A = mix(a, b, 0, t1), B = mix(b, c, t1, t2), C = mix(c, e, t2, t3); out.push(mix(mix(A, B, 0, t2), mix(B, C, t1, t3), t1, t2)); }
  } return out;
}
const known = new WeakMap<Board, Map<Cable, V3[]>>();
/** The line of every cable. Cables between the same two regions run side by side. */
export function routes(b: Board): Map<Cable, V3[]> {
  const old = known.get(b); if (old) return old; const out = new Map<Cable, V3[]>(), lanes = new Map<string, number>(); known.set(b, out);
  for (const c of b.cables) { const l = [c.a, c.b].map((r) => partOf(b, split(r)[0])); if (!l[0] || !l[1]) continue; const lane = l.map((p) => (isPanel(p!.kind) ? 'sun' : zoneOf(p!.at))).sort().join(), k = lanes.get(lane) ?? 0; lanes.set(lane, k + 1); out.set(c, smooth(corners(b, c, k))); } return out;
}
export const colourOf = (ref: string) => { const s = signOf(ref); return s > 0 ? COLOR.plus : s < 0 ? COLOR.minus : null; };
