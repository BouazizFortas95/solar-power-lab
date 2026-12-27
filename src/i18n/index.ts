import en, { type Dict } from './en';
import ar from './ar';
import type { Board, Kind, Params, Place } from '../engine/types';
import type { Found } from '../engine/goals';
import { partOf, split } from '../engine/parts';
import { DAY } from '../engine/sun';

export type Lang = 'en' | 'ar';
/** Changes every text of a dictionary. */
const each = <T,>(x: T, f: (s: string) => string): T => (typeof x === 'string' ? f(x) : Array.isArray(x) ? x.map((v) => each(v, f)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, each(v, f)])) : x) as T;
/** A number stays on one line with its unit. In Arabic text the two also keep their order from left to right. */
const UNIT = /(\d+(?:\.\d+)?|\{\w+\}) (Wh|W|V|A|mm²|°C|%)(?![\w²])/g, DEG = /(\d+|\{\w+\})°/g;
const tie = (s: string) => s.replace(UNIT, '$1\u00a0$2'), hold = (s: string) => s.replace(UNIT, '\u2066$1\u00a0$2\u2069').replace(DEG, '\u2066$1°\u2069');
export const dicts: Record<Lang, Dict> = { en: each(en, tie), ar: each(ar, hold) };
export const fill = (s: string, p: Params = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? String(p[k]) : m));
/**
 * Unicode isolates keep numbers and Latin names in one piece inside Arabic sentences. The direction is stated, not
 * guessed (U+2068), because the guess skips nested isolates.
 */
const iso = (lang: Lang, v: string | number) => (lang === 'ar' ? `${/[\u0600-\u06ff]/.test(String(v)) ? '\u2067' : '\u2066'}${v}\u2069` : String(v));
export const say = (lang: Lang, s: string, p: Params = {}) => fill(s, Object.fromEntries(Object.entries(p).map(([k, v]) => [k, iso(lang, v)])));

/** "Refrigerator", or "200 W panel 2" if there are several of a kind. */
export function partName(lang: Lang, b: Board, id: string): string {
  const p = partOf(b, id); if (!p) return id; const name = dicts[lang].kind[p.kind], same = b.parts.filter((x) => x.kind === p.kind); return same.length > 1 ? `${name} ${iso(lang, same.indexOf(p) + 1)}` : name;
}
export const pinName = (lang: Lang, pin: string) => dicts[lang].pin[pin] ?? pin;
export const placeName = (lang: Lang, at: Place) => dicts[lang].place[at] ?? at;
/** "Lamp: plus" */
export const refName = (lang: Lang, b: Board, ref: string) => { const [id, pin] = split(ref); return partOf(b, id) ? `${partName(lang, b, id)}: ${pinName(lang, pin)}` : ref; };
/** "18:05" */
export const hourText = (minute: number) => { const m = Math.floor(((minute % DAY) + DAY) % DAY); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
/** "Fuse has blown." */
export const eventText = (lang: Lang, b: Board, code: string, id: string) => say(lang, dicts[lang].event[code], { name: id.includes('|') ? '' : partName(lang, b, id) });
/** "Day 1, 18:05: Fuse has blown." */
export const whenText = (lang: Lang, b: Board, e: { t: number; code: string; id: string }) => fill(dicts[lang].found.at, { day: iso(lang, Math.floor(e.t / DAY) + 1), time: iso(lang, hourText(e.t)), what: eventText(lang, b, e.code, e.id) });

/** What a need found, with the number that is there and the number that should be there. */
export function foundText(lang: Lang, b: Board, f: Found): string {
  const T = dicts[lang].found, n = f.need, name = f.at && !f.at.includes('|') ? partName(lang, b, f.at) : '', put = (s: string, got: number, want: number) => say(lang, s, { name, got, want });
  switch (n.n) {
    case 'powered': return partOf(b, n.id) ? put(T[f.code ?? 'dark'], f.code === 'dark' ? Math.floor(f.got * 100) : Math.round(f.got), n.h ?? 0) : say(lang, T.absent, { name: dicts[lang].kind[({ L: 'lamp', K: 'fridge', R: 'router', P: 'laptop', H: 'heater', W: 'pump' } as Record<string, Kind>)[n.id]] ?? n.id });
    case 'water': case 'harvest': return put(T[n.n], Math.floor(f.got), n.v);
    case 'plan': return put(T.plan, Math.ceil(f.got), n.v);
    case 'loss': return put(T.loss, Math.ceil(f.got * 1000) / 10, Math.round(n.v * 1000) / 10);
    case 'charge': case 'low': return put(T[n.n], Math.floor(f.got * 100), Math.round(n.v * 100));
    case 'fused': return !f.at ? T.noBattery : f.at.includes('|') ? T.bare : say(lang, T.weak, { name });
    case 'safe': return f.code ? whenText(lang, b, { t: f.t!, code: f.code, id: f.at! }) : dicts[lang].check.allsafe;
  }
}
