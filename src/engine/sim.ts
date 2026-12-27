import type { Battery, Board, Panel, Part } from './types';
import { BEARS, isBattery, isControl, isDevice, isPanel, keyOf, LOAD, MAX_OUT, MAX_PV, ohmsOf, pinsOf, RESERVE, SHEET, switchedOn, CAPACITY } from './parts';
import { axes, centreOf, dirOf, dot, lightAt, SIZE, tiltOf, type V3 } from './site';
import { airAt, DAY, faceLight, INSIDE, sunAt } from './sun';
import { best, cellAt, currentAt, curveOf, type Curve } from './panel';
import { Net } from './net';
import { mayRun } from './saver';

/** Minutes between two calculations */
export const STEP = 5, STEPS = DAY / STEP;
/** Litres that the pump lifts with one watt-hour, from a well 15 m deep */
export const LITRES = 10;
/** Voltage a battery has at rest. It says little about the charge until the battery is nearly empty. */
export const restVolt = (kind: Battery, q: number) => (kind === 'lead' ? 11.7 + 1.15 * q : q < 0.1 ? 12 + 9 * q : 12.9 + 0.35 * (q - 0.1) + 0.35 * Math.max(0, q - 0.93) / 0.07) - (q < 0.04 ? (0.04 - q) * 60 : 0);
/** Inner resistance. It rises when a battery is nearly full: the last part goes in slowly. */
const ohms = (kind: Battery, q: number, charging: boolean) => (kind === 'lead' ? (charging ? 0.035 + 0.016 / (1.01 - q) : 0.025) : charging ? 0.012 + 0.003 / (1.005 - q) : 0.012);
/** Voltage at which a controller holds back */
export const TARGET: Record<Battery, number> = { lead: 14.4, lithium: 14.2 };
/** Minutes of each hour for which the motor of the refrigerator runs. It has more to do in a warm room. */
const motorOf = (b: Board) => Math.round(((INSIDE[b.season] - 1) / 78) * (60 / STEP)) * STEP;
/** Energy that the devices ask for in one day, in watt-hours. The pump is left out: it takes what there is. */
export const wantOf = (b: Board) => b.parts.reduce((n, p) => { if (!isDevice(p.kind)) return n; const h = ((p.to ?? 24) - (p.from ?? 0) + 24) % 24 || (p.from === p.to ? 0 : 24); return n + LOAD[p.kind].watt * h * (p.kind === 'fridge' ? motorOf(b) / 60 : 1); }, 0);

/* ---------- light on the panels ---------- */
const shadows = new Map<string, (Float32Array | undefined)[]>();
/** For each group of cells the share of direct light that shadows leave, at one step of the day. The sun takes the same way every day, so it is worth remembering. */
function open(b: Board, p: Part, step: number): Float32Array {
  const all = b.parts.filter((x) => isPanel(x.kind)), key = [b.season, p.id, ...all.map((x) => [x.id === p.id ? '*' : '', x.kind, x.at, tiltOf(x), dirOf(x)].join())].join('|'); let l = shadows.get(key); if (!l) { if (shadows.size > 400) shadows.clear(); shadows.set(key, (l = [])); } if (l[step]) return l[step]!;
  const kind = p.kind as Panel, n = SHEET[kind].groups, out = new Float32Array(n), sun = sunAt(b.season, step * STEP), me = axes(p), c = centreOf(p.at), [w, h] = SIZE[kind]; l[step] = out; if (sun[1] <= 0 || dot(sun, me.n) <= 0) return out;
  const others = all.filter((x) => x.id !== p.id).map((x) => ({ p: x, c: centreOf(x.at), ax: axes(x) }));
  for (let k = 0; k < n; k++) { const got: number[] = []; for (const f of [0.25, 0.75]) for (let r = 0; r < 7; r++) { const x = ((k + f) / n - 0.5) * w, y = ((r + 0.5) / 7 - 0.5) * h; got.push(lightAt([0, 1, 2].map((d) => c[d] + me.u[d] * x + me.v[d] * y + me.n[d] * 0.03) as V3, sun, others)); } got.sort((x, y) => x - y); out[k] = (got[0] + got[1] + got[2]) / 3; } // The darkest cells of a group hold back all others in it.
  return out;
}
/** W/m² on each group of cells of a panel */
export function lightOn(b: Board, p: Part, t: number, snow = p.snow ?? 0): number[] {
  const m = t % DAY, day = Math.floor(t / DAY), l = faceLight(axes(p).n, b.season, b.days[day % b.days.length], m, day); if (!l.beam && !l.rest) return Array<number>(SHEET[p.kind as Panel].groups).fill(0);
  const keep = (1 - (p.dust ?? 0)) * (1 - snow); return Array.from(open(b, p, Math.floor(m / STEP)), (o) => (l.beam * o + l.rest) * keep);
}

/* ---------- the running plant ---------- */
type El = { k: 'cable' | 'fuse' | 'bat' | 'dev' | 'panel' | 'tie' | 'out' | 'pv' | 'in'; id: string; a: number; b: number; p?: Part; r: number };
interface Group { net: Net; els: El[]; g: Float64Array; i: Float64Array; v: Map<string, number> }
export interface PanelNow { light: number[]; w: number; best: number; volt: number; amp: number; cell: number }
export interface DeviceNow { on: boolean; /** Held back by the energy saver */ saved: boolean; powered: boolean; watt: number; volt: number }
export type State = 'none' | 'night' | 'charge' | 'full' | 'noBattery' | 'reversed' | 'overvolt';
export interface Now { panels: Map<string, PanelNow>; devices: Map<string, DeviceNow>; amps: Map<string, number>; bat: Map<string, { volt: number; amp: number }>; ctl: { state: State; inV: number; inA: number; outV: number; outA: number; cut: boolean }; best: number; harvest: number; used: number; loss: number; flags: Set<string> }
export interface Day { harvest: number; best: number; used: number; loss: number; litres: number; /** Minutes for which a device was switched on, and had power */ need: Map<string, number>; got: Map<string, number>; low: number; high: number; end: number; /** One number for each step: what the panels could give, what they gave, what the devices took, charge of the batteries */ line: { best: Float32Array; harvest: Float32Array; used: Float32Array; soc: Float32Array } }
export interface Event { t: number; code: string; id: string }
const newDay = (q: number): Day => ({ harvest: 0, best: 0, used: 0, loss: 0, litres: 0, need: new Map(), got: new Map(), low: q, high: q, end: q, line: { best: new Float32Array(STEPS), harvest: new Float32Array(STEPS), used: new Float32Array(STEPS), soc: new Float32Array(STEPS).fill(-1) } });
const nothing = (): Now => ({ panels: new Map(), devices: new Map(), amps: new Map(), bat: new Map(), ctl: { state: 'none', inV: 0, inA: 0, outV: 0, outA: 0, cut: false }, best: 0, harvest: 0, used: 0, loss: 0, flags: new Set() });
const OPEN = 1e-9, GOOD = 500;

export class Sim {
  /** Minutes since midnight of the first day */ t: number;
  charge = new Map<string, number>(); snow = new Map<string, number>(); blown = new Set<string>(); burnt = new Set<string>();
  now: Now = nothing(); days: Day[] = []; events: Event[] = []; /** Goes up with every step and change */ change = 0;
  private fits = new Map<string, number>(); private low = new Set<string>(); private cut = false; private groups: Group[] = []; private curves = new Map<string, Curve>(); private last = 18;
  constructor(public board: Board) { this.t = board.start; this.load(board); }

  /** Takes over a changed board and keeps the charge of the batteries. */
  load(b: Board) {
    this.board = b; this.change++; const ids = new Set(b.parts.map((p) => p.id)), keys = new Set(b.cables.map(keyOf));
    for (const p of b.parts) {
      if (isBattery(p.kind) && !this.charge.has(p.id)) this.charge.set(p.id, b.soc);
      if (isPanel(p.kind) && !this.snow.has(p.id)) this.snow.set(p.id, p.snow ?? 0);
      const fit = p.fit ?? 0; if (!this.fits.has(p.id)) { if (p.blown) this.blown.add(p.id); } else if (this.fits.get(p.id) !== fit) { this.blown.delete(p.id); if (isPanel(p.kind)) this.snow.set(p.id, p.snow ?? 0); } this.fits.set(p.id, fit);
    }
    for (const c of b.cables) { const k = keyOf(c), fit = c.fit ?? 0; if (this.fits.has(k) && this.fits.get(k) !== fit) this.burnt.delete(k); this.fits.set(k, fit); }
    for (const m of [this.charge, this.snow, this.blown, this.low]) for (const id of [...m.keys()]) if (!ids.has(id)) m.delete(id); for (const k of [...this.burnt]) if (!keys.has(k)) this.burnt.delete(k); for (const k of [...this.fits.keys()]) if (!ids.has(k) && !keys.has(k)) this.fits.delete(k);
    this.wire(); this.look();
  }
  copy(): Sim { const s = new Sim(this.board); s.t = this.t; s.charge = new Map(this.charge); s.snow = new Map(this.snow); s.blown = new Set(this.blown); s.burnt = new Set(this.burnt); s.low = new Set(this.low); s.cut = this.cut; s.days = []; s.day(); return s; }

  /** Sorts all elements into groups that are not connected with each other. Each group is calculated for itself. */
  private wire() {
    const { parts, cables } = this.board, num = new Map<string, number>(), root: number[] = []; for (const p of parts) for (const n of pinsOf(p.kind)) { num.set(`${p.id}.${n}`, root.length); root.push(root.length); }
    const find = (x: number): number => (root[x] === x ? x : (root[x] = find(root[x]))), els: El[] = [], put = (k: El['k'], id: string, a: string, b: string, p?: Part, r = 0) => { const x = num.get(a), y = num.get(b); if (x === undefined || y === undefined) return; root[find(x)] = find(y); els.push({ k, id, a: x, b: y, p, r }); };
    for (const c of cables) put('cable', keyOf(c), c.a, c.b, undefined, ohmsOf(this.board, c) + 0.002);
    for (const p of parts) { const { id, kind } = p; if (kind === 'fuse') put('fuse', id, `${id}.a`, `${id}.b`, p, 0.003); else if (isBattery(kind)) put('bat', id, `${id}.p`, `${id}.n`, p); else if (isDevice(kind)) put('dev', id, `${id}.p`, `${id}.n`, p); else if (isPanel(kind)) put('panel', id, `${id}.p`, `${id}.n`, p); }
    const c = parts.find((p) => isControl(p.kind));
    if (c) { const r = (n: string) => `${c.id}.${n}`; put('in', c.id, r('batp'), r('batn'), c); put('out', c.id, r('batp'), r('outp'), c); put('tie', c.id, r('batn'), r('outn'), c); if (find(num.get(r('pvp'))!) !== find(num.get(r('pvn'))!)) put('tie', c.id, r('pvn'), r('batn'), c); put('pv', c.id, r('pvp'), r('pvn'), c); }
    const old = new Map<string, number>(); for (const g of this.groups) for (const [k, i] of g.v) old.set(k, g.net.v[i]);
    const by = new Map<number, { at: Map<number, number>; els: El[] }>(); for (const e of els) { const k = find(e.a); let g = by.get(k); if (!g) by.set(k, (g = { at: new Map(), els: [] })); const n = (x: number) => { let i = g!.at.get(x); if (i === undefined) g!.at.set(x, (i = g!.at.size)); return i; }; g.els.push({ ...e, a: n(e.a), b: n(e.b) }); }
    const name = [...num.keys()]; this.groups = [...by.values()].map(({ at, els: l }) => { const net = new Net(at.size, l.map((e) => e.a), l.map((e) => e.b)), v = new Map([...at].map(([x, i]) => [name[x], i])); for (const [k, i] of v) net.v[i] = old.get(k) ?? 0; return { net, els: l, g: new Float64Array(l.length), i: new Float64Array(l.length), v }; });
  }
  /** Voltage between two terminals, or between a terminal and the far side of its group */
  volt(a: string, b: string): number | null { for (const g of this.groups) { const x = g.v.get(a), y = g.v.get(b); if (x !== undefined && y !== undefined) return g.net.v[x] - g.net.v[y]; } return null; }

  /** The sockets of the controller: how it behaves towards the panels and towards the battery at this moment. `e`: volts it holds, `i`: ampere it takes or gives. */
  private pv: { e?: number; i?: number } = {}; private into: { e?: number; i?: number; w?: number } = {}; private demand = new Map<string, number>();
  /** Finds the voltages of a group. Panels, batteries and devices change with the voltage, so it goes round until nothing moves any more. */
  private relax(G: Group) {
    const { net, els, g, i } = G, v = net.v, was = new Float64Array(net.n);
    for (let round = 0; round < 60; round++) {
      for (let k = 0; k < els.length; k++) {
        const e = els[k], u = v[e.a] - v[e.b]; g[k] = OPEN; i[k] = 0;
        switch (e.k) {
          case 'cable': if (!this.burnt.has(e.id)) g[k] = 1 / e.r; break;
          case 'fuse': if (!this.blown.has(e.id)) g[k] = 1 / e.r; break;
          case 'tie': g[k] = GOOD; break;
          case 'out': if (!this.cut) g[k] = GOOD; break;
          case 'bat': { const q = this.charge.get(e.id)!, kind = e.p!.kind as Battery, rest = restVolt(kind, q); g[k] = 1 / ohms(kind, q, u > rest); i[k] = rest * g[k]; break; }
          case 'dev': { const w = this.demand.get(e.id) ?? 0; if (w) { const s = LOAD[e.p!.kind as 'lamp']; g[k] = s.simple ? w / 163.84 : w / Math.max(s.min * 0.8, Math.abs(u)) ** 2; } break; }
          case 'panel': { const c = this.curves.get(e.id); if (c) { let n = 1; while (n < c.v.length - 1 && c.v[n] > u) n++; const s = (c.i[n] - c.i[n - 1]) / (c.v[n] - c.v[n - 1]); g[k] = -s; i[k] = c.i[n - 1] - s * c.v[n - 1]; } else g[k] = 1e-4; break; }
          case 'pv': if (this.pv.e !== undefined) { g[k] = GOOD; i[k] = this.pv.e * GOOD; } else i[k] = -(this.pv.i ?? 0); break;
          case 'in': if (this.into.e !== undefined) { g[k] = GOOD; i[k] = this.into.e * GOOD; } else i[k] = this.into.i ?? (this.into.w ? Math.min(MAX_OUT, this.into.w / Math.max(8, u)) : 0); break;
        }
      }
      was.set(v); net.solve(g, i); let far = 0; for (let k = 0; k < v.length; k++) { const d = Math.abs(v[k] - was[k]); if (d > far) far = d; if (round > 12) v[k] = (v[k] + was[k]) / 2; } if (far < 1e-3) return;
    }
  }
  private el = (k: El['k']) => { for (const G of this.groups) for (const e of G.els) if (e.k === k) return { G, e }; return null; };
  private flow({ G, e }: { G: Group; e: El }) { const v = G.net.v, u = v[e.a] - v[e.b]; return e.k === 'pv' ? (this.pv.e !== undefined ? (u - this.pv.e) * GOOD : (this.pv.i ?? 0)) : this.into.e !== undefined ? (this.into.e - u) * GOOD : (this.into.i ?? (this.into.w ? Math.min(MAX_OUT, this.into.w / Math.max(8, u)) : 0)); }

  /** Lets the controller do its work and returns what it is doing. */
  private control(c: Part, now: Now): void {
    const P = this.el('pv')!, B = this.el('in')!, u = (x: typeof P) => x.G.net.v[x.e.a] - x.G.net.v[x.e.b], set = (state: State) => { now.ctl.state = state; };
    const bat = B.G.els.filter((e) => e.k === 'bat'), v0 = u(B), open = u(P); now.ctl.inV = open; now.ctl.outV = v0;
    if (v0 < -1 || open < -1) return set('reversed'); if (open > MAX_PV) return set('overvolt'); if (!bat.length || v0 < 8 || v0 > 17) return set('noBattery');
    if (open < v0 + 0.4) return set('night'); const goal = TARGET[c.prof ?? 'lead'], mppt = c.kind === 'mppt'; let most = 0;
    if (mppt) { // Tries many voltages and keeps the one with the most power.
      let at = 0; const test = (e: number) => { if (e < v0 + 1 || e >= open) return; this.pv = { e }; this.relax(P.G); const w = this.flow(P) * e; if (w > most) { most = w; at = e; } };
      test(Math.min(this.last, open * 0.97)); for (let f = 0.94; f > 0.3; f -= 0.08) test(open * f); for (let d = open * 0.04; d > 0.08; d *= 0.45) { const m = at; test(m + d); test(m - d); } this.last = at || 18;
      this.pv = { e: at }; this.relax(P.G); this.into = { w: most * 0.96 }; this.relax(B.G);
    } else for (let k = 0, e = v0; k < 10; k++) { this.pv = { e: e + 0.05 }; this.relax(P.G); this.into = { i: Math.max(0, Math.min(MAX_OUT, this.flow(P))) }; this.relax(B.G); const n = u(B); if (Math.abs(n - e) < 0.004) break; e = n; }
    set('charge');
    if (u(B) > goal) { // Nearly full: only as much as the battery bears.
      this.into = { e: goal }; this.relax(B.G); const amp = Math.max(0, this.flow(B)); set('full'); if (!amp) { this.into = {}; this.relax(B.G); }
      if (!mppt) { this.pv = { i: amp }; P.G.net.v[P.e.a] += 1; this.relax(P.G); } else { let e = open; for (let k = 0; k < 14; k++) { const w = (amp * goal) / 0.96, i = w / e; this.pv = { i }; this.relax(P.G); const n = u(P); if (Math.abs(n - e) < 0.01 || n < 5) break; e = n; } }
    } else if (mppt && most * 0.96 > MAX_OUT * u(B)) this.pv = { e: this.pv.e }; // Above its limit the controller simply leaves the rest.
    now.ctl.inV = u(P); now.ctl.inA = Math.max(0, this.flow(P)); now.ctl.outV = u(B); now.ctl.outA = Math.max(0, this.flow(B));
  }

  private day(): Day { const d = Math.floor(this.t / DAY); return (this.days[d] ??= newDay(this.mean())); }
  /** Mean charge of all batteries, or 0 without one */
  mean(): number { let s = 0; for (const q of this.charge.values()) s += q; return this.charge.size ? s / this.charge.size : 0; }

  /** Works out what happens at this moment, without moving the clock. */
  look() {
    const { board: b, t } = this, now = nothing(), m = t % DAY, air = airAt(b.season, b.days[Math.floor(t / DAY) % b.days.length], m); this.curves.clear(); this.demand.clear();
    for (const p of b.parts) if (isPanel(p.kind)) {
      const light = lightOn(b, p, t, this.snow.get(p.id)), mid = light.reduce((x, y) => x + y, 0) / light.length, cell = cellAt(air, mid), top = Math.max(...light), c = top > 2 ? curveOf(p.kind, light, cell) : null; if (c) this.curves.set(p.id, c);
      const w = c ? best(c).w : 0; now.best += w; now.panels.set(p.id, { light, w: 0, best: w, volt: 0, amp: 0, cell });
    }
    const ctl = b.parts.find((p) => isControl(p.kind)), devices = b.parts.filter((p) => isDevice(p.kind)), q0 = this.mean(), saved = new Set(ctl?.save ? devices.filter((p) => !mayRun(p.kind as 'lamp', q0, now.best)).map((p) => p.id) : []), wants = new Map(devices.map((p) => [p.id, switchedOn(p, m) && !saved.has(p.id)])), high = new Set<string>();
    const motor = m % 60 < motorOf(b), bat = this.el('in')?.G.els.filter((e) => e.k === 'bat') ?? [];
    if (ctl) { const q = bat.reduce((s, e) => s + this.charge.get(e.id)!, 0) / (bat.length || 1), [lo, hi] = RESERVE[ctl.prof ?? 'lead']; if (!bat.length || q < lo) this.cut = true; else if (q >= hi || (this.fits.get('cut') ?? -1) !== 1) this.cut = false; if (bat.length && q >= lo) this.fits.set('cut', 1); }
    for (let turn = 0; turn < 12; turn++) {
      for (const p of devices) this.demand.set(p.id, wants.get(p.id) && !this.low.has(p.id) && !high.has(p.id) && (p.kind !== 'fridge' || motor) ? LOAD[p.kind as 'lamp'].watt : 0);
      this.pv = {}; this.into = {}; for (const G of this.groups) this.relax(G); if (ctl) this.control(ctl, now);
      let again = false; for (const p of devices) { const s = LOAD[p.kind as 'lamp'], u = this.volt(`${p.id}.p`, `${p.id}.n`) ?? 0; if (u > s.max && !high.has(p.id)) { high.add(p.id); again ||= !!wants.get(p.id); } if (this.low.has(p.id) ? turn === 0 && u > s.min + 0.5 : u < s.min) { if (this.low.has(p.id)) this.low.delete(p.id); else this.low.add(p.id); again ||= !!wants.get(p.id); } }
      if (again) continue;
      // A fuse is faster than a cable. So the fuses are looked at first.
      let worst = null as El | null, most = 1; for (const kind of ['fuse', 'cable'] as const) { for (const G of this.groups) for (const e of G.els) { if (e.k !== kind || (kind === 'fuse' ? this.blown : this.burnt).has(e.id)) continue; const amp = Math.abs(G.net.v[e.a] - G.net.v[e.b]) / e.r, max = kind === 'fuse' ? (e.p!.amp ?? 20) * 1.05 : this.bears(e.id); if (amp / max > most) { most = amp / max; worst = e; } } if (worst) break; }
      if (!worst) break; const w = worst; (w.k === 'fuse' ? this.blown : this.burnt).add(w.id); this.events.push({ t, code: w.k === 'fuse' ? 'blown' : 'burnt', id: w.id });
    }
    // Everything is settled: read the meters.
    now.ctl.cut = !!ctl && this.cut && bat.length > 0;
    for (const G of this.groups) for (let k = 0; k < G.els.length; k++) {
      const e = G.els[k], v = G.net.v, u = v[e.a] - v[e.b];
      if (e.k === 'cable') { const amp = this.burnt.has(e.id) ? 0 : u / e.r; now.amps.set(e.id, amp); now.loss += amp * amp * e.r; }
      else if (e.k === 'panel') { const p = now.panels.get(e.id)!, c = this.curves.get(e.id); p.volt = u; p.amp = c ? currentAt(c, u) : 0; p.w = Math.max(0, p.amp * u); now.harvest += p.w; }
      else if (e.k === 'bat') now.bat.set(e.id, { volt: u, amp: (u - restVolt(e.p!.kind as Battery, this.charge.get(e.id)!)) * G.g[k] });
      else if (e.k === 'dev') { const s = LOAD[e.p!.kind as 'lamp'], on = switchedOn(e.p!, m), powered = u >= s.min && u <= s.max && !this.low.has(e.id), held = saved.has(e.id), watt = on && powered && !held ? u * u * G.g[k] : 0; now.used += watt; now.devices.set(e.id, { on, saved: held, powered: powered && !held, watt, volt: u }); if (u < -1) now.flags.add(`reversed:${e.id}`); else if (u > s.max) now.flags.add(`tooHigh:${e.id}`); }
    }
    if (ctl) { if (now.ctl.state === 'overvolt') now.flags.add(`overvolt:${ctl.id}`); if (now.ctl.state === 'reversed') now.flags.add(`reversed:${ctl.id}`); if (now.ctl.cut) now.flags.add(`cut:${ctl.id}`); }
    for (const [id, x] of now.bat) { const kind = b.parts.find((p) => p.id === id)!.kind; if (x.volt > 15) now.flags.add(`boil:${id}`); if (kind === 'lead' && this.charge.get(id)! < 0.2) now.flags.add(`deep:${id}`); }
    for (const f of now.flags) if (!this.now.flags.has(f)) { const [code, id] = f.split(':'); this.events.push({ t, code, id }); }
    this.now = now;
  }
  private bears(key: string) { const c = this.board.cables.find((x) => keyOf(x) === key); return c ? BEARS[c.mm] : 0; }

  /** Lets five minutes pass. */
  step() {
    this.look(); const { now, board: b, t } = this, d = this.day(), h = STEP / 60, i = Math.floor((t % DAY) / STEP);
    for (const [id, x] of now.bat) { const kind = b.parts.find((p) => p.id === id)!.kind; this.charge.set(id, Math.max(0, Math.min(1, this.charge.get(id)! + (x.amp * (x.amp > 0 ? (kind === 'lead' ? 0.9 : 0.99) : 1) * h) / CAPACITY))); }
    for (const [id, x] of now.devices) if (x.on) { d.need.set(id, (d.need.get(id) ?? 0) + STEP); if (x.powered) d.got.set(id, (d.got.get(id) ?? 0) + STEP); if (b.parts.find((p) => p.id === id)!.kind === 'pump') d.litres += x.watt * h * LITRES; }
    // Snow stays on flat panels and slides from steep ones. The sun clears the rest slowly.
    const weather = b.days[Math.floor(t / DAY) % b.days.length]; for (const [id, x] of now.panels) { const p = b.parts.find((q) => q.id === id)!, tilt = tiltOf(p), old = this.snow.get(id) ?? 0, sun = x.light.reduce((q, r) => q + r, 0) / x.light.length / Math.max(0.05, 1 - old); if (weather === 'snow' && tilt < 50) this.snow.set(id, Math.min(0.95, old + h / 5)); else if (old) this.snow.set(id, Math.max(0, old - h * (tilt >= 50 ? 1 : (sun / 800) * (0.1 + tilt / 90)))); }
    d.harvest += now.harvest * h; d.best += now.best * h; d.used += now.used * h; d.loss += now.loss * h; const q = this.mean(); d.low = Math.min(d.low, q); d.high = Math.max(d.high, q); d.end = q;
    d.line.best[i] = now.best; d.line.harvest[i] = now.harvest; d.line.used[i] = now.used; d.line.soc[i] = q; this.t += STEP; this.change++;
  }
  run(until: number) { while (this.t < until) this.step(); return this; }
}
