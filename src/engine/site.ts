import type { Panel, Part, Place } from './types';
import { isPanel, onRoof } from './parts';

/**
 * The place where everything stands, shared by the picture and the calculation: a shadow that can be seen on a panel is
 * the one that takes its light. x points east, y up and z south, towards the player.
 */
export type V3 = [number, number, number];
export const TERRACE = 3, SIZE: Record<Panel, [number, number]> = { small: [1.05, 1.6], large: [1.55, 2.45] };
export const CABIN = { x: [1.1, 7.6], z: [-3.95, 0.45], eave: 4.25, ridge: 6.45 } as const, SLOPE = (Math.atan2(CABIN.ridge - CABIN.eave, CABIN.z[1] - CABIN.z[0]) * 180) / Math.PI;
export const roofAt = (z: number) => CABIN.eave + ((CABIN.z[1] - z) / (CABIN.z[1] - CABIN.z[0])) * (CABIN.ridge - CABIN.eave);
/** The crown of the tree: balls with their centre and radius */
export const TREE = { at: [-9.5, TERRACE, -1.7] as V3, crown: [[[-9.5, 6.1, -1.7], 1.25], [[-9.9, 7.1, -1.9], 1], [[-9, 6.95, -1.4], 0.95], [[-9.4, 7.75, -1.75], 0.75]] as [V3, number][] };
const YARD: Partial<Record<Place, V3>> = { Y1: [-7, TERRACE + 1.35, -2.1], Y2: [-5, TERRACE + 1.35, -2.1], Y3: [-3, TERRACE + 1.35, -2.1], Y4: [-1, TERRACE + 1.35, -2.1], R1: [3.2, roofAt(-1.7) + 0.14, -1.7], R2: [6, roofAt(-1.7) + 0.14, -1.7] };
export const centreOf = (at: Place): V3 => YARD[at] ?? [0, 0, 0];
export const tiltOf = (p: Part) => (onRoof(p) ? SLOPE : (p.tilt ?? 30)), dirOf = (p: Part) => (onRoof(p) ? 0 : (p.dir ?? 0));
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Directions of a panel: out of its glass, along its width and up along its length */
export function axes(p: Part): { n: V3; u: V3; v: V3 } {
  const b = (tiltOf(p) * Math.PI) / 180, d = (dirOf(p) * Math.PI) / 180;
  return { n: [-Math.sin(d) * Math.sin(b), Math.cos(b), Math.cos(d) * Math.sin(b)], u: [Math.cos(d), 0, Math.sin(d)], v: [Math.sin(d) * Math.cos(b), Math.sin(b), -Math.cos(d) * Math.cos(b)] };
}

/** How much direct light reaches a point if `sun` is the direction to the sun. Leaves let a little through. */
export function lightAt(from: V3, sun: V3, others: { p: Part; c: V3; ax: ReturnType<typeof axes> }[]): number {
  // The cabin: the piece of the ray above its floor plan, compared with the height of the roof there.
  let t0 = 0.001, t1 = 40; for (const [k, r] of [[0, CABIN.x], [2, CABIN.z]] as const) { if (Math.abs(sun[k]) < 1e-9) { if (from[k] < r[0] || from[k] > r[1]) t1 = -1; continue; } const a = (r[0] - from[k]) / sun[k], b = (r[1] - from[k]) / sun[k]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
  if (t1 > t0) for (const t of [t0, t1]) if (from[1] + sun[1] * t < roofAt(from[2] + sun[2] * t) - 0.05) return 0;
  for (const { p, c, ax } of others) {
    const k = dot(sun, ax.n); if (Math.abs(k) < 1e-6 || !isPanel(p.kind)) continue; const t = dot([c[0] - from[0], c[1] - from[1], c[2] - from[2]], ax.n) / k; if (t < 0.02) continue;
    const q: V3 = [from[0] + sun[0] * t - c[0], from[1] + sun[1] * t - c[1], from[2] + sun[2] * t - c[2]], [w, h] = SIZE[p.kind]; if (Math.abs(dot(q, ax.u)) < w / 2 && Math.abs(dot(q, ax.v)) < h / 2) return 0;
  }
  for (const [c, r] of TREE.crown) { const q: V3 = [c[0] - from[0], c[1] - from[1], c[2] - from[2]], t = dot(q, sun); if (t > 0 && dot(q, q) - t * t < r * r) return 0.12; }
  return 1;
}
