import { describe, expect, it } from 'vitest';
import { build } from '../src/engine/board';
import { MISSIONS } from '../src/engine/content';
import { finish, fused, report } from '../src/engine/goals';
import { LOAD, ohmsOf, partOf } from '../src/engine/parts';
import { QUESTIONS } from '../src/engine/tiers';
import type { Action, Board, Kind } from '../src/engine/types';

/** Every right answer at the end of a mission is worked out on the finished board of that mission. */
const done = (id: string, ...l: Action[]): Board => { const m = MISSIONS.find((x) => x.id === id)!; return build(finish(m.start(), m), ...l); };
const right = (id: string) => QUESTIONS[id].right, tilt = (id: string, v: number): Action => ({ t: 'set', id, key: 'tilt', v });
const kind = (b: Board, id: string, k: Kind): Board => ({ ...b, parts: b.parts.map((p) => (p.id === id ? { ...p, kind: k } : p)) });

describe('the questions', () => {
  it('sun: under clouds the pump still runs, only slower', () => { const water = (sky: 'sunny' | 'mixed' | 'grey') => report(done('sun'), 1, [sky]).days[0].litres; expect(water('mixed')).toBeLessThan(water('sunny') * 0.9); expect(water('grey')).toBeLessThan(water('mixed')); expect(water('grey')).toBeGreaterThan(100); expect(right('sun')).toBe('slower'); });
  it('turn: in summer the flatter panel gives more', () => { const water = (v: number) => report(done('turn', tilt('s', v)), 1, undefined, 'summer').days[0].litres; expect(water(20)).toBeGreaterThan(water(60) * 1.5); expect(water(20)).toBeGreaterThan(water(80)); expect(right('turn')).toBe('flatter'); });
  it('night: a nearly empty battery is kept from being emptied further', () => {
    const s = report({ ...done('night', { t: 'set', id: 'L', key: 'from', v: 0 }, { t: 'set', id: 'L', key: 'to', v: 24 }), soc: 0.402 }, 1, ['grey']); expect(s.events.map((e) => e.code)).toContain('cut'); expect(s.days[0].got.get('L')!).toBeLessThan(s.days[0].need.get('L')!); expect(right('night')).toBe('off');
  });
  it('fuse: 40 amperes blow nothing, but a cable of 4 square millimetres bears only 30', () => {
    const b = done('fuse', { t: 'set', id: 'f', key: 'amp', v: 40 }); expect(fused(b)).toBe('f'); const s = report(b, 1); expect(s.events.filter((e) => e.code === 'blown')).toHaveLength(0); expect(s.days[0].got.get('H')).toBe(s.days[0].need.get('H')); expect(fused(done('fuse'))).toBeNull(); expect(right('fuse')).toBe('cable');
  });
  it('budget: watts times hours', () => { expect(LOAD.lamp.watt * 10).toBe(80); expect(right('budget')).toBe('times'); });
  it('tree: side by side, a shaded panel does not hold the other one back', () => {
    const side = done('tree', { t: 'move', id: 's', at: 'Y1' }), alone: Board = { ...side, parts: side.parts.filter((p) => p.id !== 's'), cables: side.cables.filter((c) => !c.a.startsWith('s.') && !c.b.startsWith('s.')) }; expect(partOf(side, 's')!.at).toBe('Y1');
    expect(report(side, 1).days[0].harvest).toBeGreaterThanOrEqual(report(alone, 1).days[0].harvest * 0.99); expect(right('tree')).toBe('full');
  });
  it('far: half the current is a quarter of the loss', () => { const b = done('far'), r = ohmsOf(b, b.cables[0]), loss = (i: number) => i * i * r; expect(loss(4) / loss(8)).toBeCloseTo(0.25); expect(right('far')).toBe('quarter'); });
  it('watts: with a small panel MPPT gains some, but not twice as much', () => {
    const gain = (p: Kind) => { const b = kind(done('watts'), 's', p), h = (c: Kind) => report(kind(b, 'c', c), 1).days[0].harvest; return h('mppt') / h('pwm'); }; expect(gain('large')).toBeGreaterThan(1.8); expect(gain('small')).toBeGreaterThan(1.1); expect(gain('small')).toBeLessThan(1.4); expect(right('watts')).toBe('some');
  });
  it('grey: two batteries side by side keep the voltage of one', () => { const s = report(done('grey'), 1); s.look(); expect(s.now.bat.size).toBe(2); for (const x of s.now.bat.values()) { expect(x.volt).toBeGreaterThan(11); expect(x.volt).toBeLessThan(15); } expect(right('grey')).toBe('twelve'); });
  it('own: snow stays on flat panels, and they give almost nothing', () => { const b = done('own'), flat = build(b, tilt('s', 0), tilt('t', 0)); expect(report(flat, 3).days[1].harvest).toBeLessThan(30); expect(report(b, 3).days[1].harvest).toBeGreaterThan(200); expect(right('own')).toBe('stays'); });
  it('have three answers each, one of them right', () => { for (const m of MISSIONS) { const q = QUESTIONS[m.id]; expect(new Set(q.options).size).toBe(3); expect(q.options).toContain(q.right); } });
  it('do not always have the right answer in the same place', () => { const places = MISSIONS.map((m) => QUESTIONS[m.id].options.indexOf(QUESTIONS[m.id].right)); for (const i of [0, 1, 2]) { const n = places.filter((x) => x === i).length; expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(5); } });
});
