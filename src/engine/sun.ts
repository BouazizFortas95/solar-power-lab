import type { Season, Weather } from './types';
import { dot, type V3 } from './site';

/** The cabin stands at 35° north. The clock shows sun time: at 12 the sun is in the south. */
export const LATITUDE = 35, DAY = 1440;
export const SEASONS: Season[] = ['summer', 'spring', 'winter'], WEATHERS: Weather[] = ['sunny', 'mixed', 'grey', 'snow'];
const DATE: Record<Season, number> = { summer: 172, spring: 80, winter: 355 }, rad = Math.PI / 180;

/** Direction to the sun, as x east, y up, z south. */
export function sunAt(season: Season, minute: number): V3 {
  const tip = 23.45 * rad * Math.sin((2 * Math.PI * (284 + DATE[season])) / 365), turn = (((minute % DAY) / 60 - 12) * 15) * rad, lat = LATITUDE * rad;
  return [-Math.cos(tip) * Math.sin(turn), Math.sin(lat) * Math.sin(tip) + Math.cos(lat) * Math.cos(tip) * Math.cos(turn), Math.sin(lat) * Math.cos(tip) * Math.cos(turn) - Math.cos(lat) * Math.sin(tip)];
}
/** Share of the sky that clouds cover */
export function cloud(w: Weather, minute: number, day = 0): number {
  if (w === 'sunny') return 0.04; if (w === 'grey') return 0.95 + 0.04 * Math.sin(minute / 47 + day); if (w === 'snow') return 1;
  const h = minute / 60 + day * 5.3; return Math.max(0.05, Math.min(0.96, 0.5 + 0.34 * Math.sin(h * 2.1) + 0.27 * Math.sin(h * 4.7 + 1)));
}
/** Light in watts per square metre: straight from the sun, scattered by the sky, and both together on flat ground. */
export interface Light { beam: number; sky: number; flat: number }
export function lightOf(season: Season, w: Weather, minute: number, day = 0): Light {
  const up = sunAt(season, minute)[1]; if (up <= 0.005) return { beam: 0, sky: 0, flat: 0 };
  // Air that the light has to cross (Kasten and Young), what is left behind it, and what clouds leave of that (Kasten and Czeplak).
  const high = Math.asin(up) / rad, air = 1 / (up + 0.50572 * (high + 6.07995) ** -1.6364), clear = 1353 * 0.7 ** (air ** 0.678), c = cloud(w, minute, day);
  const flat = clear * (up + 0.1) * (1 - 0.75 * c ** 3.4), beam = clear * (1 - c); return { beam, sky: Math.max(0, flat - beam * up), flat };
}
/** Light on a surface that looks towards `n`: straight from the sun, and the rest, which comes from the sky and from the ground. Snow throws back much more than earth. */
export function faceLight(n: V3, season: Season, w: Weather, minute: number, day = 0): { beam: number; rest: number } {
  const l = lightOf(season, w, minute, day); return { beam: l.beam * Math.max(0, dot(n, sunAt(season, minute))), rest: l.sky * (1 + n[1]) * 0.5 + l.flat * (w === 'snow' ? 0.7 : 0.2) * (1 - n[1]) * 0.5 };
}
/** Air temperature outside. Warmest at three in the afternoon. */
export function airAt(season: Season, w: Weather, minute: number): number {
  const [lo, hi] = w === 'snow' ? [-5, -1] : { summer: [18, 33], spring: [8, 21], winter: [-2, 9] }[season], mid = (lo + hi) / 2, k = w === 'grey' ? 0.35 : w === 'mixed' ? 0.75 : 1;
  return mid - (w === 'grey' ? 1 : 0) + ((hi - lo) / 2) * k * Math.cos(((minute / 60 - 15) / 12) * Math.PI);
}
/** Inside the cabin the thick walls keep the temperature even. */
export const INSIDE: Record<Season, number> = { summer: 27, spring: 20, winter: 15 };
