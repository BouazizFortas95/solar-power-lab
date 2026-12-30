import type { Action, Kind, Season } from './types';
import { isBattery, isPanel, KINDS } from './parts';
import { BRIEFS, FAULTS, MISSIONS } from './content';

/**
 * The learning ladder. It holds no lessons of its own: every tier is a choice from the missions, repairs and exams in
 * content.ts. Every job starts from its own board, so any tier can be opened first.
 */
export type Tier = 0 | 1 | 2 | 3 | 4 | 5;
export const TIERS: Tier[] = [0, 1, 2, 3, 4, 5];
export interface Play { mode: 'mission' | 'fault' | 'exam' | 'lab'; ref: string }
const jobs = (mode: Play['mode'], ...refs: string[]): Play[] => refs.map((ref) => ({ mode, ref }));
/** What can be started in each tier. Tier 0 has its own small tasks, see LOOK. */
export const TIER_PLAY: Record<Tier, Play[]> = {
  0: [],
  1: jobs('mission', 'sun', 'turn'),
  2: [...jobs('mission', 'night', 'fuse'), ...jobs('fault', 'swapped', 'dust', 'six')],
  3: [...jobs('mission', 'budget', 'tree'), ...jobs('fault', 'empty')],
  4: [...jobs('mission', 'far', 'watts'), ...jobs('fault', 'thin', 'hot', 'cold')],
  5: [...jobs('mission', 'grey', 'own'), ...jobs('fault', 'row', 'lithium', 'snow'), ...jobs('exam', ...BRIEFS.map((b) => b.id)), ...jobs('lab', '')],
};
/** Tiers below 5 only explain: no clock, no counted mistakes, and "Show me" comes after a hint. The original modes have no tier. */
export const guided = (t: Tier | null) => t !== null && t < 5;

/* ---------- what each tier shows ---------- */
/** Tier in which a part of the panel first appears. `meters`: volts, amperes and the battery. `heat`: temperature and light of a panel. */
const TOOL_FROM = { meters: 2, amp: 2, clean: 2, hours: 3, move: 3, energy: 3, gauge: 4, swap: 4, heat: 4, prof: 5, saver: 5 } as const;
export type Tool = keyof typeof TOOL_FROM;
/** `strict` is off once the player has asked for everything. */
export interface Rules { tier: Tier | null; strict: boolean }
export const offers = (r: Rules, x: Tool) => !r.strict || r.tier === null || TOOL_FROM[x] <= r.tier;
/** The part of the panel with which a change is made. Placing, wiring, tilting and turning are there from the beginning. */
export const toolOf = (a: Action): Tool | undefined => (a.t === 'set' ? (a.key === 'amp' ? 'amp' : a.key === 'from' || a.key === 'to' ? 'hours' : undefined) : a.t in TOOL_FROM ? (a.t as Tool) : undefined);

/* ---------- cards for new things ---------- */
/** Things that introduce themselves once, at the step that first needs them: parts from the box, and ideas. */
export const IDEAS = ['wire', 'clock', 'aim', 'amp', 'hours', 'side', 'row', 'shade', 'mm', 'pair', 'prof'] as const;
export type Idea = (typeof IDEAS)[number];
export type Card = 'small' | 'large' | 'pwm' | 'mppt' | 'lead' | 'lithium' | 'fuse' | Idea;
export const CARDS: Card[] = ['small', 'large', 'pwm', 'mppt', 'lead', 'lithium', 'fuse', ...IDEAS];
export const isKind = (c: Card): c is Card & Kind => (KINDS as string[]).includes(c);
const MEET: Record<string, Record<number, Card[]>> = {
  sun: { 0: ['small'], 1: ['wire'], 3: ['clock'] }, turn: { 0: ['aim'] },
  night: { 0: ['lead', 'pwm'] }, fuse: { 0: ['fuse'], 1: ['amp'] },
  budget: { 0: ['hours'], 2: ['side'] }, tree: { 0: ['row'], 1: ['shade'] },
  far: { 0: ['mm'] }, watts: { 0: ['large', 'mppt'] },
  grey: { 0: ['pair'] }, own: { 0: ['lithium'], 3: ['prof'] },
};
const refsOf = (t: Tier) => TIER_PLAY[t].filter((p) => p.mode === 'mission').map((p) => p.ref);
export const newCards = (t: Tier): Card[] => refsOf(t).flatMap((r) => Object.values(MEET[r]).flat());
export const cardsFor = (p: Play, step: number): Card[] => (p.mode === 'mission' ? (MEET[p.ref]?.[step] ?? []) : []);
/** Kinds in the parts box of a repair: those the ladder has introduced by then. A repair never needs a new part, so nothing is missing. */
export const kindsUpTo = (t: Tier): Kind[] => { const l = TIERS.filter((x) => x <= t).flatMap(newCards); return KINDS.filter((k) => (l as string[]).includes(k)); };

/* ---------- explanations ---------- */
/** The subjects of the academy, in the order of its texts. */
export const TOPICS = ['sun', 'watts', 'panel', 'tilt', 'rows', 'shade', 'controller', 'mppt', 'battery', 'depth', 'fuses', 'budget'] as const;
export type Topic = (typeof TOPICS)[number];
export const TIER_TOPICS: Record<Tier, Topic[]> = { 0: ['tilt', 'battery'], 1: ['sun', 'panel', 'tilt'], 2: ['controller', 'battery', 'fuses'], 3: ['watts', 'rows', 'shade'], 4: ['fuses', 'mppt', 'rows'], 5: ['depth', 'budget', 'battery'] };
/** The subject that belongs to a step, for reading more. Repairs have none, because its name would give the fault away. */
const READ: Record<string, [step: number, Topic][]> = {
  sun: [[0, 'panel'], [3, 'sun']], turn: [[0, 'tilt']], night: [[0, 'controller'], [3, 'battery']], fuse: [[0, 'fuses']], budget: [[0, 'watts'], [2, 'rows'], [3, 'battery']],
  tree: [[0, 'rows'], [1, 'shade']], far: [[0, 'fuses'], [1, 'rows']], watts: [[0, 'mppt'], [1, 'tilt']], grey: [[0, 'budget']], own: [[0, 'depth'], [1, 'mppt'], [3, 'depth']],
};
export const topicFor = (p: Play, step: number): Topic | undefined => (p.mode === 'mission' ? READ[p.ref]?.filter(([i]) => i <= step).at(-1)?.[1] : undefined);

/** One question after each mission. Answers in the order they are shown. */
export const QUESTIONS: Record<string, { options: string[]; right: string }> = {
  sun: { options: ['same', 'slower', 'stops'], right: 'slower' }, turn: { options: ['flatter', 'steeper', 'same'], right: 'flatter' }, night: { options: ['charges', 'nothing', 'off'], right: 'off' }, fuse: { options: ['fine', 'cable', 'weak'], right: 'cable' },
  budget: { options: ['small', 'sum', 'times'], right: 'times' }, tree: { options: ['full', 'half', 'none'], right: 'full' }, far: { options: ['same', 'quarter', 'half'], right: 'quarter' }, watts: { options: ['double', 'less', 'some'], right: 'some' },
  grey: { options: ['twelve', 'double', 'half'], right: 'twelve' }, own: { options: ['slides', 'stays', 'melts'], right: 'stays' },
};

/* ---------- tier 0: a first look ---------- */
/** What the player sees or says at the moment. `wh`: energy of the day on the drawing board. */
export type Seen = { tool: 'path'; season: Season; wh: number } | { tool: 'sort'; right: number } | { tool: 'watch'; said: string };
export type Job = 'gives' | 'keeps' | 'uses';
export const JOBS: Job[] = ['gives', 'keeps', 'uses'];
/** Parts to sort by what they do with energy. */
export const ROUNDS: Kind[] = ['fridge', 'small', 'lead', 'pump', 'lamp'];
export const jobOf = (k: Kind): Job => (isPanel(k) ? 'gives' : isBattery(k) ? 'keeps' : 'uses');
export const ENOUGH = 4;
export const WATCH = { options: ['panel', 'battery', 'fuse'], right: 'battery' };
/** The drawing board at the beginning of a task, and the energy of a day that solves it. */
export const AIMS: Record<'winter' | 'summer', { season: Season; tilt: number; dir: number; wh: number }> = { winter: { season: 'winter', tilt: 10, dir: -90, wh: 480 }, summer: { season: 'summer', tilt: 60, dir: 0, wh: 730 } };
const aimed = (id: 'winter' | 'summer') => (s: Seen) => s.tool === 'path' && s.season === AIMS[id].season && s.wh >= AIMS[id].wh;
/** Small tasks without a clock and without mistakes. The first two are done as soon as the day gives enough. */
export const LOOK: { id: string; tool: Seen['tool']; ok: (s: Seen) => boolean }[] = [
  { id: 'winter', tool: 'path', ok: aimed('winter') }, { id: 'summer', tool: 'path', ok: aimed('summer') },
  { id: 'sort', tool: 'sort', ok: (s) => s.tool === 'sort' && s.right >= ENOUGH }, { id: 'watch', tool: 'watch', ok: (s) => s.tool === 'watch' && s.said === WATCH.right },
];

/* ---------- progress ---------- */
export const PASS = 60;
type Best = Record<string, number>;
/** How much of a tier is done. It is read from the results of the jobs themselves, so work from the original lists counts too. One exam is enough for tier 5. */
export function progress(t: Tier, best: Best, look: string[]): { n: number; of: number } {
  if (t === 0) return { n: LOOK.filter((l) => look.includes(l.id)).length, of: LOOK.length };
  const plain = TIER_PLAY[t].filter((p) => p.mode === 'mission' || p.mode === 'fault'), n = plain.filter((p) => best[`${p.mode}:${p.ref}`] !== undefined).length;
  return t < 5 ? { n, of: plain.length } : { n: n + (BRIEFS.some((b) => (best[`exam:${b.id}`] ?? 0) >= PASS) ? 1 : 0), of: plain.length + 1 };
}
export const passed = (t: Tier, best: Best, look: string[]) => { const { n, of } = progress(t, best, look); return n === of; };
/** The job after this one in the same tier. */
export const nextIn = (t: Tier, p: Play): Play | undefined => { const l = TIER_PLAY[t].filter((x) => x.mode !== 'lab'); return l[l.findIndex((x) => x.mode === p.mode && x.ref === p.ref) + 1]; };
/** Everything a job asks the player to change, for checking that no tier hides a tool it needs. */
export const changesOf = ({ mode, ref }: Play): Action[] => (mode === 'mission' ? MISSIONS.find((m) => m.id === ref)!.steps.flatMap((g) => (g.g === 'tune' ? g.do : [])) : mode === 'fault' ? FAULTS.find((f) => f.id === ref)!.cure : []);
