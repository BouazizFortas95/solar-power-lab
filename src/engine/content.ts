import type { Action, Board, Gauge, Kind, Part, Place } from './types';
import { KINDS } from './parts';
import { emptyBoard, fresh } from './board';
import type { Check, Course, Goal, Need, Plan } from './goals';

/* ---------- short names for writing boards ---------- */
type Put = [id: string, kind: Kind, at: Place, more?: Partial<Part>];
/** A board with fixed parts and cables such as "s.p-c.pvp@1.5" */
const board = (more: Partial<Board>, parts: Put[], net = ''): Board => ({ ...emptyBoard(more), parts: parts.map(([id, kind, at, x]) => ({ ...fresh(id, kind, at), fixed: true as const, ...x })), cables: net.split(' ').filter(Boolean).map((l) => { const [w, mm] = l.split('@'), [a, b] = w.split('-').sort(); return { a, b, mm: (Number(mm) || 4) as Gauge }; }) });
const loose = { fixed: undefined }, south = { tilt: 35 };
const L: Put = ['L', 'lamp', 'lamp'], K: Put = ['K', 'fridge', 'fridge'], R: Put = ['R', 'router', 'router'], P: Put = ['P', 'laptop', 'laptop'], H: Put = ['H', 'heater', 'heater'], W: Put = ['W', 'pump', 'pump'];
/** Cables from the controller to devices */
const feed = (ids: string) => ids.split('').map((d) => `c.outp-${d}.p c.outn-${d}.n`).join(' ');
/** Battery, fuse and controller */
const HEART = 'b.p-f.a f.b-c.batp b.n-c.batn', SUN = 's.p-c.pvp s.n-c.pvn', SUN2 = 't.p-c.pvp t.n-c.pvn', ROW = 's.p-c.pvp s.n-t.p t.n-c.pvn';
const heart = (ctl: Kind = 'pwm', bat: Kind = 'lead', amp = 20): Put[] => [['c', ctl, 'C'], ['b', bat, 'B1'], ['f', 'fuse', 'F1', { amp }]];

/* ---------- short names for steps and checks ---------- */
const step = (parts: string, net: string, off = ''): Goal => ({ g: 'build', parts: parts.split(' ').filter(Boolean), net: net.split(' ').filter(Boolean), off: off.split(' ').filter(Boolean) });
const run = (x: Omit<Extract<Goal, { g: 'run' }>, 'g'>): Goal => ({ g: 'run', ...x });
const check = (id: string, days: number, ...needs: Need[]): Check => ({ id, days, needs });
const tune = (c: Check, ...l: Action[]): Goal => ({ g: 'tune', check: c, do: l });
const set = (id: string, key: 'tilt' | 'dir' | 'amp' | 'from' | 'to', v: number): Action => ({ t: 'set', id, key, v });
const wire = (l: string): Action[] => l.split(' ').map((x) => { const [w, mm] = x.split('@'), [a, b] = w.split('-'); return { t: 'wire', a, b, mm: (Number(mm) || 4) as Gauge }; });
const cut = (l: string): Action[] => l.split(' ').map((x) => { const [a, b] = x.split('-'); return { t: 'cut', a, b }; });
const gauge = (l: string, mm: Gauge): Action[] => l.split(' ').map((x) => { const [a, b] = x.split('-'); return { t: 'gauge', a, b, mm }; });
const powered = (id: string, h?: number): Need => ({ n: 'powered', id, ...(h ? { h } : {}) }), safe: Need = { n: 'safe' }, fuse: Need = { n: 'fused' };
const at = (n: 'water' | 'harvest' | 'plan' | 'charge' | 'low' | 'loss', v: number): Need => ({ n, v });

/* ---------- missions ---------- */
export interface Mission extends Course { id: string; par: number; start: () => Board; /** Kinds in the parts box. Empty: none are needed. */ kit: Kind[] }
const mission = (id: string, par: number, start: () => Board, kit: Kind[], plan: Plan, steps: Goal[], c: Check): Mission => ({ id, par, start, kit, plan, steps, check: c });
const turned = check('turned', 1, at('water', 3000)), sunny = check('tree', 1, at('harvest', 1100), safe), short = check('pumpway', 1, at('loss', 0.07)), long = check('long', 1, at('loss', 0.045), at('harvest', 1000), safe); // Without panels nothing is lost either, so the harvest counts as well.
const lampday = check('lampday', 1, at('plan', 1100)), diet = check('diet', 1, at('plan', 750), powered('P', 4)), watts = check('watts', 1, at('harvest', 900));
const own = check('own', 3, powered('K', 24), powered('L', 5), powered('R', 24), at('low', 0.3), fuse, safe);
export const MISSIONS: Mission[] = [
  mission('sun', 60, () => board({ start: 480 }, [W]), ['small'], { s: ['small', 'Y3'] },
    [step('s', ''), step('', 's.p-W.p'), step('', 's.n-W.n'), run({ water: 1000 })], check('sun', 1, at('water', 2000), safe)),
  mission('turn', 90, () => board({ season: 'winter', start: 480 }, [W, ['s', 'small', 'Y3', { tilt: 35, dir: -90 }]], 's.p-W.p s.n-W.n'), [], {},
    [tune(check('south', 1, at('water', 2300)), set('s', 'dir', 0)), tune(turned, set('s', 'tilt', 60)), run({ water: 2000 })], turned),
  mission('night', 120, () => board({ start: 600, soc: 0.5 }, [['s', 'small', 'Y3', south], ['b', 'lead', 'B1'], ['f', 'fuse', 'F1', { amp: 20 }], L], 'b.p-f.a'), ['pwm'], { c: ['pwm', 'C'] },
    [step('c', 'f.b-c.batp b.n-c.batn'), step('', SUN), step('', feed('L')), run({ hour: 19, lit: 'L' })], check('night', 1, powered('L', 1), at('charge', 0.5), safe)),
  mission('fuse', 120, () => board({ season: 'winter', start: 840, soc: 0.8 }, [['s', 'large', 'Y3', { tilt: 60 }], ['c', 'mppt', 'C'], ['b', 'lead', 'B1'], K, L, H], `b.p-c.batp b.n-c.batn ${SUN} ${feed('KLH')}`), ['fuse'], { f: ['fuse', 'F1'] },
    [step('f', 'b.p-f.a f.b-c.batp', 'b.p-c.batp'), tune(check('strong', 1, fuse, safe), set('f', 'amp', 20)), run({ hour: 18.5, lit: 'H' })], check('fuse', 1, fuse, safe, powered('H', 1))),
  mission('budget', 180, () => board({ season: 'spring', start: 480, soc: 0.6 }, [['s', 'small', 'Y3', south], ...heart(), K, R, ['L', 'lamp', 'lamp', { from: 0, to: 24 }], ['P', 'laptop', 'laptop', { from: 8, to: 20 }]], `${HEART} ${SUN} ${feed('KRLP')}`), ['small'], { t: ['small', 'Y4'] },
    [tune(lampday, set('L', 'from', 18), set('L', 'to', 23)), tune(diet, set('P', 'from', 13), set('P', 'to', 17)), step('t', SUN2), run({ hour: 22, lit: 'L' })], check('budget', 1, powered('L', 5), powered('P', 4), powered('K', 24), powered('R', 24), at('charge', 0.6), safe)),
  mission('tree', 150, () => board({ start: 540, soc: 0.45 }, [['s', 'small', 'Y1', south], ['t', 'small', 'Y2', south], ...heart(), K, R, P], `${HEART} ${ROW} ${feed('KRP')}`), [], {},
    [step('', 's.n-c.pvn t.p-c.pvp', 's.n-t.p'), tune(sunny, { t: 'move', id: 's', at: 'Y4' }, { t: 'move', id: 't', at: 'Y3' }), run({ hour: 16 })], sunny),
  mission('far', 150, () => board({ start: 540, soc: 0.6 }, [['s', 'small', 'Y3', south], ['t', 'small', 'Y4', south], ...heart('mppt'), ['W', 'pump', 'pump', { from: 9, to: 17 }]], `${HEART} s.p-c.pvp@1.5 s.n-c.pvn@1.5 t.p-c.pvp@1.5 t.n-c.pvn@1.5 c.outp-W.p@1.5 c.outn-W.n@1.5`), [], {},
    [tune(short, ...gauge('c.outp-W.p c.outn-W.n', 16)), tune(long, ...cut('s.n-c.pvn t.p-c.pvp'), ...wire('s.n-t.p')), run({ hour: 15, lit: 'W' })], long),
  mission('watts', 90, () => board({ season: 'spring', start: 540, soc: 0.45 }, [['s', 'large', 'Y3', { tilt: 10 }], ...heart(), K, R, P, L].map((x) => (x[0] === 'c' ? ['c', 'pwm', 'C', loose] : x) as Put), `${HEART} ${SUN} ${feed('KRPL')}`), ['mppt'], {},
    [tune(watts, { t: 'swap', id: 'c', kind: 'mppt' }), tune(check('more', 1, at('harvest', 1150)), set('s', 'tilt', 35)), run({ hour: 16, soc: 0.7 })], check('more', 1, at('harvest', 1150), safe)),
  mission('grey', 180, () => board({ season: 'winter', start: 480, soc: 0.9, days: ['grey', 'grey', 'grey', 'sunny'] }, [['s', 'large', 'Y4', { tilt: 60 }], ...heart('mppt'), K, L, R], `${HEART} ${SUN} ${feed('KLR')}`), ['lead', 'fuse', 'large'], { d: ['lead', 'B2'], g: ['fuse', 'F2'], t: ['large', 'Y3'] },
    [step('d g', 'd.p-g.a g.b-c.batp d.n-c.batn'), step('t', SUN2), run({ day: 2, hour: 20, lit: 'L' })], check('grey', 3, powered('K', 24), powered('L', 5), powered('R', 24), at('low', 0.7), fuse, safe)),
  mission('own', 300, () => board({ season: 'winter', start: 480, soc: 0.7, days: ['grey', 'snow', 'sunny'] }, [K, L, R]), ['small', 'large', 'pwm', 'mppt', 'lead', 'lithium', 'fuse'], { b: ['lithium', 'B1'], f: ['fuse', 'F1'], c: ['mppt', 'C'], s: ['large', 'Y3'], t: ['large', 'Y4'] },
    [step('b f c', HEART), step('s t', `${SUN} ${SUN2}`), step('', feed('KLR')), tune(own, set('f', 'amp', 20), { t: 'prof', id: 'c', prof: 'lithium' }, set('s', 'tilt', 60), set('t', 'tilt', 60)), run({ day: 2, hour: 12 })], own),
];

/* ---------- repairs ---------- */
export interface Fault { id: string; par: number; make: () => Board; checks: Check[]; /** What puts it right, for tests */ cure: Action[] }
const free = (b: Board): Board => ({ ...b, parts: b.parts.map((p) => ({ ...p, ...(['K', 'L', 'R', 'P', 'F', 'H', 'W'].includes(p.id) ? {} : loose) })) });
const fault = (id: string, par: number, make: () => Board, checks: Check[], ...cure: Action[]): Fault => ({ id, par, make: () => free(make()), checks, cure });
export const FAULTS: Fault[] = [
  fault('swapped', 90, () => board({ start: 540, soc: 0.6 }, [['s', 'large', 'Y3', south], ...heart(), K, L], `${HEART} s.n-c.pvp s.p-c.pvn ${feed('KL')}`), [check('charges', 1, at('charge', 0.6)), check('allsafe', 1, safe)], ...cut('s.n-c.pvp s.p-c.pvn'), ...wire(SUN)),
  fault('dust', 60, () => board({ start: 540, soc: 0.6 }, [['s', 'large', 'Y3', { tilt: 25, dust: 0.65 }], ...heart(), K, L, R], `${HEART} ${SUN} ${feed('KLR')}`), [check('devices', 2, powered('K', 24), powered('L', 5), powered('R', 24)), check('charges', 2, at('charge', 0.5))], { t: 'clean', id: 's' }),
  fault('six', 90, () => board({ season: 'winter', start: 960, soc: 0.8 }, [['s', 'large', 'Y3', { tilt: 60 }], ...heart('mppt', 'lead', 10), K, L, ['H', 'heater', 'heater', { from: 18, to: 20 }]], `${HEART} ${SUN} ${feed('KLH')}`), [check('devices', 1, powered('K', 24), powered('L', 5), powered('H', 2)), check('allfused', 1, fuse, safe)], set('f', 'amp', 20)),
  fault('hot', 120, () => board({ season: 'winter', start: 960, soc: 0.8 }, [['s', 'large', 'Y3', { tilt: 60 }], ...heart('mppt', 'lead', 40), L, R, ['P', 'laptop', 'laptop', { from: 17, to: 20 }], ['H', 'heater', 'heater', { from: 18, to: 20 }]], `b.p-f.a@1.5 f.b-c.batp@1.5 b.n-c.batn@1.5 ${SUN} ${feed('LRPH')}`), [check('devices', 1, powered('L', 5), powered('R', 24), powered('P', 3), powered('H', 2)), check('allfused', 1, fuse, safe)], ...gauge('b.p-f.a f.b-c.batp b.n-c.batn', 4), set('f', 'amp', 20)),
  fault('empty', 120, () => board({ season: 'winter', start: 540, soc: 0.5, days: ['grey', 'snow', 'grey'] }, [['s', 'small', 'Y3', { tilt: 60 }], ...heart(), ['g', 'fuse', 'F2', { amp: 15 }], K, L], `${HEART} ${SUN} ${feed('L')} b.p-g.a g.b-K.p b.n-K.n`), [check('reserve', 3, at('low', 0.38)), check('allsafe', 3, safe)], ...cut('g.b-K.p b.n-K.n'), ...wire('c.outp-K.p c.outn-K.n')),
  fault('row', 150, () => board({ start: 540, soc: 0.7 }, [['s', 'large', 'Y3', south], ['c', 'mppt', 'C'], ['b', 'lead', 'B1'], ['d', 'lead', 'B2'], ['f', 'fuse', 'F1', { amp: 20 }], ['g', 'fuse', 'F2', { amp: 20 }], K, L, R], `b.p-f.a f.b-c.batp b.n-d.p d.n-c.batn ${SUN} ${feed('KLR')}`), [check('devices', 1, powered('K', 24), powered('L', 5), powered('R', 24)), check('charges', 1, at('charge', 0.7)), check('allfused', 1, fuse, safe)], ...cut('b.n-d.p'), ...wire('b.n-c.batn d.p-g.a g.b-c.batp')),
  fault('lithium', 90, () => board({ season: 'winter', start: 960, soc: 0.62, days: ['grey', 'sunny'] }, [['s', 'large', 'Y3', { tilt: 60 }], ...heart('mppt', 'lithium'), K, L, R], `${HEART} ${SUN} ${feed('KLR')}`), [check('devices', 2, powered('K', 24), powered('L', 5), powered('R', 24)), check('allsafe', 2, safe)], { t: 'prof', id: 'c', prof: 'lithium' }),
  fault('snow', 90, () => board({ season: 'winter', start: 540, soc: 0.45, days: ['snow', 'snow', 'grey'] }, [['s', 'large', 'Y3', { tilt: 10, snow: 0.95 }], ['t', 'large', 'Y4', { tilt: 10, snow: 0.95 }], ...heart('mppt', 'lithium'), L, R].map((x) => (x[0] === 'c' ? ['c', 'mppt', 'C', { prof: 'lithium' }] : x) as Put), `${HEART} ${SUN} ${SUN2} ${feed('LR')}`), [check('devices', 3, powered('L', 5), powered('R', 24)), check('winter', 3, at('charge', 0.4))], { t: 'clean', id: 's' }, { t: 'clean', id: 't' }, set('s', 'tilt', 60), set('t', 'tilt', 60)),
  fault('thin', 90, () => board({ season: 'winter', start: 960, soc: 0.6 }, [['s', 'large', 'Y3', { tilt: 60 }], ...heart('mppt'), K, L, R], `${HEART} ${SUN} ${feed('LR')} c.outp-K.p@1.5 c.outn-K.n@1.5`), [check('devices', 1, powered('K', 24), powered('L', 5), powered('R', 24)), check('allfused', 1, fuse, safe)], ...gauge('c.outp-K.p c.outn-K.n', 4)),
  fault('cold', 120, () => board({ season: 'winter', start: 450, soc: 0.6 }, [['s', 'small', 'Y2', { tilt: 60 }], ['t', 'small', 'Y3', { tilt: 60 }], ['u', 'small', 'Y4', { tilt: 60 }], ...heart('mppt'), K, L, R], `${HEART} s.p-c.pvp s.n-t.p t.n-u.p u.n-c.pvn ${feed('KLR')}`), [check('charges', 1, at('charge', 0.6)), check('allsafe', 1, safe)], ...cut('t.n-u.p u.n-c.pvn'), ...wire('t.n-c.pvn')),
];

/* ---------- exams ---------- */
export interface Brief { id: string; par: number; make: () => Board; checks: Check[]; /** Price of a good solution, in coins */ cost: number; /** A solution that meets everything, for tests */ model: Action[] }
const put = (id: string, kind: Kind, place: Place, ...more: Action[]): Action[] => [{ t: 'add', kind, id, at: place }, ...more];
const panel = (id: string, kind: Kind, place: Place, tilt: number) => put(id, kind, place, set(id, 'tilt', tilt));
const core = (ctl: Kind, bat: Kind, amp: number) => [...put('b', bat, 'B1'), ...put('f', 'fuse', 'F1', set('f', 'amp', amp)), ...put('c', ctl, 'C', ...(bat === 'lithium' ? [{ t: 'prof', id: 'c', prof: 'lithium' } as Action] : [])), ...wire(HEART)];
export const BRIEFS: Brief[] = [
  { id: 'weekend', par: 420, cost: 340, make: () => board({ start: 480, soc: 0.7, days: ['sunny', 'mixed'] }, [K, L, R, P]), checks: [check('light', 2, powered('L', 5), powered('R', 24)), check('cool', 2, powered('K', 24)), check('work', 2, powered('P', 3)), check('half', 2, at('low', 0.5), at('charge', 0.6)), check('allfused', 2, fuse, safe)],
    model: [...core('pwm', 'lead', 20), ...panel('s', 'small', 'Y3', 20), ...panel('t', 'small', 'Y4', 20), ...wire(`${SUN} ${SUN2} ${feed('KLRP')}`)] },
  { id: 'well', par: 420, cost: 390, make: () => board({ season: 'spring', start: 480, soc: 0.6 }, [['W', 'pump', 'pump', { from: 9, to: 15 }], L, R]), checks: [check('water', 1, at('water', 3500)), check('light', 1, powered('L', 5), powered('R', 24)), check('half', 1, at('low', 0.5), at('charge', 0.6)), check('cables', 1, at('loss', 0.03)), check('allfused', 1, fuse, safe)],
    model: [...core('mppt', 'lead', 20), ...panel('s', 'large', 'Y3', 35), ...wire(`${SUN} ${feed('LR')} c.outp-W.p@16 c.outn-W.n@16`)] },
  { id: 'year', par: 600, cost: 670, make: () => board({ season: 'winter', start: 480, soc: 0.8, days: ['sunny', 'grey', 'snow', 'grey'] }, [K, L, R, P]), checks: [check('winter4', 4, powered('K', 24), powered('L', 5), powered('R', 24), powered('P', 2)), check('reserve2', 4, at('low', 0.25)), { ...check('summer', 2, powered('K', 24), powered('L', 5), powered('R', 24), powered('P', 2), at('charge', 0.8)), season: 'summer', sky: ['sunny', 'mixed'] }, check('allfused', 4, fuse, safe)],
    model: [...core('mppt', 'lithium', 20), ...panel('s', 'large', 'Y3', 60), ...panel('t', 'large', 'Y4', 60), set('P', 'from', 14), set('P', 'to', 16), ...wire(`${SUN} ${SUN2} ${feed('KLRP')}`)] },
];

/* ---------- free lab ---------- */
export const EXAMPLES: Record<'cabin' | 'big' | 'pump', () => Board> = {
  cabin: () => free(board({ start: 480, soc: 0.6, days: ['sunny', 'mixed', 'grey'] }, [['s', 'small', 'Y3', south], ['t', 'small', 'Y4', south], ...heart(), K, L, R], `${HEART} ${SUN} ${SUN2} ${feed('KLR')}`)),
  big: () => { const b = free(board({ season: 'winter', start: 480, soc: 0.8, days: ['sunny', 'grey', 'snow'] }, [['s', 'large', 'Y3', { tilt: 60 }], ['t', 'large', 'Y4', { tilt: 60 }], ['c', 'mppt', 'C', { prof: 'lithium' }], ['b', 'lithium', 'B1'], ['f', 'fuse', 'F1', { amp: 30 }], K, L, R, P, ['H', 'heater', 'heater', { from: 19, to: 20 }]], `${HEART} ${SUN} ${SUN2} ${feed('KLRPH')}`)); return b; },
  pump: () => free(board({ start: 480 }, [['s', 'small', 'Y3', { tilt: 15 }], W], 's.p-W.p s.n-W.n')),
};
/** Tier 0 watches the sun go down here. The clock stops at nightfall, while the lamp is on. */
export const NIGHTFALL = 1215;
export const evening = (): Board => ({ ...EXAMPLES.cabin(), start: 990, soc: 0.9, days: ['sunny'] });
export const ALL: Kind[] = KINDS;
