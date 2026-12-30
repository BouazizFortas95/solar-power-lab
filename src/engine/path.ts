import type { Season } from './types';
import { axes } from './site';
import { airAt, DAY, faceLight } from './sun';
import { best, cellAt, curveOf } from './panel';

/** Watt-hours of a 100 W panel for each hour of a clear day, without shadows */
export function dayOf(season: Season, tilt: number, dir: number, step = 20): number[] {
  const { n } = axes({ id: '', kind: 'small', at: 'Y2', tilt, dir }), l = Array<number>(24).fill(0);
  for (let m = step / 2; m < DAY; m += step) { const f = faceLight(n, season, 'sunny', m), light = f.beam + f.rest; if (light > 2) l[Math.floor(m / 60)] += (best(curveOf('small', [light, light], cellAt(airAt(season, 'sunny', m), light))).w * step) / 60; } return l;
}
export const sumOf = (season: Season, tilt: number, dir: number, step = 20) => dayOf(season, tilt, dir, step).reduce((a, b) => a + b, 0);
