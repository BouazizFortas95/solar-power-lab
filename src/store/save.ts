import type { Board } from '../engine/types';
import { AMPS, GAUGES, isControl, isDevice, isPanel, KINDS, pinOf, places } from '../engine/parts';
import { SEASONS, WEATHERS } from '../engine/sun';
import { CARDS, LOOK, TIERS, type Card, type Tier } from '../engine/tiers';
import type { Lang } from '../i18n';

export interface Saved { lang?: Lang; sound: boolean; best: Record<string, number>; lab: Board | null; /** Tier that is open in the ladder */ tier: Tier; /** Tasks of tier 0 that are done */ look: string[]; /** Cards of new things that were read */ met: Card[] }
export const isTier = (t: unknown): t is Tier => TIERS.includes(t as Tier);
const only = <T extends string>(x: unknown, known: readonly T[]): T[] => (Array.isArray(x) ? known.filter((k) => x.includes(k)) : []);
const num = (x: unknown, min: number, max: number) => typeof x === 'number' && x >= min && x <= max;
/** A plant is only taken back if every part stands in a place of its own kind and every cable ends at a terminal. */
const isBoard = (x: unknown): x is Board => {
  const b = x as Board | null; if (!b || !Array.isArray(b.parts) || !Array.isArray(b.cables) || !Array.isArray(b.days) || !b.days.length || !SEASONS.includes(b.season) || !b.days.every((d) => WEATHERS.includes(d)) || !num(b.soc, 0, 1) || !num(b.start, 0, 1440)) return false;
  try {
    return b.parts.every((p) => typeof p.id === 'string' && KINDS.includes(p.kind) && places(p.kind).includes(p.at) && (!isPanel(p.kind) || (num(p.tilt, 0, 90) && num(p.dir, -90, 90))) && (p.kind !== 'fuse' || AMPS.includes(p.amp!)) && (!isDevice(p.kind) || (num(p.from, 0, 24) && num(p.to, 0, 24))) && (!isControl(p.kind) || p.prof === 'lead' || p.prof === 'lithium'))
      && new Set(b.parts.map((p) => p.id)).size === b.parts.length && new Set(b.parts.map((p) => p.at)).size === b.parts.length && b.cables.every((c) => pinOf(b, c.a) && pinOf(b, c.b) && GAUGES.includes(c.mm));
  } catch { return false; }
};

/**
 * Reads a saved game of any release. Version 1.0 knew nothing about tiers, and a save may be damaged: whatever is missing
 * or makes no sense gets a safe default, and the rest is kept.
 */
export function upgradeSave(raw: unknown): Saved {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    ...(s.lang === 'ar' || s.lang === 'en' ? { lang: s.lang } : {}),
    sound: typeof s.sound === 'boolean' ? s.sound : true,
    best: Object.fromEntries(Object.entries(s.best && typeof s.best === 'object' ? s.best : {}).filter((x): x is [string, number] => Number.isFinite(x[1]))),
    lab: isBoard(s.lab) ? s.lab : null,
    tier: isTier(s.tier) ? s.tier : 0,
    look: only(s.look, LOOK.map((l) => l.id)),
    met: only(s.met, CARDS),
  };
}
