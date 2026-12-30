import { describe, expect, it } from 'vitest';
import { apply } from '../src/engine/board';
import { clue, follow } from '../src/engine/clue';
import { BRIEFS, FAULTS, MISSIONS } from '../src/engine/content';
import { advance } from '../src/engine/goals';
import { KINDS } from '../src/engine/parts';
import { sumOf } from '../src/engine/path';
import { AIMS, CARDS, cardsFor, changesOf, ENOUGH, isKind, jobOf, JOBS, kindsUpTo, LOOK, newCards, nextIn, offers, PASS, passed, progress, QUESTIONS, ROUNDS, TIER_PLAY, TIER_TOPICS, TIERS, toolOf, TOPICS, topicFor, WATCH } from '../src/engine/tiers';
import type { Board } from '../src/engine/types';

const missions = TIERS.flatMap((t) => TIER_PLAY[t].filter((p) => p.mode === 'mission').map((p) => ({ t, p, m: MISSIONS.find((m) => m.id === p.ref)! })));

describe('the ladder', () => {
  it('uses every mission, repair and exam exactly once', () => {
    const all = TIERS.flatMap((t) => TIER_PLAY[t]), refs = (m: string) => all.filter((p) => p.mode === m).map((p) => p.ref).sort();
    expect(refs('mission')).toEqual(MISSIONS.map((m) => m.id).sort()); expect(refs('fault')).toEqual(FAULTS.map((f) => f.id).sort()); expect(refs('exam')).toEqual(BRIEFS.map((b) => b.id).sort());
    expect(Object.keys(QUESTIONS).sort()).toEqual(MISSIONS.map((m) => m.id).sort());
  });
  it('never asks for something the tier hides', () => {
    for (const t of TIERS) for (const p of TIER_PLAY[t]) for (const a of changesOf(p)) { const x = toolOf(a); if (x) expect(offers({ tier: t, strict: true }, x), `${p.ref} ${x}`).toBe(true); }
    expect(offers({ tier: 3, strict: true }, 'gauge')).toBe(false); expect(offers({ tier: 3, strict: false }, 'gauge')).toBe(true); expect(offers({ tier: null, strict: true }, 'prof')).toBe(true);
  });
  it('needs no new part for a repair, so the small box of a tier is enough', () => {
    for (const f of FAULTS) expect(f.cure.some((a) => a.t === 'add'), f.id).toBe(false);
    expect(TIERS.map(kindsUpTo)).toEqual([[], ['small'], ['small', 'pwm', 'lead', 'fuse'], ['small', 'pwm', 'lead', 'fuse'], ['small', 'large', 'pwm', 'mppt', 'lead', 'fuse'], ['small', 'large', 'pwm', 'mppt', 'lead', 'lithium', 'fuse']]);
  });
  it('introduces everything once, one or two things at a time', () => {
    expect(TIERS.flatMap(newCards).sort()).toEqual([...CARDS].sort()); expect(new Set(CARDS).size).toBe(CARDS.length); CARDS.forEach((c) => expect(isKind(c)).toBe((KINDS as string[]).includes(c)));
    expect(TIERS.map(newCards)).toEqual([[], ['small', 'wire', 'clock', 'aim'], ['lead', 'pwm', 'fuse', 'amp'], ['hours', 'side', 'row', 'shade'], ['mm', 'large', 'mppt'], ['pair', 'lithium', 'prof']]);
    for (const { p, m } of missions) m.steps.forEach((_, i) => expect(cardsFor(p, i).length, `${p.ref} ${i}`).toBeLessThanOrEqual(2));
  });
  it('introduces a part no later than the step in which the player takes it from the box', () => {
    const met = new Set<string>(); for (const { p, m } of missions) m.steps.forEach((g, i) => { cardsFor(p, i).forEach((c) => met.add(c)); const kinds = g.g === 'build' ? g.parts.map((id) => m.plan[id][0]) : g.g === 'tune' ? g.do.flatMap((a) => (a.t === 'swap' ? [a.kind] : [])) : []; kinds.forEach((k) => expect(met, `${p.ref} ${i} ${k}`).toContain(k)); });
  });
  it('explains every subject of the academy somewhere, and names a subject only for missions', () => {
    expect(new Set(TIERS.flatMap((t) => TIER_TOPICS[t])).size).toBe(TOPICS.length);
    for (const t of TIERS) for (const p of TIER_PLAY[t]) { const topic = topicFor(p, 0); if (p.mode === 'mission') expect(topic, p.ref).toBeTruthy(); else expect(topic).toBeUndefined(); }
  });
  it('counts progress from the results, wherever they were earned', () => {
    expect(progress(2, {}, [])).toEqual({ n: 0, of: 5 }); expect(progress(2, { 'mission:night': 1, 'fault:dust': 3, 'mission:own': 3 }, [])).toEqual({ n: 2, of: 5 }); expect(progress(0, {}, ['winter', 'nonsense'])).toEqual({ n: 1, of: 4 });
    const five = Object.fromEntries(TIER_PLAY[5].filter((p) => p.mode === 'mission' || p.mode === 'fault').map((p) => [`${p.mode}:${p.ref}`, 1]));
    expect(passed(5, { ...five, 'exam:well': PASS - 1 }, [])).toBe(false); expect(passed(5, { ...five, 'exam:well': PASS }, [])).toBe(true);
  });
  it('leads from job to job and stops at the end of a tier', () => { expect(nextIn(2, { mode: 'mission', ref: 'fuse' })).toEqual({ mode: 'fault', ref: 'swapped' }); expect(nextIn(1, { mode: 'mission', ref: 'turn' })).toBeUndefined(); expect(nextIn(5, { mode: 'exam', ref: 'year' })).toBeUndefined(); });
});

describe('tier 0', () => {
  const ok = (id: 'winter' | 'summer', tilt: number, dir: number) => LOOK.find((l) => l.id === id)!.ok({ tool: 'path', season: AIMS[id].season, wh: sumOf(AIMS[id].season, tilt, dir) });
  it('can be solved with the two sliders, and the beginning solves nothing', () => {
    for (const id of ['winter', 'summer'] as const) expect(ok(id, AIMS[id].tilt, AIMS[id].dir)).toBe(false);
    expect(ok('winter', 60, 0)).toBe(true); expect(ok('winter', 45, 0)).toBe(true); expect(ok('summer', 10, 0)).toBe(true); expect(ok('summer', 20, 0)).toBe(true);
  });
  it('needs the direction as well as the tilt in winter, and a flat panel in summer', () => {
    for (let t = 0; t <= 90; t += 5) expect(ok('winter', t, -90)).toBe(false); for (let d = -90; d <= 90; d += 5) { expect(ok('winter', 10, d)).toBe(false); expect(ok('summer', 60, d)).toBe(false); expect(ok('summer', 40, d)).toBe(false); }
  });
  it('sorts five parts into three jobs', () => { expect(ROUNDS.map(jobOf)).toEqual(['uses', 'gives', 'keeps', 'uses', 'uses']); expect(new Set(ROUNDS.map(jobOf)).size).toBe(JOBS.length); expect(ENOUGH).toBeLessThan(ROUNDS.length); expect(WATCH.options).toContain(WATCH.right); });
});

describe('clues', () => {
  const steps = missions.flatMap(({ m }) => { let b = m.start(); return m.steps.map((g, i) => { const before = b; b = follow(b, m.start(), m, i); return { id: `${m.id} ${i}`, m, g, i, before, after: b }; }); });
  it('lead to every step, one small move at a time', () => {
    for (const { id, m, g, i, before, after } of steps) { if (g.g === 'run') { expect(clue(before, m.start(), m, i), id).toEqual({ c: 'run' }); continue; } expect(clue(before, m.start(), m, i).c, id).toBe('act'); expect(advance(after, m, i, false), id).toBeGreaterThan(i); }
  });
  it('first take away a cable that spoils the plant', () => {
    const { m, before, i } = steps.find((s) => s.id === 'night 2')!, bad: Board = apply(before, { t: 'wire', a: 's.p', b: 'c.outp' }).board; expect(bad.cables).toHaveLength(before.cables.length + 1);
    const c = clue(bad, m.start(), m, i); expect(c.c === 'act' && c.a).toMatchObject({ t: 'cut' }); expect(advance(follow(bad, m.start(), m, i), m, i, false)).toBeGreaterThan(i);
  });
  it('go one step back if something needed is taken away', () => {
    const { m, before } = steps.find((s) => s.id === 'night 3')!, b = apply(before, { t: 'cut', a: 'c.outp', b: 'L.p' }).board; expect(advance(b, m, 3, false)).toBe(2);
    const c = clue(b, m.start(), m, 2); expect(c.c === 'act' && c.a).toMatchObject({ t: 'wire' });
  });
  it('do not let a step pass because its panels are unplugged', () => {
    const { m, before } = steps.find((s) => s.id === 'far 1')!; let b = before; for (const [x, y] of [['s.n', 'c.pvn'], ['t.p', 'c.pvp']]) b = apply(b, { t: 'cut', a: x, b: y }).board;
    expect(advance(b, m, 1, false)).toBe(1); const c = clue(b, m.start(), m, 1); expect(c.c === 'act' && c.a).toMatchObject({ t: 'wire' });
  });
  it('do not repeat a setting that is right already', () => { const { m, before } = steps.find((s) => s.id === 'budget 0')!, b = apply(before, { t: 'set', id: 'L', key: 'from', v: 18 }).board, c = clue(b, m.start(), m, 0); expect(c.c === 'none' || (c.c === 'act' && c.a.t === 'set' && c.a.key === 'to')).toBe(true); });
});
