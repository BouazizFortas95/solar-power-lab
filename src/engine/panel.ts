import type { Panel } from './types';
import { SHEET } from './parts';

/** A panel's curve as points, from the highest voltage to the lowest. Between two points it is a straight line. */
export interface Curve { v: number[]; i: number[] }
const BETA = -0.0031;
/** Shape of the curve, chosen so that it passes through the three points of the data sheet: open, best and short-circuited. */
const SHAPE = Object.fromEntries((Object.keys(SHEET) as Panel[]).map((k) => { const s = SHEET[k], a = (s.voc - s.vmp - s.imp * s.rs) / Math.log(s.isc / (s.isc - s.imp)); return [k, { a, i0: s.isc / (Math.exp(s.voc / a) - 1) }]; })) as Record<Panel, { a: number; i0: number }>;
/** Temperature of the cells: in full sun they are 31 degrees warmer than the air. */
export const cellAt = (air: number, light: number) => air + light * 0.031;
/** `light` holds W/m² for each group of cells with a bypass diode. */
export function curveOf(kind: Panel, light: ArrayLike<number>, cell: number): Curve {
  const s = SHEET[kind], { a, i0 } = SHAPE[kind], n = s.groups, warm = 1 + BETA * (cell - 25), short: number[] = []; for (let k = 0; k < n; k++) short.push((s.isc * light[k]) / 1000);
  const at = (i: number) => { let v = -i * s.rs; for (let k = 0; k < n; k++) { const x = (short[k] - i) / i0 + 1, d = x > 1e-9 ? (a * warm * Math.log(x)) / n : -1; v += d > -0.5 ? d : -0.5 - Math.max(0, i - short[k]) * 0.004; } return v; };
  const top = Math.max(...short), spots = new Set<number>([-60, -8, -1, 0, top + 1, top + 400]); for (const p of new Set(short)) for (const f of [0.35, 0.65, 0.82, 0.9, 0.94, 0.965, 0.985, 0.995, 1, 1.002]) spots.add(p * f);
  const i = [...spots].sort((x, y) => x - y), v = i.map(at); for (let k = 1; k < v.length; k++) if (v[k] > v[k - 1] - 1e-4) v[k] = v[k - 1] - 1e-4;
  return { v, i };
}
/** Current at a voltage */
export function currentAt(c: Curve, v: number): number { let k = 1; while (k < c.v.length - 1 && c.v[k] > v) k++; return c.i[k - 1] + ((c.i[k] - c.i[k - 1]) * (v - c.v[k - 1])) / (c.v[k] - c.v[k - 1]); }
/** The most a panel can give, in watts, and the voltage where it does. */
export function best(c: Curve): { w: number; v: number } { let w = 0, v = 0; c.i.forEach((i, k) => { if (i * c.v[k] > w) { w = i * c.v[k]; v = c.v[k]; } }); return { w, v }; }
