import type { Battery, Board, Cable, Control, Device, Gauge, Kind, Panel, Part, Place } from './types';

export const PANELS: Panel[] = ['small', 'large'], CONTROLS: Control[] = ['pwm', 'mppt'], BATTERIES: Battery[] = ['lead', 'lithium'], DEVICES: Device[] = ['lamp', 'fridge', 'router', 'laptop', 'fan', 'heater', 'pump'];
export const KINDS: Kind[] = [...PANELS, ...CONTROLS, ...BATTERIES, 'fuse', ...DEVICES];
const among = <T extends Kind>(l: T[]) => (k: Kind): k is T => (l as Kind[]).includes(k);
export const isPanel = among(PANELS), isControl = among(CONTROLS), isBattery = among(BATTERIES), isDevice = among(DEVICES);

/** Data sheets of the two panels, at 1000 W/m² and 25 °C. `groups`: rows of cells that share a bypass diode. */
export const SHEET: Record<Panel, { watt: number; voc: number; isc: number; vmp: number; imp: number; cells: number; groups: number; rs: number }> = {
  small: { watt: 100, voc: 22.3, isc: 5.8, vmp: 18.3, imp: 5.46, cells: 36, groups: 2, rs: 0.16 },
  large: { watt: 200, voc: 38, isc: 6.75, vmp: 31.4, imp: 6.37, cells: 60, groups: 3, rs: 0.17 },
};
/** What a device draws, and the voltage it needs. The pump and the heater take more at a higher voltage, the others regulate themselves. */
export const LOAD: Record<Device, { watt: number; min: number; max: number; simple?: true; from: number; to: number }> = {
  lamp: { watt: 8, min: 10, max: 30, from: 18, to: 23 }, fridge: { watt: 48, min: 11.4, max: 30, from: 0, to: 24 }, router: { watt: 7, min: 10, max: 15.6, from: 0, to: 24 },
  laptop: { watt: 45, min: 11, max: 15.6, from: 14, to: 17 }, fan: { watt: 20, min: 10, max: 15.6, from: 12, to: 18 }, heater: { watt: 150, min: 9, max: 16, simple: true, from: 18, to: 21 }, pump: { watt: 60, min: 5, max: 24, simple: true, from: 0, to: 24 },
};
export const CAPACITY = 100, /** Share of the battery at which a controller switches the devices off, and on again */ RESERVE: Record<Battery, [number, number]> = { lead: [0.4, 0.55], lithium: [0.1, 0.25] };
/** Highest voltage and current that the controllers bear */ export const MAX_PV = 50, MAX_OUT = 20;
export const AMPS = [5, 10, 15, 20, 30, 40];
export const GAUGES: Gauge[] = [1.5, 4, 16], /** Current a cable can carry for hours */ BEARS: Record<Gauge, number> = { 1.5: 12, 4: 30, 16: 70 };
/** Prices in coins, only for comparing. Devices belong to the cabin and cost nothing. */
export const PRICE: Partial<Record<Kind, number>> = { small: 60, large: 100, pwm: 20, mppt: 90, lead: 120, lithium: 300, fuse: 5 }, CABLE_PRICE: Record<Gauge, number> = { 1.5: 2, 4: 5, 16: 15 };

export const pinsOf = (k: Kind): string[] => (k === 'fuse' ? ['a', 'b'] : isControl(k) ? ['pvp', 'pvn', 'batp', 'batn', 'outp', 'outn'] : ['p', 'n']);
/** Plus, minus, or neither for the ends of a fuse */
export const signOf = (ref: string): 1 | -1 | 0 => { const pin = split(ref)[1]; return /p$/.test(pin) ? 1 : /n$/.test(pin) ? -1 : 0; };
export const split = (ref: string) => ref.split('.') as [string, string];
export const partOf = (b: Board, id: string): Part | undefined => b.parts.find((p) => p.id === id);
export const pinOf = (b: Board, ref: string): Part | undefined => { const [id, pin] = split(ref), p = partOf(b, id); return p && pinsOf(p.kind).includes(pin) ? p : undefined; };
export const keyOf = (c: { a: string; b: string }) => `${c.a}|${c.b}`;
export const cableOf = (b: Board, a: string, z: string): Cable | undefined => b.cables.find((c) => (c.a === a && c.b === z) || (c.a === z && c.b === a));
export const places = (k: Kind): Place[] => (isPanel(k) ? ['Y2', 'Y3', 'R1', 'R2', 'Y4', 'Y1'] : isControl(k) ? ['C'] : isBattery(k) ? ['B1', 'B2'] : k === 'fuse' ? ['F1', 'F2', 'F3', 'F4'] : [k]);
export const onRoof = (p: Part) => p.at === 'R1' || p.at === 'R2';

/* ---------- lengths ---------- */
type Zone = 'yard' | 'roof' | 'wall' | 'cabin' | 'well';
export const zoneOf = (at: Place): Zone => (/^Y/.test(at) ? 'yard' : /^R/.test(at) ? 'roof' : /^[BCF]\d?$/.test(at) ? 'wall' : at === 'pump' ? 'well' : 'cabin');
const FAR: Record<string, number> = { yardyard: 2, roofroof: 2, wallwall: 1, cabincabin: 2, roofyard: 12, wallyard: 10, cabinyard: 14, wellyard: 10, roofwall: 8, cabinroof: 6, roofwell: 16, cabinwall: 8, wallwell: 12, cabinwell: 14 };
/** Length of a cable in metres */
export const lengthOf = (b: Board, c: Cable) => { const z = [c.a, c.b].map((r) => { const p = partOf(b, split(r)[0]); return p ? zoneOf(p.at) : 'wall'; }).sort(); return FAR[z.join('')] ?? 1; };
/** Resistance in ohms. Copper: 0.0175 ohms for a metre of one square millimetre. */
export const ohmsOf = (b: Board, c: Cable) => (0.0175 * lengthOf(b, c)) / c.mm;

export const costOf = (b: Board) => b.parts.reduce((n, p) => n + (p.fixed ? 0 : (PRICE[p.kind] ?? 0)), 0) + b.cables.reduce((n, c) => n + CABLE_PRICE[c.mm], 0);
/** Whether a device is switched on at this minute of the day */
export function switchedOn(p: Part, minute: number): boolean { const h = minute / 60, from = p.from ?? 0, to = p.to ?? 24; return from === to ? false : from < to ? h >= from && h < to : h >= from || h < to; }
