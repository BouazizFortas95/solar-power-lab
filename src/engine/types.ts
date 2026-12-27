export type Panel = 'small' | 'large';
export type Control = 'pwm' | 'mppt';
export type Battery = 'lead' | 'lithium';
export type Device = 'lamp' | 'fridge' | 'router' | 'laptop' | 'fan' | 'heater' | 'pump';
export type Kind = Panel | Control | Battery | 'fuse' | Device;
/** Stands on the terrace, places on the roof, on the wall and in front of it. Every device has a place of its own. */
export type Place = 'Y1' | 'Y2' | 'Y3' | 'Y4' | 'R1' | 'R2' | 'C' | 'B1' | 'B2' | 'F1' | 'F2' | 'F3' | 'F4' | Device;
/** Cross-section of a cable in square millimetres */
export type Gauge = 1.5 | 4 | 16;
export type Season = 'summer' | 'spring' | 'winter';
export type Weather = 'sunny' | 'mixed' | 'grey' | 'snow';

export interface Part {
  id: string; kind: Kind; at: Place;
  /** Belongs to the task and cannot be taken away. */ fixed?: true;
  /** Panels: degrees from lying flat, and from south (west is positive). */ tilt?: number; dir?: number;
  /** Panels: share of the light that dust or snow keeps away. */ dust?: number; snow?: number;
  /** Fuses: ampere. `blown` is how the board begins. */ amp?: number; blown?: true;
  /** Devices: hours of the day between which they are switched on. Equal numbers mean never, 0 to 24 always. */ from?: number; to?: number;
  /** Controllers: the kind of battery they are set for, and whether the energy saver is on. */ prof?: Battery; save?: boolean;
  /** Goes up when a fuse is replaced or a panel is cleaned, so that a running simulation notices. */ fit?: number;
}
/** A single wire between two terminals, written as "part.terminal". The ends are in alphabetical order. */
export interface Cable { a: string; b: string; mm: Gauge; fit?: number }
export interface Board {
  parts: Part[]; cables: Cable[]; season: Season;
  /** The weather day by day. After the last day it begins again. */ days: Weather[];
  /** Charge of the batteries in the first morning, from 0 to 1 */ soc: number;
  /** Minute of the first day at which the clock begins */ start: number;
}

export type Params = Record<string, string | number>;
export type Action =
  | { t: 'add'; kind: Kind; id?: string; at?: Place }
  | { t: 'remove' | 'clean' | 'renew'; id: string }
  | { t: 'move'; id: string; at: Place }
  | { t: 'wire'; a: string; b: string; mm?: Gauge }
  | { t: 'cut'; a: string; b: string }
  | { t: 'gauge'; a: string; b: string; mm: Gauge }
  | { t: 'swap'; id: string; kind: Kind }
  | { t: 'set'; id: string; key: 'tilt' | 'dir' | 'amp' | 'from' | 'to'; v: number }
  | { t: 'prof'; id: string; prof: Battery }
  | { t: 'save'; id: string; v: boolean }
  | { t: 'sky'; season: Season; days: Weather[] };
export interface Result { ok: boolean; board: Board; code: string; p: Params }
