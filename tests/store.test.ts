import { beforeEach, describe, expect, it } from 'vitest';
import { asks, calm, clueOf, goalOf, kitOf, live, nextOf, useGame } from '../src/store/game';
import { upgradeSave } from '../src/store/save';
import { BRIEFS, EXAMPLES, FAULTS, MISSIONS } from '../src/engine/content';
import { build } from '../src/engine/board';
import { KINDS } from '../src/engine/parts';
import { sumOf } from '../src/engine/path';
import { cardsFor, guided, newCards, QUESTIONS, TIER_PLAY, TIERS } from '../src/engine/tiers';

const G = () => useGame.getState(), S = () => G().s!;
/** Lets time pass, closing every card on the way, until the step changes. */
const wait = (seconds: number) => { const { ref, step } = S(); for (let i = 0; i < seconds * 20 && G().s?.ref === ref && S().step === step && S().status === 'play'; i++) { if (G().cards.length) useGame.setState({ cards: [] }); G().frame(0.05); } };
/** Presses the help button until the mission is over: with a clue first, then with a move. */
const helped = () => { for (let i = 0; i < 200 && S().status === 'play'; i++) { useGame.setState({ cards: [] }); G().showMe(); G().settle(); if (S().status === 'play' && goalOf(S())!.g === 'run' && G().speed === 'fast') wait(60); } };
const tierOf = (id: string) => TIERS.find((t) => TIER_PLAY[t].some((p) => p.mode === 'mission' && p.ref === id))!;
beforeEach(() => { G().reset(); G().go('home'); });

describe('guided sessions', () => {
  it('count neither time nor mistakes, and the original missions still do', () => {
    const wrong = () => G().act({ t: 'wire', a: 'W.p', b: 'W.n' });
    G().start('mission', 'sun', 1); useGame.setState({ ready: true }); expect(calm(S())).toBe(true); expect(S().strict).toBe(true); G().tick(); expect(wrong()).toBe(false); expect([S().seconds, S().mistakes]).toEqual([0, 0]); expect(G().note!.ok).toBe(false);
    G().start('mission', 'sun'); useGame.setState({ ready: true }); expect(calm(S())).toBe(false); G().tick(); wrong(); expect([S().seconds, S().mistakes]).toEqual([1, 1]); expect(G().cards).toEqual([]);
  });
  it('help first says what to do, for nothing, and then makes one single move', () => {
    G().start('mission', 'night', 2); G().showMe(); expect(clueOf(S())?.c).toBe('act'); expect([S().hints, S().board.parts.length]).toEqual([0, 4]);
    G().showMe(); expect([S().hints, S().board.parts.length, S().board.cables.length]).toEqual([1, 5, 1]); expect(S().clue).toBe(false); expect(clueOf(S())).toBe(null);
  });
  it('the hint stays open while a slider moves, and closes when its step is done', () => {
    G().start('mission', 'turn', 1); G().showMe(); G().act({ t: 'set', id: 's', key: 'dir', v: -60 }); G().settle(); expect(S().step).toBe(0); expect(clueOf(S())?.c).toBe('act');
    G().act({ t: 'set', id: 's', key: 'dir', v: 0 }); G().settle(); expect(S().step).toBe(1); expect(clueOf(S())).toBe(null);
  });
  it('the original missions still show the whole step at once', () => { G().start('mission', 'night'); G().showMe(); G().settle(); expect([S().hints, S().step, S().clue]).toEqual([1, 1, false]); });
  it('the first hint of a repair is free, the second one is not', () => { G().start('fault', 'swapped', 2); G().hint(); expect(S().hints).toBe(0); G().hint(); expect(S().hints).toBe(1); G().start('fault', 'swapped'); G().hint(); expect(S().hints).toBe(1); });
  it('introduce what is new once, and only what is new in this tier', () => {
    G().start('mission', 'sun', 1); expect(G().cards).toEqual(['small']); useGame.setState({ cards: [] }); G().start('mission', 'sun', 1); expect(G().cards).toEqual([]); G().act({ t: 'add', kind: 'small' }); G().settle(); expect(S().step).toBe(1); expect(G().cards).toEqual(['wire']);
    for (const t of TIERS) for (const p of TIER_PLAY[t]) if (p.mode === 'mission') MISSIONS.find((m) => m.id === p.ref)!.steps.forEach((_, i) => cardsFor(p, i).forEach((c) => expect(newCards(t), `${p.ref} ${c}`).toContain(c)));
  });
  it('wait while the player reads', () => {
    G().start('fault', 'dust', 2); useGame.setState({ topic: 'panel', speed: 'play' }); const t = live.sim!.t; for (let i = 0; i < 40; i++) G().frame(0.05); expect(live.sim!.t).toBe(t);
    useGame.setState({ topic: null }); for (let i = 0; i < 40; i++) G().frame(0.05); expect(live.sim!.t).toBeGreaterThan(t);
  });
  it.each(Object.keys(QUESTIONS))('help leads to the end of "%s", then its question opens the way on', (id) => {
    G().start('mission', id, tierOf(id)); helped(); expect(S().status).toBe('done'); expect(asks(S())).toBe(true);
    const { options, right } = QUESTIONS[id], wrong = options.find((o) => o !== right)!; G().answer(wrong); expect(asks(S())).toBe(true); G().answer(right); expect(asks(S())).toBe(false); expect(S().tried).toEqual([wrong, right]); G().answer(wrong); expect(S().tried.length).toBe(2);
    expect(G().best[`mission:${id}`]).toBeGreaterThan(0);
  });
  it('let the clock run once, however often the button is pressed', () => {
    for (const [id, tier] of [['sun', 1], ['fuse', 2], ['grey', 5]] as const) {
      G().start('mission', id, tier); for (let i = 0; i < 60 && goalOf(S())!.g !== 'run'; i++) { useGame.setState({ cards: [] }); G().showMe(); G().settle(); } if (calm(S()) && !S().clue) G().showMe(); const { hints, step } = S();
      for (let i = 0; i < 900 && S().step === step && S().status === 'play'; i++) { useGame.setState({ cards: [] }); G().showMe(); G().frame(0.05); } expect(S().status, id).toBe('done'); expect(S().hints, id).toBe(hints + (guided(tier) ? 0 : 1));
    }
  });
  it('offer in a repair only the parts the ladder has brought by then', () => { G().start('fault', 'dust', 2); expect(kitOf(S())).toEqual(['small', 'pwm', 'lead', 'fuse']); G().showAll(); expect(kitOf(S())).toEqual(KINDS); G().start('fault', 'dust'); expect(kitOf(S())).toEqual(KINDS); });
  it('stay inside their tier', () => { G().start('mission', 'fuse', 2); expect(nextOf(S())).toEqual({ mode: 'fault', ref: 'swapped' }); G().start('mission', 'fuse'); expect(nextOf(S())?.mode).toBe('mission'); });
  it('hide and show', () => { G().start('mission', 'sun', 1); G().showAll(); expect(S().strict).toBe(false); G().start('exam', 'weekend', 5); expect(S().strict).toBe(false); });
  it('tier 0 follows its order', () => {
    const { seen } = G(), day = (season: 'winter' | 'summer', tilt: number) => seen({ tool: 'path', season, wh: sumOf(season, tilt, 0) }); day('summer', 10); day('winter', 10); expect(G().look).toEqual([]); day('winter', 60); day('summer', 60); expect(G().look).toEqual(['winter']); day('summer', 10); expect(G().look).toEqual(['winter', 'summer']);
    seen({ tool: 'sort', right: 3 }); seen({ tool: 'watch', said: 'battery' }); expect(G().look.length).toBe(2); seen({ tool: 'sort', right: 4 }); seen({ tool: 'watch', said: 'panel' }); seen({ tool: 'watch', said: 'battery' }); expect(G().look.length).toBe(4);
  });
});
describe('saves', () => {
  it('of version 1.0 keep every star and the own plant', () => {
    const boards = [...Object.values(EXAMPLES).map((f) => f()), ...FAULTS.map((f) => f.make()), ...BRIEFS.map((b) => build(b.make(), ...b.model)), ...MISSIONS.map((m) => m.start())];
    for (const lab of boards) { const v1 = upgradeSave(JSON.parse(JSON.stringify({ lang: 'ar', sound: false, best: { 'mission:sun': 3, 'exam:well': 72 }, lab }))); expect(v1).toMatchObject({ lang: 'ar', sound: false, best: { 'mission:sun': 3, 'exam:well': 72 }, tier: 0, look: [], met: [] }); expect(v1.lab).toEqual(JSON.parse(JSON.stringify(lab))); }
  });
  it('survive nonsense', () => {
    const cabin = EXAMPLES.cabin(); for (const x of [null, 7, 'x', [], {}, { best: 4, lab: { parts: 3 }, tier: 9, look: 'a', met: [3, 'hub'] }, { lab: { ...cabin, parts: cabin.parts.slice(1) } }, { lab: { ...cabin, days: [] } }, { lab: { ...cabin, parts: cabin.parts.map((p) => ({ ...p, at: 'Y1' })) } }]) { const s = upgradeSave(x); expect(s.lab).toBe(null); expect(s.tier).toBe(0); expect(Array.isArray(s.look) && Array.isArray(s.met)).toBe(true); expect(typeof s.best).toBe('object'); }
  });
});
