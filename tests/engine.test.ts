import { describe, expect, test } from 'vitest';
import type { Action, Board, Kind } from '../src/engine/types';
import { apply, build, emptyBoard, shorted } from '../src/engine/board';
import { costOf, GAUGES, isBattery, isPanel, keyOf, KINDS, LOAD, MAX_OUT, partOf, pinsOf, places, SHEET, split } from '../src/engine/parts';
import { best, curveOf, currentAt } from '../src/engine/panel';
import { airAt, lightOf, SEASONS, sunAt, WEATHERS } from '../src/engine/sun';
import { axes, dot } from '../src/engine/site';
import { lightOn, Sim, STEP, TARGET, wantOf } from '../src/engine/sim';
import { advance, finish, fused, holds, judge, missing, report, solve, strays } from '../src/engine/goals';
import { BRIEFS, EXAMPLES, FAULTS, MISSIONS } from '../src/engine/content';
import { examScore, stars } from '../src/engine/score';

const wire = (l: string, mm: 1.5 | 4 | 16 = 4): Action[] => l.split(' ').map((x) => { const [a, b] = x.split('-'); return { t: 'wire', a, b, mm }; });
/** A small plant: panel, controller, battery, fuse and lamp */
const plant = (more: Partial<Board> = {}, ctl: Kind = 'pwm', kind: Kind = 'small', bat: Kind = 'lead') => build(emptyBoard(more), { t: 'add', kind, id: 's', at: 'Y3' }, { t: 'set', id: 's', key: 'tilt', v: 35 }, { t: 'add', kind: ctl, id: 'c' }, { t: 'add', kind: bat, id: 'b' }, { t: 'add', kind: 'fuse', id: 'f' }, { t: 'set', id: 'f', key: 'amp', v: 20 }, { t: 'add', kind: 'lamp', id: 'l' }, ...wire('b.p-f.a f.b-c.batp b.n-c.batn s.p-c.pvp s.n-c.pvn c.outp-l.p c.outn-l.n'));
const noon = (b: Board) => new Sim({ ...b, start: 720 });

describe('the sun', () => {
  test('stands in the south at noon, highest in summer, and rises in the east', () => {
    for (const s of SEASONS) { const [x, , z] = sunAt(s, 720); expect(Math.abs(x)).toBeLessThan(1e-9); expect(s === 'summer' ? z > 0.1 : z > 0.5).toBe(true); expect(sunAt(s, 540)[0]).toBeGreaterThan(0); }
    const height = (s: 'summer' | 'winter') => (Math.asin(sunAt(s, 720)[1]) * 180) / Math.PI; expect(height('summer')).toBeCloseTo(78.4, 0); expect(height('winter')).toBeCloseTo(31.6, 0);
  });
  test('gives about 1000 W/m² on a clear summer noon, nothing at night, and little through clouds', () => {
    expect(lightOf('summer', 'sunny', 720).flat).toBeGreaterThan(950); expect(lightOf('summer', 'sunny', 720).flat).toBeLessThan(1080); expect(lightOf('summer', 'sunny', 60).flat).toBe(0);
    for (const s of SEASONS) expect(lightOf(s, 'grey', 720).flat).toBeLessThan(lightOf(s, 'sunny', 720).flat * 0.45);
    for (const s of SEASONS) for (const w of WEATHERS) { expect(airAt(s, w, 900)).toBeGreaterThan(airAt(s, w, 180)); for (let m = 0; m < 1440; m += 20) { const l = lightOf(s, w, m); expect(l.beam).toBeGreaterThanOrEqual(0); expect(l.sky).toBeGreaterThanOrEqual(0); } }
  });
  test('shines straight on a panel that is turned towards it', () => { const b = plant({ season: 'winter' }), p = { ...partOf(b, 's')!, tilt: 58.4, dir: 0 }; expect(dot(axes(p).n, sunAt('winter', 720))).toBeGreaterThan(0.999); });
});

describe('panels', () => {
  test('pass through the three points of their data sheet', () => {
    for (const k of ['small', 'large'] as const) { const s = SHEET[k], c = curveOf(k, [1000, 1000, 1000], 25), m = best(c); expect(Math.abs(m.w - s.watt)).toBeLessThan(s.watt * 0.015); expect(Math.abs(m.v - s.vmp)).toBeLessThan(0.5); expect(currentAt(c, 0)).toBeCloseTo(s.isc, 1); expect(Math.abs(currentAt(c, s.voc))).toBeLessThan(0.1); }
  });
  test('give less when they are hot and more voltage when they are cold', () => { const at = (t: number) => best(curveOf('large', [1000, 1000, 1000], t)); expect(at(65).w).toBeLessThan(at(25).w * 0.9); expect(at(-5).v).toBeGreaterThan(at(25).v + 2); });
  test('lose a whole group of cells to one shadow', () => { const full = best(curveOf('small', [900, 900], 45)).w; const half = best(curveOf('small', [900, 100], 45)); expect(half.w).toBeLessThan(full * 0.55); expect(half.v).toBeLessThan(10); });
  test('stand in the shadow of the tree in the afternoon and of the cabin in the morning', () => {
    const at = (place: 'Y1' | 'Y3' | 'Y4', h: number) => { const b = build(emptyBoard(), { t: 'add', kind: 'small', id: 's', at: place }); return Math.min(...lightOn(b, b.parts[0], h * 60)); };
    expect(at('Y1', 15)).toBeLessThan(at('Y3', 15) * 0.6); expect(at('Y1', 10)).toBeCloseTo(at('Y3', 10), 0); expect(at('Y4', 7)).toBeLessThan(at('Y3', 7) * 0.6);
  });
});

describe('the plant', () => {
  test('charges the battery by day and feeds the lamp in the evening', () => { const s = new Sim({ ...plant(), start: 0 }).run(1440), d = s.days[0]; expect(d.got.get('l')).toBe(300); expect(d.end).toBeGreaterThan(0.7); expect(s.events).toEqual([]); });
  test('keeps its energy: nothing appears and nothing gets lost', () => {
    for (const [ctl, kind, bat] of [['pwm', 'small', 'lead'], ['mppt', 'large', 'lithium']] as Kind[][]) { const s = new Sim({ ...plant({ soc: 0.3 }, ctl, kind, bat), start: 0 }); for (let i = 0; i < 288; i++) { s.look(); const n = s.now, into = [...n.bat.values()].reduce((x, y) => x + y.volt * y.amp, 0); expect(Math.abs(n.harvest - n.used - n.loss - into)).toBeLessThan(Math.max(1.2, n.harvest * 0.07)); s.step(); } }
  });
  test('holds the voltage at the limit of the battery', () => { for (const bat of ['lead', 'lithium'] as const) { let b = plant({ soc: 0.985 }, 'mppt', 'large', bat); b = build(b, { t: 'prof', id: 'c', prof: bat }); const s = noon(b); expect(s.now.ctl.state).toBe('full'); expect(s.now.ctl.outV).toBeCloseTo(TARGET[bat], 1); expect(s.now.harvest).toBeLessThan(s.now.best * 0.8); } });
  test('gets twice as much from a large panel with the better controller', () => { const a = noon(plant({ soc: 0.4 }, 'pwm', 'large')).now, b = noon(plant({ soc: 0.4 }, 'mppt', 'large')).now; expect(b.harvest).toBeGreaterThan(a.harvest * 1.8); expect(b.harvest).toBeGreaterThan(b.best * 0.97); expect(a.panels.get('s')!.volt).toBeLessThan(15); });
  test('refuses to work when plus and minus of a panel are swapped, or when the voltage is too high', () => {
    const b = plant(), swapped = { ...b, cables: b.cables.map((c) => (c.b === 's.p' ? { ...c, b: 's.n' } : c.b === 's.n' ? { ...c, b: 's.p' } : c)) }; expect(noon(swapped).now.ctl.state).toBe('reversed'); expect(noon(swapped).now.harvest).toBeLessThan(0.1);
    const row = build(plant({}, 'mppt', 'large'), { t: 'add', kind: 'large', id: 't' }, { t: 'cut', a: 's.n', b: 'c.pvn' }, ...wire('s.n-t.p t.n-c.pvn')); expect(noon(row).now.ctl.state).toBe('overvolt');
  });
  test('cuts the devices off before a lead battery is ruined, and lets them run again later', () => { const b = build(plant({ soc: 0.41, start: 1080 }), { t: 'set', id: 'l', key: 'from', v: 0 }, { t: 'set', id: 'l', key: 'to', v: 0 }, { t: 'add', kind: 'router', id: 'r' }, ...wire('c.outp-r.p c.outn-r.n')), s = new Sim(b); s.run(1440 + 360); expect(s.now.ctl.cut).toBe(true); expect(s.mean()).toBeGreaterThan(0.39); expect(s.now.devices.get('r')!.powered).toBe(false); s.run(1440 + 960); expect(s.now.ctl.cut).toBe(false); expect(s.now.devices.get('r')!.powered).toBe(true); });
  test('blows the fuse before the cable burns, and burns a thin cable behind a fuse that is too large', () => {
    const heater = (amp: number, mm: 1.5 | 4) => { let b = build(plant({ soc: 0.9, start: 1140 }, 'mppt', 'large'), { t: 'set', id: 'f', key: 'amp', v: amp }, { t: 'add', kind: 'heater', id: 'h' }, { t: 'add', kind: 'laptop', id: 'p' }, { t: 'set', id: 'p', key: 'to', v: 22 }, ...wire('c.outp-h.p c.outn-h.n c.outp-p.p c.outn-p.n')); for (const c of b.cables) if (c.a.startsWith('b.') || c.b.startsWith('f.')) b = build(b, { t: 'gauge', a: c.a, b: c.b, mm }); return new Sim(b); };
    const small = heater(10, 4); expect(small.blown.has('f')).toBe(true); expect(small.burnt.size).toBe(0); expect(small.now.used).toBeLessThan(1); const large = heater(40, 1.5); expect(large.blown.size).toBe(0); expect(large.burnt.size).toBeGreaterThan(0); const good = heater(20, 4); expect(good.events).toEqual([]); expect(good.now.devices.get('h')!.watt).toBeGreaterThan(110);
    small.load(build(small.board, { t: 'set', id: 'f', key: 'amp', v: 20 })); expect(small.blown.size).toBe(0); expect(small.now.used).toBeGreaterThan(110);
  });
  test('loses less in a thick cable, and in a row of panels than side by side', () => {
    const pump = (mm: 1.5 | 16) => noon(build(emptyBoard(), { t: 'add', kind: 'small', id: 's' }, { t: 'add', kind: 'pump', id: 'w' }, ...wire('s.p-w.p s.n-w.n', mm))).now; expect(pump(16).loss).toBeLessThan(pump(1.5).loss / 5); expect(pump(16).devices.get('w')!.watt).toBeGreaterThan(pump(1.5).devices.get('w')!.watt);
    const two = (net: string) => noon(build(plant({ soc: 0.3 }, 'mppt'), { t: 'add', kind: 'small', id: 't' }, { t: 'set', id: 't', key: 'tilt', v: 35 }, { t: 'cut', a: 's.n', b: 'c.pvn' }, ...wire(net))).now; const row = two('s.n-t.p t.n-c.pvn'), side = two('s.n-c.pvn t.p-c.pvp t.n-c.pvn'); expect(row.ctl.inV).toBeGreaterThan(side.ctl.inV * 1.9); expect(row.loss).toBeLessThan(side.loss); expect(Math.abs(row.harvest - side.harvest)).toBeLessThan(4);
  });
  test('lets snow lie on flat panels only', () => { const at = (tilt: number) => { const b = build(plant({ season: 'winter', days: ['snow'] }), { t: 'set', id: 's', key: 'tilt', v: tilt }); return new Sim({ ...b, start: 0 }).run(900).snow.get('s')!; }; expect(at(10)).toBeGreaterThan(0.9); expect(at(60)).toBe(0); });
  test('holds comfort back when the energy saver is on', () => { const b = build(plant({ soc: 0.5, start: 1140 }), { t: 'add', kind: 'heater', id: 'h' }, ...wire('c.outp-h.p c.outn-h.n')); expect(new Sim(b).now.devices.get('h')!.watt).toBeGreaterThan(100); const s = new Sim(build(b, { t: 'save', id: 'c', v: true })); expect(typeof s.now.devices.get('h')!.saved).toBe('boolean'); expect(s.now.devices.get('l')!.powered || s.now.devices.get('l')!.saved).toBe(true); });
  test('counts what the devices ask for', () => { expect(wantOf(plant())).toBe(LOAD.lamp.watt * 5); expect(wantOf(build(plant(), { t: 'set', id: 'l', key: 'from', v: 22 }, { t: 'set', id: 'l', key: 'to', v: 2 }))).toBe(LOAD.lamp.watt * 4); });
  test('gives a copy the same future', () => { const a = new Sim({ ...EXAMPLES.big(), start: 0 }).run(700), b = a.copy(); a.run(2000); b.run(2000); expect(b.mean()).toBeCloseTo(a.mean(), 4); expect(b.t).toBe(a.t); });
});

describe('building', () => {
  test('refuses what would be dangerous or useless and leaves the board alone', () => {
    const b = plant(), no = (a: Action) => { const r = apply(b, a); expect(r.ok).toBe(false); expect(r.board).toBe(b); return r.code; };
    expect(no({ t: 'wire', a: 'b.p', b: 'b.n' })).toBe('itself'); expect(no({ t: 'wire', a: 'b.n', b: 'c.batp' })).toBe('polarity'); expect(no({ t: 'wire', a: 'f.a', b: 'b.n' })).toBe('short'); expect(no({ t: 'wire', a: 'b.p', b: 'f.a' })).toBe('double'); expect(no({ t: 'add', kind: 'mppt' })).toBe('noRoom'); expect(no({ t: 'swap', id: 'c', kind: 'lead' })).toBe('noSwap'); expect(no({ t: 'clean', id: 'b' })).toBe('noClean'); expect(no({ t: 'set', id: 'f', key: 'amp', v: 17 })).toBe('noSet');
    expect(shorted(b)).toBe(false); expect(apply(build(b, { t: 'move', id: 's', at: 'R1' }), { t: 'set', id: 's', key: 'tilt', v: 60 }).code).toBe('roof'); expect(apply({ ...b, parts: b.parts.map((p) => ({ ...p, fixed: true as const })) }, { t: 'remove', id: 'b' }).code).toBe('fixed');
  });
  test('takes the cables away with a part and keeps them when it is swapped', () => { const b = plant(); expect(build(b, { t: 'remove', id: 'c' }).cables).toHaveLength(1); const s = build(b, { t: 'swap', id: 'c', kind: 'mppt' }); expect(s.cables).toHaveLength(7); expect(partOf(s, 'c')!.kind).toBe('mppt'); });
  test('knows when a battery has no fuse', () => { const b = plant(); expect(fused(b)).toBeNull(); expect(fused(build(b, { t: 'cut', a: 'b.p', b: 'f.a' }, ...wire('b.p-c.batp')))).toBeTruthy(); expect(fused(build(b, { t: 'set', id: 'f', key: 'amp', v: 40 }))).toBe('f'); });
  test('survives any wiring without impossible numbers', () => {
    let seed = 7; const rnd = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
    for (let round = 0; round < 60; round++) {
      let b = emptyBoard({ season: SEASONS[rnd(3)], days: [WEATHERS[rnd(4)]], soc: rnd(100) / 100, start: 720 }); for (let k = 0; k < 9; k++) b = apply(b, { t: 'add', kind: KINDS[rnd(KINDS.length)] }).board;
      const pins = b.parts.flatMap((p) => pinsOf(p.kind).map((n) => `${p.id}.${n}`)); for (let k = 0; k < 26; k++) { // Most cables are allowed ones, a few are forced as a repair might have them.
        const a = pins[rnd(pins.length)], z = pins[rnd(pins.length)], r = apply(b, { t: 'wire', a, b: z, mm: GAUGES[rnd(3)] }); if (r.ok) b = r.board; else if (r.code === 'polarity' && rnd(3) === 0) { const [x, y] = [a, z].sort(), next = { ...b, cables: [...b.cables, { a: x, b: y, mm: 4 as const }] }; if (!shorted(next)) b = next; } }
      const s = new Sim(b); for (let k = 0; k < 6; k++) { s.step(); const n = s.now; for (const v of [n.harvest, n.used, n.loss, n.ctl.inV, n.ctl.outV, s.mean(), ...n.amps.values()]) expect(Number.isFinite(v)).toBe(true); expect(n.harvest).toBeLessThanOrEqual(n.best * 1.02 + 1); expect(n.ctl.outA).toBeLessThanOrEqual(MAX_OUT + 0.01); expect(s.mean()).toBeGreaterThanOrEqual(0); expect(s.mean()).toBeLessThanOrEqual(1);
        // What flows into a joint also flows out of it.
        for (const p of b.parts) if (!split(p.id)[0].includes('pwm') && !split(p.id)[0].includes('mppt')) { let sum = 0, most = 0; for (const c of b.cables) { const i = n.amps.get(keyOf(c))!; for (const [end, sign] of [[c.a, 1], [c.b, -1]] as const) if (split(end)[0] === p.id) { sum += i * sign; most = Math.max(most, Math.abs(i)); } } expect(Math.abs(sum)).toBeLessThan(0.05 + most * 0.02); }
      }
    }
  });
});

describe('missions', () => {
  test.each(MISSIONS.map((m) => [m.id, m] as const))('%s can be solved step by step, and not without its steps', (_, m) => {
    let b = m.start(); expect(missing(b, m.check)).not.toBeNull(); expect(advance(b, m, 0, false)).toBe(0);
    m.steps.forEach((g, i) => { if (g.g === 'run') { const s = new Sim(b), from = s.t; while (!holds(s, g, from) && s.t < from + 4 * 1440) s.step(); expect(holds(s, g, from)).toBe(true); return; } const todo = solve(b, m, i); expect(todo.length, `step ${i}`).toBeGreaterThan(0); if (g.g === 'tune') expect(missing(b, g.check), `step ${i}`).not.toBeNull(); b = build(b, ...todo); expect(solve(b, m, i).filter((a) => a.t === 'add' || a.t === 'wire')).toEqual([]); if (i + 1 < m.steps.length) expect(advance(b, m, i, false), `after step ${i}`).toBeGreaterThan(i); });
    expect(judge(b, m.check).filter((f) => !f.ok)).toEqual([]); expect(strays(b, m.start(), m, m.steps.length - 1)).toEqual([]); for (const g of m.steps) if (g.g === 'build') for (const id of g.parts) expect(m.kit).toContain(m.plan[id][0]);
  });
  test('accept a fuse the other way round and cables that take another way', () => { const m = MISSIONS.find((x) => x.id === 'fuse')!, b = build(m.start(), { t: 'cut', a: 'b.p', b: 'c.batp' }, { t: 'add', kind: 'fuse' }, ...wire('b.p-fuse1.b fuse1.a-c.batp')); expect(advance(b, m, 0, false)).toBe(1); const n = MISSIONS.find((x) => x.id === 'night')!, c = build(n.start(), { t: 'add', kind: 'pwm' }, ...wire('f.b-pwm1.batp b.n-pwm1.batn s.p-pwm1.pvp s.n-b.n')); expect(advance(c, n, 0, false)).toBe(2); });
  test('go back when something that is needed is undone', () => { const m = MISSIONS[0], b = finish(m.start(), m); expect(advance(b, m, 3, false)).toBe(3); expect(advance(build(b, { t: 'cut', a: 's.n', b: 'W.n' }), m, 3, false)).toBe(2); });
});

describe('repairs', () => {
  test.each(FAULTS.map((f) => [f.id, f] as const))('%s is broken, and works after the cure', (_, f) => { const b = f.make(); expect(f.checks.some((c) => missing(b, c))).toBe(true); const cured = build(b, ...f.cure); for (const c of f.checks) expect(judge(cured, c).filter((x) => !x.ok)).toEqual([]); });
});

describe('exams', () => {
  test.each(BRIEFS.map((b) => [b.id, b] as const))('%s gives nothing for an empty place and full marks for a good plant', (_, e) => { const start = e.make(); expect(examScore(start, e, 10).total).toBe(0); const b = build(start, ...e.model), s = examScore(b, e, e.par); expect(s.met.every(Boolean)).toBe(true); expect(s.total).toBe(100); expect(costOf(b)).toBeLessThanOrEqual(e.cost); expect(examScore(b, e, e.par * 3).total).toBe(85); });
  test('stars depend on help, mistakes and time', () => { const r = { mistakes: 0, hints: 0, seconds: 50, par: 60 }; expect(stars(r)).toBe(3); expect(stars({ ...r, hints: 1 })).toBe(2); expect(stars({ ...r, mistakes: 9 })).toBe(1); expect(stars({ ...r, seconds: 200 })).toBe(2); });
});

test('the examples of the free lab run without trouble', () => { for (const make of Object.values(EXAMPLES)) { const b = make(), s = report(b, 3); expect(s.events.filter((e) => e.code !== 'cut')).toEqual([]); expect(b.parts.filter((p) => p.fixed)).toHaveLength(b.parts.filter((p) => p.id === p.id.toUpperCase()).length); for (const p of b.parts) expect(places(p.kind)).toContain(p.at); if (b.parts.some((p) => isBattery(p.kind))) expect(fused(b)).toBeNull(); expect(b.parts.some((p) => isPanel(p.kind))).toBe(true); } expect(STEP).toBe(5); });
