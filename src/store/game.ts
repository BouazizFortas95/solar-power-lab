import { create } from 'zustand';
import type { Action, Board, Kind, Params, Place } from '../engine/types';
import { cableOf, keyOf, KINDS, partOf, pinOf, places } from '../engine/parts';
import { apply, freePlace } from '../engine/board';
import { Sim, STEP, type Day } from '../engine/sim';
import { advance, holds, judge, match, missing, sofar, solve, strays, type Found, type Goal } from '../engine/goals';
import { BRIEFS, EXAMPLES, FAULTS, MISSIONS, type Mission } from '../engine/content';
import { examScore, stars, type Score } from '../engine/score';
import { DAY } from '../engine/sun';
import type { Lang } from '../i18n';
import { sfx } from '../audio/audio';

export type Mode = 'mission' | 'fault' | 'exam' | 'lab';
export type Screen = 'home' | 'list' | 'game' | 'academy';
export type Tab = 'parts' | 'energy';
export type Speed = 'stop' | 'play' | 'fast';
export type View = 'all' | 'yard' | 'cabin';
/** `failed`: what each check of a repair found, or null where it passed. `found`: how far a step is whose goal is a number. */
export interface Session { mode: Mode; ref: string; board: Board; step: number; mistakes: number; hints: number; seconds: number; status: 'play' | 'done'; failed?: (Found | null)[]; found?: Found[]; stars?: number; score?: Score }
export interface Note { id: number; ok: boolean; code: string; p: Params; /** Something that happened in the plant, not a refused change */ event?: string }
interface Saved { lang: Lang; sound: boolean; best: Record<string, number>; lab: Board | null }
const KEY = 'solar-power-lab';
const load = (): Partial<Saved> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>; } catch { return {}; } };
const old = load();
const firstLang = (): Lang => (navigator.languages?.some((l) => l.startsWith('ar')) ? 'ar' : 'en');

interface Game extends Saved {
  screen: Screen; list: Mode; s: Session | null; past: Board[];
  /** Id of a part, or both ends of a cable written as "a|b". */ sel: string | null;
  /** The terminal from which a cable is being pulled. */ pull: string | null; tab: Tab;
  speed: Speed; nums: boolean; view: View; look: number; zoom: number; note: Note | null; hintsShown: number; ready: boolean;
  set: (p: Partial<Game>) => void;
  go: (screen: Screen, list?: Mode) => void;
  start: (mode: Mode, ref?: string) => void;
  act: (...a: Action[]) => boolean;
  undo: () => void;
  /** A click on a terminal: begins a cable or ends it. */ pin: (ref: string) => void;
  add: (k: Kind) => void;
  /** Lets the clock run quickly to a later minute. */ jump: (t: number) => void; morning: () => void;
  frame: (dt: number) => void;
  /** Finishes at once what a change has set off: forecast and progress. */ settle: () => void;
  showMe: () => void; hint: () => void; test: () => void; submit: () => void; tick: () => void; reset: () => void;
}

/** The running plant. It changes many times a second, so it lives outside the store. */
export const live = { sim: null as Sim | null, /** Minutes that have passed since the last step of the simulation */ over: 0, /** Minute to which the clock hurries */ to: null as number | null };
/** Beats when time has moved on, at most ten times a second. Only what shows numbers listens to it. */
export const usePulse = create<number>(() => 0);
/** The rest of the present day, as it will be if nothing is changed. */
export const usePlan = create<{ day: number; plan: Day | null }>(() => ({ day: 0, plan: null }));
export const minute = () => (live.sim ? live.sim.t + live.over : 720);

export const missionOf = (s: Session | null): Mission | undefined => (s?.mode === 'mission' ? MISSIONS.find((m) => m.id === s.ref) : undefined);
export const goalOf = (s: Session | null): Goal | undefined => (s?.status === 'play' ? missionOf(s)?.steps[s.step] : undefined);
const listOf = (m: Mode) => (m === 'mission' ? MISSIONS : m === 'fault' ? FAULTS : BRIEFS).map((x) => x.id);
export const nextRef = (s: Session) => { const l = listOf(s.mode); return l[l.indexOf(s.ref) + 1]; };
export const checksOf = (s: Session) => (s.mode === 'fault' ? FAULTS.find((f) => f.id === s.ref)!.checks : s.mode === 'exam' ? BRIEFS.find((b) => b.id === s.ref)!.checks : []);
/** What the present step still needs: kinds from the box, the ends of the next cable, and parts and cables that have to change. */
export interface Wanted { step: number; kinds: Kind[]; ends: string[]; ids: string[]; cables: string[] }
const needs = new WeakMap<Board, Wanted>();
export function wanted(s: Session | null): Wanted {
  const g = goalOf(s), none = { step: -1, kinds: [], ends: [], ids: [], cables: [] }; if (!s || !g || g.g === 'run') return none; const known = needs.get(s.board); if (known?.step === s.step) return known;
  const todo = solve(s.board, missionOf(s)!, s.step).filter((a) => { if (a.t === 'gauge') return cableOf(s.board, a.a, a.b)?.mm !== a.mm; const p = 'id' in a && a.id ? partOf(s.board, a.id) : undefined; return !p || !((a.t === 'set' && p[a.key] === a.v) || (a.t === 'prof' && p.prof === a.prof) || (a.t === 'swap' && p.kind === a.kind) || (a.t === 'move' && p.at === a.at)); });
  const wire = todo.find((a) => a.t === 'wire' && pinOf(s.board, a.a) && pinOf(s.board, a.b)), key = (a: { a: string; b: string }) => { const c = cableOf(s.board, a.a, a.b); return c ? [keyOf(c)] : []; }, cables = todo.flatMap((a) => (a.t === 'cut' || a.t === 'gauge' ? key(a) : []));
  const r = { step: s.step, kinds: todo.flatMap((a) => (a.t === 'add' ? [a.kind] : [])), ends: wire?.t === 'wire' && !cables.length ? [wire.a, wire.b] : [], ids: [...new Set(todo.flatMap((a) => (a.t !== 'add' && 'id' in a && partOf(s.board, a.id) ? [a.id] : [])))], cables }; needs.set(s.board, r); return r;
}
/** Kinds in the parts box. Missions have their own small box, the rest of the game offers everything. */
export const kitOf = (s: Session): Kind[] => missionOf(s)?.kit ?? KINDS;
export const freeFor = (b: Board, k: Kind): Place[] => places(k).filter((at) => !b.parts.some((p) => p.at === at));

const SOUND: Record<Action['t'], Parameters<typeof sfx>[0]> = { add: 'place', remove: 'unplug', move: 'place', wire: 'plug', cut: 'unplug', gauge: 'plug', swap: 'place', set: 'turn', prof: 'switch', save: 'switch', clean: 'clean', renew: 'plug', sky: 'switch' };
let ids = 0, told = 0, sincePulse = 0, lastBeat = -1, lastSet = '', lastTime = 0, timer: ReturnType<typeof setTimeout> | undefined;

export const useGame = create<Game>((set, get) => {
  const save = () => { const { lang, sound, best, lab } = get(); try { localStorage.setItem(KEY, JSON.stringify({ lang, sound, best, lab })); } catch { /* private mode: play without saving */ } };
  const record = (key: string, n: number) => set((g) => ({ best: { ...g.best, [key]: Math.max(g.best[key] ?? 0, n) } }));
  const tell = (ok: boolean, code: string, p: Params = {}) => set({ note: { id: ++ids, ok, code, p } });
  const rate = (s: Session, par: number) => stars({ mistakes: s.mistakes, hints: s.hints, seconds: s.seconds, par });
  /** Begins again with the first morning. What went wrong there is part of the task, so it is not announced. */
  const wake = (b: Board) => { live.sim = new Sim(b); live.over = 0; live.to = null; told = live.sim.events.length; lastBeat = -1; };
  const forecast = () => { const sim = live.sim; if (!sim) return; const day = Math.floor(sim.t / DAY), c = sim.copy().run((day + 1) * DAY); usePlan.setState({ day, plan: c.days[day] ?? null }); };
  /** Tells what has happened in the plant since the last look. A blown fuse or a burnt cable stops the clock. */
  const watch = () => {
    const sim = live.sim; if (!sim || sim.events.length <= told) { if (sim) told = sim.events.length; return; } const l = sim.events.slice(told); told = sim.events.length; if (get().screen !== 'game') return;
    const e = l.find((x) => x.code === 'burnt') ?? l.find((x) => x.code === 'blown') ?? l[0], hard = e.code === 'burnt' || e.code === 'blown'; set({ note: { id: ++ids, ok: false, code: e.code, p: {}, event: e.id } }); sfx(hard ? 'pop' : 'lost'); if (hard) { live.to = null; set({ speed: 'stop' }); }
  };
  /** Moves a mission on, or back if something was undone. */
  const progress = (seen: boolean) => {
    const { s } = get(), m = missionOf(s); if (!s || !m || s.status !== 'play') return; const step = advance(s.board, m, s.step, seen);
    if (step >= m.steps.length) { const n = rate(s, m.par); record(`mission:${s.ref}`, n); set({ s: { ...s, step, status: 'done', stars: n }, speed: 'stop' }); live.to = null; save(); sfx('win'); return; }
    const g = m.steps[step], found = g.g === 'tune' ? judge(s.board, g.check) : undefined; if (step !== s.step || found || s.found) set({ s: { ...s, step, found } });
    if (step === s.step) return; if (step > s.step) sfx('step'); set({ tab: 'parts', sel: null });
    // Time should pass from the first morning on, whatever the clock showed while the plant was being built.
    if (g.g === 'run') { live.to = null; set({ speed: 'stop' }); if (live.sim!.t !== s.board.start) wake(s.board); forecast(); }
  };
  /** Takes over a changed board at once. The slower part of the work waits until the changes pause. */
  const commit = (s: Session) => { if (live.sim && live.sim.board !== s.board) live.sim.load(s.board); if (s.mode === 'lab') set({ lab: s.board }); set({ s }); save(); lastBeat = -1; watch(); clearTimeout(timer); timer = setTimeout(get().settle, 140); };
  return {
    lang: old.lang ?? firstLang(), sound: old.sound ?? true, best: old.best ?? {}, lab: old.lab ?? null,
    screen: 'home', list: 'mission', s: null, past: [], sel: null, pull: null, tab: 'parts', speed: 'play', nums: true, view: 'all', look: 0, zoom: 0, note: null, hintsShown: 0, ready: false,
    set: (p) => { set(p); save(); },
    go: (screen, list) => { clearTimeout(timer); timer = undefined; live.sim = null; set({ screen, ...(list ? { list } : {}), s: null, sel: null, pull: null, note: null, ready: false }); },
    start: (mode, ref = '') => {
      const board = mode === 'mission' ? MISSIONS.find((x) => x.id === ref)!.start() : mode === 'fault' ? FAULTS.find((x) => x.id === ref)!.make() : mode === 'exam' ? BRIEFS.find((x) => x.id === ref)!.make() : get().lab ?? EXAMPLES.cabin();
      wake(board); lastSet = '';
      set({ screen: 'game', ready: get().screen === 'game' && get().ready, s: { mode, ref, board, step: 0, mistakes: 0, hints: 0, seconds: 0, status: 'play' }, past: [], sel: null, pull: null, tab: 'parts', speed: mode === 'fault' || mode === 'lab' ? 'play' : 'stop', note: null, hintsShown: 0, view: 'all', look: get().look + 1 }); get().settle();
    },
    settle: () => { clearTimeout(timer); timer = undefined; forecast(); progress(false); },
    act: (...list) => {
      const { s } = get(); if (!s || s.status !== 'play' || !list.length) return false; let board = s.board, last = { code: '', p: {} as Params };
      for (const a of list) {
        const r = apply(board, a);
        if (!r.ok) { set({ s: { ...s, mistakes: s.mistakes + 1 }, pull: null }); tell(false, r.code, r.p); sfx('error'); return false; }
        board = r.board; last = r;
      }
      const a = list[list.length - 1], { sel, past } = get(), still = (id: string | null) => id && (id.includes('|') ? board.cables.some((c) => keyOf(c) === id) : partOf(board, id)) ? id : null;
      // Moving a slider makes many small changes. Undo takes them back together.
      const what = a.t === 'set' ? `${a.id}.${a.key}` : '', time = performance.now(), same = !!what && what === lastSet && time - lastTime < 900; lastSet = what; lastTime = time;
      if (!same) sfx(SOUND[a.t]); if (a.t !== 'wire' && a.t !== 'move' && a.t !== 'set') tell(true, last.code, last.p); else set({ note: null });
      set({ past: same ? past : [...past.slice(-60), s.board], pull: null, sel: a.t === 'add' ? String(last.p.id) : still(sel) }); commit({ ...get().s!, board, failed: undefined }); return true;
    },
    undo: () => {
      const { s, past } = get(), was = past.at(-1); if (!s || !was || s.status !== 'play') return; lastSet = '';
      set({ past: past.slice(0, -1), sel: null, pull: null, note: null }); sfx('unplug'); commit({ ...s, board: was, failed: undefined });
    },
    pin: (ref) => {
      const { s, pull, act } = get(); if (!s || s.status !== 'play') return;
      if (!pull) { sfx('plug'); set({ pull: ref, note: null }); return; }
      if (pull === ref) { set({ pull: null }); return; }
      act({ t: 'wire', a: pull, b: ref });
    },
    add: (kind) => {
      const { s, act } = get(), m = missionOf(s); if (!s) return; let at = freePlace(s.board, kind);
      if (m) { const { parts, net } = sofar(m.steps, m.steps.length), names = match(s.board, m.plan, parts, net), id = parts.find((x) => !names[x] && m.plan[x][0] === kind); if (id) at = m.plan[id][1]; }
      act({ t: 'add', kind, ...(at ? { at } : {}) });
    },
    jump: (t) => { if (live.sim && t > live.sim.t && get().s?.status === 'play') live.to = Math.ceil(t / STEP) * STEP; },
    morning: () => { const { s } = get(); if (!s || s.status !== 'play') return; wake(s.board); set({ note: null, speed: 'stop' }); forecast(); },
    /** One picture: lets time pass and looks whether the present step has been reached. */
    frame: (dt) => {
      const { sim } = live; if (!sim) return; const { s, speed, screen } = get(), real = Math.min(0.06, dt);
      if (s?.status !== 'done' && (speed !== 'stop' || live.to !== null)) {
        live.over += real * (live.to !== null ? 700 : speed === 'fast' ? 288 : 60); const goal = goalOf(s), day = Math.floor(sim.t / DAY);
        while (live.over >= STEP) {
          live.over -= STEP; sim.step(); if (live.to !== null && sim.t >= live.to) { live.to = null; live.over = 0; }
          if (screen === 'game' && sim.events.length > told) { watch(); if (get().speed === 'stop' && live.to === null) { live.over = 0; break; } }
          if (goal?.g !== 'run') continue; if (holds(sim, goal, s!.board.start)) { live.over = 0; progress(true); if (get().s?.status === 'done') { sim.look(); usePulse.setState((n) => n + 1, true); return; } break; }
          if (sim.t >= ((goal.day ?? 0) + 1) * DAY) { get().morning(); tell(false, 'missed'); sfx('lost'); return; }
        }
        if (screen === 'game' && Math.floor(sim.t / DAY) !== day && live.sim === sim) forecast();
      }
      // The meters show the present moment, not the one before the last step.
      if (screen === 'game' && (sincePulse += real) > 0.1 && lastBeat !== sim.t) { sincePulse = 0; lastBeat = sim.t; sim.look(); usePulse.setState((n) => n + 1, true); }
    },
    showMe: () => {
      if (timer) get().settle(); const { s, act } = get(), m = missionOf(s), goal = goalOf(s); if (!s || !m || !goal) return;
      set({ s: { ...s, hints: s.hints + 1 }, pull: null, note: null });
      if (goal.g === 'run') { const wrong = strays(s.board, m.start(), m, s.step); if (wrong.length) act(...wrong); set({ speed: 'fast' }); return; }
      const wrong = strays(s.board, m.start(), m, s.step), todo = [...wrong, ...solve(wrong.reduce((b, a) => { const r = apply(b, a); return r.ok ? r.board : b; }, s.board), m, s.step)]; if (!todo.length || !act(...todo)) tell(false, 'stuck');
    },
    hint: () => set((g) => (g.s && g.hintsShown < 2 ? { hintsShown: g.hintsShown + 1, s: { ...g.s, hints: g.s.hints + 1 } } : {})),
    /** Repairs: plays every check on a fresh copy of the board. */
    test: () => {
      const { s } = get(); if (!s || s.mode !== 'fault' || s.status !== 'play') return; set({ pull: null, note: null }); const failed = checksOf(s).map((c) => missing(s.board, c));
      if (failed.every((x) => !x)) { const n = rate(s, FAULTS.find((f) => f.id === s.ref)!.par); record(`fault:${s.ref}`, n); set({ s: { ...s, failed, status: 'done', stars: n } }); save(); sfx('win'); return; }
      // The clock goes to the moment at which it went wrong, so that it can be seen in the picture.
      const t = failed.find((x) => x?.t !== undefined)?.t; if (t !== undefined) { get().morning(); if (t > s.board.start) live.to = t + STEP; }
      set({ s: { ...s, failed } }); sfx('lost');
    },
    submit: () => {
      const { s } = get(); if (!s || s.mode !== 'exam' || s.status !== 'play') return; const score = examScore(s.board, BRIEFS.find((b) => b.id === s.ref)!, s.seconds);
      record(`exam:${s.ref}`, score.total); set({ s: { ...s, status: 'done', score }, note: null, pull: null, speed: 'stop' }); save(); sfx(score.total >= 60 ? 'win' : 'lost');
    },
    tick: () => set((g) => (g.s?.status === 'play' && g.ready ? { s: { ...g.s, seconds: g.s.seconds + 1 } } : {})),
    reset: () => { set({ best: {}, lab: null }); save(); },
  };
});
export const selected = (s: Session | null, sel: string | null) => (s && sel && !sel.includes('|') ? partOf(s.board, sel) : undefined);
export const chosen = (s: Session | null, sel: string | null) => (s && sel?.includes('|') ? s.board.cables.find((c) => keyOf(c) === sel) : undefined);
if (import.meta.env.DEV) Object.assign(window, { __game: useGame, __live: live, __plan: usePlan });
