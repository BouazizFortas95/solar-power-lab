import { AIMS, CARDS, IDEAS, JOBS, LOOK, QUESTIONS, TIERS, TOPICS, WATCH } from '../src/engine/tiers';
import { clue } from '../src/engine/clue';
import { clueText } from '../src/i18n/clue';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import en from '../src/i18n/en';
import ar from '../src/i18n/ar';
import { dicts, eventText, foundText, partName, pinName, placeName, refName, say, whenText } from '../src/i18n';
import { BRIEFS, FAULTS, MISSIONS } from '../src/engine/content';
import { judge, type Need } from '../src/engine/goals';
import { apply, build, emptyBoard } from '../src/engine/board';
import { KINDS, pinsOf, places } from '../src/engine/parts';
import { SEASONS, WEATHERS } from '../src/engine/sun';

const LANGS = ['en', 'ar'] as const, broken = /undefined|NaN|[{}]/;
const flat = (o: object, at = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[`${at}${k}`, v] as [string, string]] : flat(v, `${at}${k}.`)));
const E = new Map(flat(en)), A = new Map(flat(ar)), nums = (s: string) => (s.match(/\d+(?:[.:]\d+)?/g) ?? []).sort(), ids = (l: { id: string }[]) => l.map((x) => x.id).sort();
const bare = (s: string) => s.replace(/[\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ');
/** The number of a need as the texts write it */
const told = (n: Need) => ('v' in n ? [n.n === 'loss' ? String(Math.round(n.v * 1000) / 10) : n.n === 'charge' || n.n === 'low' ? String(Math.round(n.v * 100)) : String(n.v)] : []);

describe('translations', () => {
  test('have the same keys and the same placeholders', () => {
    expect([...A.keys()].sort()).toEqual([...E.keys()].sort());
    for (const [k, v] of E) expect((A.get(k)!.match(/\{\w+\}/g) ?? []).sort(), k).toEqual((v.match(/\{\w+\}/g) ?? []).sort());
  });
  test('cover every mission step, repair, exam, check, part, terminal and place', () => {
    for (const l of LANGS) {
      const D = dicts[l]; expect(Object.keys(D.mission).sort()).toEqual(ids(MISSIONS)); expect(Object.keys(D.fault).sort()).toEqual(ids(FAULTS)); expect(Object.keys(D.exam).sort()).toEqual(ids(BRIEFS));
      for (const m of MISSIONS) { expect(D.mission[m.id].say.length, m.id).toBe(m.steps.length); expect(D.mission[m.id].why.length, m.id).toBe(m.steps.length); }
      for (const f of FAULTS) expect(D.fault[f.id].hints.length, f.id).toBeGreaterThan(1);
      for (const c of [...FAULTS, ...BRIEFS].flatMap((x) => x.checks)) expect(D.check[c.id], c.id).toBeTruthy();
      for (const k of KINDS) { expect(D.kind[k] && D.role[k], k).toBeTruthy(); for (const n of pinsOf(k)) expect(pinName(l, n), `${k}.${n}`).not.toBe(n); if (places(k).length > 1) for (const at of places(k)) expect(placeName(l, at), at).not.toBe(at); }
      for (const s of SEASONS) expect(D.season[s]).toBeTruthy(); for (const w of WEATHERS) expect(D.weather[w]).toBeTruthy();
    }
  });
  test('mention the same numbers in both languages', () => { for (const [k, v] of E) if (/^(mission|fault|exam|check|topics|role|tiers|look|watch|question|card|ui\.(honest|pathText|curveText))/.test(k)) expect(nums(A.get(k)!), k).toEqual(nums(v)); });
  test('ask for the numbers that the engine asks for', () => {
    for (const m of MISSIONS) m.steps.forEach((g, i) => {
      const t = nums(en.mission[m.id].say[i]), want = g.g === 'tune' && g.check.id !== 'own' ? g.check.needs.flatMap(told) : g.g !== 'run' ? [] : [g.water && String(g.water), g.soc && String(Math.round(g.soc * 100)), g.hour && g.hour !== 12 && `${Math.floor(g.hour)}:${g.hour % 1 ? '30' : '00'}`].filter((x) => typeof x === 'string'); for (const n of want) expect(t, `${m.id} ${i}`).toContain(n);
    });
    // "Full enough for the next day" and the like name no number. Where one is named, it is the right one.
    for (const x of [...FAULTS, ...BRIEFS]) for (const c of x.checks) { const said = nums(en.check[c.id]), all = [...FAULTS, ...BRIEFS].flatMap((y) => y.checks).filter((y) => y.id === c.id).flatMap((y) => y.needs), real = all.flatMap((n) => [...told(n), ...(n.n === 'powered' ? [String(n.h)] : [])]); for (const n of said) expect([...real, '24'], `${x.id} ${c.id}`).toContain(n); }
  });
  test('explain every message the engine can produce', () => {
    const src = readFileSync('src/engine/board.ts', 'utf8'), sim = readFileSync('src/engine/sim.ts', 'utf8'), codes = (f: string) => [...new Set([...src.matchAll(new RegExp(`\\b${f}\\((?:a\\.v \\? )?'(\\w+)'(?: : '(\\w+)')?`, 'g'))].flatMap((m) => [m[1], m[2]]).filter(Boolean))];
    const own = [...readFileSync('src/store/game.ts', 'utf8').matchAll(/tell\(false, '(\w+)'/g)].map((m) => m[1]); expect([...new Set([...codes('fail'), ...own])].sort()).toEqual(Object.keys(en.err).sort()); for (const c of codes('ok')) if (c !== 'set') expect(en.okay[c], c).toBeTruthy(); expect(codes('ok').length).toBeGreaterThan(12);
    const events = new Set([...sim.matchAll(/flags\.add\(`(\w+):/g)].map((m) => m[1]).concat('blown', 'burnt')); expect([...events].sort()).toEqual(Object.keys(en.event).sort());
  });
  test('explain the ladder: levels, first tasks, new things and questions', () => {
    const same = (a: string[], b: readonly string[], k: string) => expect([...a].sort(), k).toEqual([...b].sort());
    for (const l of LANGS) {
      const D = dicts[l]; expect(D.tiers.length).toBe(TIERS.length); expect(D.topics.length).toBe(TOPICS.length); same(Object.keys(D.look), LOOK.map((x) => x.id), 'look'); same(Object.keys(D.job), JOBS, 'job'); same(Object.keys(D.watch), WATCH.options, 'watch');
      same(Object.keys(D.card), CARDS, 'card'); same(Object.keys(D.idea), IDEAS, 'idea'); same(Object.keys(D.question), Object.keys(QUESTIONS), 'question'); for (const [k, q] of Object.entries(QUESTIONS)) same(Object.keys(D.question[k].options), q.options, k);
    }
    // The first two tasks name the energy they are measured by.
    for (const k of ['winter', 'summer'] as const) expect(nums(en.look[k][0])).toContain(String(AIMS[k].wh));
  });
  test('put every move of the help into a sentence without a gap', () => {
    const used = new Set<string>();
    for (const m of MISSIONS) { let b = m.start(); for (let i = 0; i < m.steps.length; i++) { for (let n = 0; n < 40; n++) { const c = clue(b, m.start(), m, i); if (c.c === 'none') break; for (const l of LANGS) { const s = bare(clueText(l, b, c)); expect(s, `${m.id} ${i} ${JSON.stringify(c)}`).not.toMatch(broken); expect(s.length, `${m.id} ${i}`).toBeGreaterThan(20); } used.add(c.c === 'run' ? 'run' : c.a.t); if (c.c === 'run') break; const r = apply(b, c.a); if (!r.ok) break; b = r.board; } } }
    for (const k of ['run', 'add', 'wire', 'cut', 'set', 'gauge', 'swap', 'move', 'prof']) expect(used.has(k), k).toBe(true);
  });
  test('put parts, events and failed checks into words', () => {
    const two = build(emptyBoard(), { t: 'add', kind: 'large', id: 's', at: 'Y3' }, { t: 'add', kind: 'large', id: 't', at: 'Y4' }, { t: 'add', kind: 'lamp', id: 'L' }, { t: 'add', kind: 'fuse', id: 'f' });
    expect(bare(partName('en', two, 't'))).toBe('200 W panel 2'); expect(partName('en', two, 'L')).toBe('Lamp'); expect(refName('en', two, 'L.p')).toBe('Lamp: plus'); expect(eventText('en', two, 'blown', 'f')).toBe('Fuse has blown.'); expect(whenText('en', two, { t: 1085, code: 'blown', id: 'f' })).toBe('Day 1, 18:05: Fuse has blown.');
    let seen = 0; for (const x of [...FAULTS, ...BRIEFS]) { const b = x.make(); for (const c of x.checks) for (const f of judge(b, c)) if (!f.ok) for (const l of LANGS) { seen++; expect(bare(foundText(l, b, f)), `${x.id} ${c.id}`).not.toMatch(broken); expect(foundText(l, b, f).length).toBeGreaterThan(8); } }
    expect(seen).toBeGreaterThan(50);
    // Even when a customer's device has been taken away
    const gone = apply(FAULTS[1].make(), { t: 'remove', id: 'L' }); expect(gone.ok).toBe(false); expect(bare(foundText('en', emptyBoard(), { need: { n: 'powered', id: 'L', h: 5 }, ok: false, got: 0 }))).toBe('Lamp: is not there.');
  });
  test('put at most one vowel mark on an Arabic letter, and use no Latin comma or question mark', () => { for (const [k, v] of A) { expect(v, k).not.toMatch(/[\u064b-\u0652]{2}/); expect(v, k).not.toMatch(/[\u0600-\u06ff]\s?[,;?]/); } });
  test('keep numbers and their units together', () => {
    expect(say('ar', '{v}', { v: 4 })).toBe('\u20664\u2069'); expect(dicts.en.kind.small).toBe('100\u00a0W panel'); expect(dicts.ar.fault.thin.hints[0]).toContain('\u206611.4\u00a0V\u2069');
    for (const [k, v] of flat(dicts.ar)) { expect(v.replace(/\u2066[^\u2069]*\u2069/g, ''), k).not.toMatch(/[\d}](°| (Wh|W|V|A|mm²|°C|%)(?![\w²]))/); expect((v.match(/[\u2066\u2067]/g) ?? []).length, k).toBe((v.match(/\u2069/g) ?? []).length); }
  });
  test('have no empty text and no text that was left in English', () => { for (const [k, v] of A) { expect(v.trim(), k).toBeTruthy(); if (!/^(\{n\}°|MPPT|\d+ (Wh|V))$/.test(bare(v))) expect(v, k).toMatch(/[\u0600-\u06ff]/); } });
});
