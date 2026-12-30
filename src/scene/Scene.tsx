import { NIGHTFALL } from '../engine/content';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import * as THREE from 'three';
import type { Board, Place } from '../engine/types';
import { isBattery, isControl, isDevice, isPanel, keyOf, partOf, pinOf, pinsOf, places, split } from '../engine/parts';
import { suits } from '../engine/board';
import { SIZE } from '../engine/site';
import { DAY } from '../engine/sun';
import { Sim } from '../engine/sim';
import { live, missionOf, useGame, wanted, type Session, type View } from '../store/game';
import { dicts, partName, refName } from '../i18n';
import { geo } from './kitlib';
import { Flakes, Light, World } from './World';
import { Frame, Parts, type Hands } from './Parts';
import { Cables, Loose } from './Cables';
import { boxOf, COLOR, pinAt, routes, socketAt, topOf, type V3 } from './layout';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const point = (v: string) => { document.body.style.cursor = v; };

/* ---------- terminals: areas for the pointer, and hints ---------- */
const clear = new THREE.MeshBasicMaterial({ visible: false }), ringM = new THREE.MeshBasicMaterial({ color: COLOR.want, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }), hotM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false, depthTest: false, toneMapped: false }), wantM = new THREE.MeshBasicMaterial({ color: COLOR.want, toneMapped: false }), pickM = new THREE.MeshBasicMaterial({ color: COLOR.pick, toneMapped: false }), dropM = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
function Ring({ board, at, m, grow = 1 }: { board: Board; at: string; m: THREE.Material; grow?: number }) { const p = socketAt(board, at), ref = useRef<THREE.Mesh>(null); useFrame(({ camera }) => { ref.current?.quaternion.copy(camera.quaternion); }); return p && <mesh ref={ref} position={p} scale={grow} geometry={geo('ring', () => new THREE.RingGeometry(0.115, 0.155, 32))} material={m} raycast={() => null} renderOrder={8} />; }
interface Pins { down: (ref: string, e: ThreeEvent<PointerEvent>) => void; up: (ref: string, e: ThreeEvent<PointerEvent>) => void; over: (ref: string | null) => void }
/** Terminals of one part share its width, so that neighbours never cover each other. */
const wide = (b: Board, id: string) => { const p = partOf(b, id)!; return isControl(p.kind) ? 0.29 : isBattery(p.kind) ? 0.5 : isPanel(p.kind) ? 0.46 : p.kind === 'fuse' ? 0.3 : 0.31; };
function Hits({ board, pins }: { board: Board; pins: Pins }) {
  return <>{board.parts.flatMap((p) => pinsOf(p.kind).map((n) => { const [x, y, z] = pinAt(p, n), w = wide(board, p.id), ref = `${p.id}.${n}`, push = p.kind === 'fuse' ? (n === 'a' ? -0.04 : 0.04) : 0; return <mesh key={ref} userData={{ pin: p.id }} position={[x + push, y - (isControl(p.kind) ? 0.05 : 0), z + 0.06]} scale={[w, isControl(p.kind) ? 0.42 : 0.34, 0.3]} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} material={clear} onPointerDown={(e) => pins.down(ref, e)} onPointerUp={(e) => pins.up(ref, e)} onPointerOver={(e) => { e.stopPropagation(); pins.over(ref); }} onPointerOut={() => pins.over(null)} />; }))}</>;
}
/** A touch is meant for a terminal, even if the body of its own part lies in front of it. Where the areas of several terminals overlap, the one closest to the pointer wins. */
const pinsFirst = (l: THREE.Intersection[], { raycaster: { ray } }: { raycaster: THREE.Raycaster }) => {
  const free = l.filter((h, i) => h.object.userData.pin && !l.slice(0, i).some((q) => q.object.userData.part && q.object.userData.part !== h.object.userData.pin)); if (!free.length) return l;
  const far = (h: THREE.Intersection) => ray.distanceSqToPoint(h.object.position), best = free.reduce((x, y) => (far(y) < far(x) ? y : x)); return [best, ...l.filter((h) => h !== best)];
};
function Hints({ board }: { board: Board }) {
  const pull = useGame((g) => g.pull), s = useGame((g) => g.s), sel = useGame((g) => g.sel), { ends, ids } = wanted(s); useFrame(() => { ringM.opacity = calm ? 1 : 0.72 + 0.28 * Math.sin(performance.now() / 230); });
  const free = pull ? board.parts.flatMap((p) => pinsOf(p.kind).map((n) => `${p.id}.${n}`)).filter((r) => suits(board, pull, r)) : [], picked = sel && !sel.includes('|') ? partOf(board, sel) : undefined;
  return <>{free.map((r) => !ends.includes(r) && <Ring key={r} board={board} at={r} m={hotM} grow={0.95} />)}{ends.filter((r) => !pull || r === pull || ends.includes(pull)).map((r) => <Ring key={`w${r}`} board={board} at={r} m={ringM} grow={1.3} />)}{pull && !ends.includes(pull) && <Ring board={board} at={pull} m={ringM} grow={1.15} />}
    {!pull && ids.filter((id) => id !== sel).map((id) => { const p = partOf(board, id); return p && <Frame key={id} p={p} m={wantM} />; })}{picked && <Frame p={picked} m={pickM} />}</>;
}

/* ---------- camera ---------- */
const FOV = 30;
type Region = [V3, V3];
const YARD: Region = [[-6.1, 3, -2.6], [0.1, 5.7, -1.2]], CABIN: Region = [[1.35, 0.15, -3.8], [7.55, 2.85, -2.7]], ALL: Region = [[-6.4, 0.1, -3.2], [7.7, 5.9, 0.6]], HOME: Region = [[-9.8, 0.4, -3], [8, 7, 0.6]];
const join = (l: Region[]): Region => [[0, 1, 2].map((k) => Math.min(...l.map((r) => r[0][k]))) as V3, [0, 1, 2].map((k) => Math.max(...l.map((r) => r[1][k]))) as V3];
const around = (kind: Parameters<typeof boxOf>[0], at: Place, more = 0.25): Region => { const { c, s } = boxOf(kind, at); return [c.map((v, k) => v - s[k] / 2 - more) as V3, c.map((v, k) => v + s[k] / 2 + more) as V3]; };
/** The part of the world a task takes place in */
function regionOf(s: Session | null, view: View, board: Board): Region {
  if (!s) return HOME; const m = missionOf(s), used = [...board.parts.map((p) => around(p.kind, p.at)), ...(m ? Object.values(m.plan).map(([k, at]) => around(k, at)) : [])], in1 = (r: Region) => r[0][0] > 1.2;
  if (view === 'cabin') return used.some(in1) || !m ? CABIN : join(used); if (view === 'yard') { const l = used.filter((r) => !in1(r)); return join([YARD, ...l]); }
  return m && used.length ? join(used) : ALL;
}
/** Pixels above and below the scene that the task card and the controls cover. The card is as tall as its text, so it is measured. */
const covered = (demo: boolean, tall: number): [number, number] => { if (demo) { const bars = document.querySelector<HTMLElement>('[data-bars]'); if (!bars) return [0, 0]; const foot = tall - bars.getBoundingClientRect().top - scrollY; return foot > 0 ? [document.documentElement.dir === 'rtl' ? 150 : tall * 0.1, foot] : [document.querySelector<HTMLElement>('[data-head]')!.offsetHeight - 66, 22]; } const card = document.querySelector<HTMLElement>('[data-task]')?.offsetHeight ?? 0; return [Math.min(tall * 0.46, card ? card + 34 : 34), 16]; };
function Rig({ demo, board }: { demo: boolean; board: Board }) {
  const ref = useRef<CameraControls>(null), view = useGame((s) => s.view), face = useGame((s) => s.face), zoom = useGame((s) => s.zoom), size = useThree((s) => s.size), step = useGame((s) => `${demo && s.lang}${s.s?.ref}${s.s?.mode}${s.s?.step}${s.hintsShown}${!!s.s?.failed}`), last = useRef(zoom), shown = useRef(-1), now = useRef(board); now.current = board;
  useEffect(() => {
    const c = ref.current; if (!c) return; const { width: W, height: H } = size, [top, foot] = covered(demo, H), hi = 1 - (2 * top) / H, lo = -1 + (2 * foot) / H, half = Math.tan((FOV * Math.PI) / 360), tilt = demo ? 0.13 : view === 'cabin' ? 0.16 : 0.2, glide = shown.current === face && !demo && !calm; shown.current = face;
    const [a, b] = regionOf(demo ? null : useGame.getState().s, view, now.current), mid = [0, 1, 2].map((k) => (a[k] + b[k]) / 2) as V3, st = Math.sin(tilt), ct = Math.cos(tilt), pts: V3[] = []; for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) { const p = [x - mid[0], y - mid[1], z - mid[2]]; pts.push([p[0], p[1] * ct - p[2] * st, p[1] * st + p[2] * ct]); }
    // Moves the camera step by step until the region just fills the free part of the picture.
    let D = 30, ox = 0, oy = 0; for (let k = 0; k < 40; k++) { const n = pts.map((p) => [(p[0] - ox) / ((D - p[2]) * half * (W / H)), (p[1] - oy) / ((D - p[2]) * half)]), xs = n.map((q) => q[0]), ys = n.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); ox += ((x0 + x1) / 2) * D * half * (W / H); oy += ((y0 + y1) / 2 - (hi + lo) / 2) * D * half; D = Math.max(6, D * (0.4 + 0.6 * Math.max((x1 - x0) / 1.93, (y1 - y0) / (hi - lo) / 0.98))); }
    const t: V3 = [mid[0] + ox, mid[1] + oy * ct, mid[2] - oy * st]; void c.setLookAt(t[0], t[1] + D * st, t[2] + D * ct, t[0], t[1], t[2], glide); c.setBoundary(new THREE.Box3(new THREE.Vector3(-11, 0, -4), new THREE.Vector3(9, 8, 3)));
  }, [view, face, size, demo, step]);
  useEffect(() => { const d = zoom - last.current; last.current = zoom; if (d) void ref.current?.dolly(d * ref.current.distance * 0.22, !calm); }, [zoom]);
  return <CameraControls ref={ref} makeDefault minDistance={4} maxDistance={64} minPolarAngle={0.75} maxPolarAngle={1.5} minAzimuthAngle={-0.75} maxAzimuthAngle={0.75} smoothTime={0.3} draggingSmoothTime={0.08} dollyToCursor mouseButtons={demo ? { left: 0, middle: 0, right: 0, wheel: 0 } : { left: 2, middle: 8, right: 1, wheel: 8 }} touches={demo ? { one: 0, two: 0, three: 0 } : { one: 64, two: 1024, three: 0 }} />;
}
function Ready() { const n = useRef(0); useFrame(() => { if (++n.current === 3) useGame.setState({ ready: true }); }); return null; }
/** Draws fewer points when the graphics card cannot keep up. The first pictures do not count, because everything is being loaded then, and neither do long gaps: that is a browser which holds back a covered window. */
let sharpest = 1.75;
function Spare({ less }: { less: (v: number) => void }) {
  const dpr = useThree((s) => s.viewport.dpr), n = useRef(0), sum = useRef(0);
  useFrame((_, dt) => { if (dpr <= 1) return; if (dt > 0.25) { n.current = 20; sum.current = 0; return; } if (++n.current <= 40) return; sum.current += dt; if (n.current < 100) return; if (sum.current / 60 > 0.03) less((sharpest = Math.max(1, dpr * 0.75))); n.current = 20; sum.current = 0; });
  return null;
}
const Clock = ({ still }: { still: boolean }) => { const frame = useGame((s) => s.frame); useFrame((_, dt) => { if (!still) frame(dt); }); return null; };

/* ---------- names and numbers: plain HTML above the canvas ---------- */
interface Tag { el: HTMLElement; at: THREE.Vector3; read?: () => string; show?: string }
const tags = new Map<string, Tag>();
const hang = (id: string, p: V3, read?: () => string) => (el: HTMLElement | null) => { if (el) tags.set(id, { el, at: new THREE.Vector3(...p), read }); else tags.delete(id); };
function Track() {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => { for (const t of tags.values()) {
    const q = v.current.copy(t.at).project(camera), x = ((q.x + 1) / 2) * size.width, n = t.read?.(); if (n !== undefined && t.show !== n) { t.show = n; t.el.textContent = n; } t.el.style.visibility = q.z < 1 && n !== '' ? 'visible' : 'hidden'; t.el.style.transform = `translate(${x}px, ${((1 - q.y) / 2) * size.height}px) translate(-50%, -100%)`;
  } });
  return null;
}
const whole = (v: number) => Math.round(Math.abs(v));
/** The one number that says most about a part */
const reading = (kind: string, id: string) => () => { const n = live.sim?.now; if (!n) return ''; if (isPanel(kind as 'small')) return `${whole(n.panels.get(id)?.w ?? 0)} W`; if (isBattery(kind as 'lead')) return `${Math.floor((live.sim!.charge.get(id) ?? 0) * 100)} %`; if (isDevice(kind as 'lamp')) { const d = n.devices.get(id); return d && d.watt >= 0.5 ? `${whole(d.watt)} W` : ''; } return ''; };
function Names({ board, hover }: { board: Board; hover: string | null }) {
  const { lang, sel, pull, nums, act, set } = useGame(), T = dicts[lang], id = hover && !hover.includes('.') ? hover : sel, part = id && !id.includes('|') ? partOf(board, id) : undefined, pin = hover?.includes('.') && pinOf(board, hover) ? hover : null, cable = sel?.includes('|') ? board.cables.find((c) => keyOf(c) === sel) : undefined, line = cable && routes(board).get(cable), mid = line?.[Math.floor(line.length / 2)];
  const up = (p: V3, y: number): V3 => [p[0], p[1] + y, p[2]];
  return <div className="pointer-events-none absolute inset-0 overflow-hidden" dir="ltr">
    {nums && board.parts.map((p) => (isPanel(p.kind) || isBattery(p.kind) || isDevice(p.kind)) && p.id !== part?.id && <span key={p.id} className="num" ref={hang(`n${p.id}`, topOf(p), reading(p.kind, p.id))} aria-hidden />)}
    {part && !pull && !pin && <div className="tag-at" ref={hang('part', topOf(part))} aria-hidden><span dir="auto" className="tag" data-on={part.id === sel}>{partName(lang, board, part.id)}</span></div>}
    {pin && <div className="tag-at" ref={hang('pin', up(socketAt(board, pin)!, 0.2))} aria-hidden><span dir="auto" className="tag">{refName(lang, board, pin)}</span></div>}
    {cable && mid && !pull && <div className="tag-at" ref={hang('cable', up(mid, 0.1))}><button dir="auto" className="tag pointer-events-auto" data-want onClick={() => { act({ t: 'cut', a: cable.a, b: cable.b }); set({ sel: null }); }}>{T.ui.unplug}</button></div>}
  </div>;
}

/** The main menu shows the example cabin through its days. */
function useDemo(board: Board, on: boolean) {
  useEffect(() => { if (!on) return; const sim = (live.sim = new Sim(board)); live.over = 0; live.to = null; useGame.setState({ speed: 'play' }); if (calm) sim.run((board.start ?? 0) > DAY * 0.45 ? NIGHTFALL : DAY * 0.45); return () => { if (live.sim === sim) live.sim = null; }; }, [board, on]);
}
interface Hold { id: string; cx: number; cy: number; moved: boolean }
interface Ghost { id: string; at: Place }
const flat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.28, depthWrite: false });
function Actors({ board, demo, setHover, ghost, setGhost, hover }: { board: Board; demo: boolean; hover: string | null; setHover: (id: string | null) => void; ghost: Ghost | null; setGhost: (g: Ghost | null) => void }) {
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null, gl = useThree((s) => s.gl), camera = useThree((s) => s.camera), hold = useRef<Hold | null>(null), pulling = useRef<{ x: number; y: number } | null>(null), over = useRef<string | null>(null), used = useRef(0), now = useRef(ghost); now.current = ghost; const want = wanted(useGame((g) => g.s));
  const get = useThree((s) => s.get); useEffect(() => { get().setEvents({ filter: pinsFirst }); if (import.meta.env.DEV) Object.assign(window, { __three: get }); }, [get]);
  /** The free place closest to the pointer */
  const near = useCallback((id: string, x: number, y: number): Place | null => { const b = useGame.getState().s!.board, p = partOf(b, id)!, r = gl.domElement.getBoundingClientRect(), v = new THREE.Vector3(); let best: Place | null = null, far = Infinity; for (const at of places(p.kind)) { if (at !== p.at && b.parts.some((q) => q.at === at)) continue; const { c } = boxOf(p.kind, at); v.set(...c).project(camera); const d = Math.hypot(((v.x + 1) / 2) * r.width + r.left - x, ((1 - v.y) / 2) * r.height + r.top - y); if (d < far) { far = d; best = at; } } return best; }, [gl, camera]);
  useEffect(() => {
    if (demo) return;
    const move = (e: PointerEvent) => { const g = hold.current; if (!g) return; if (!g.moved && Math.hypot(e.clientX - g.cx, e.clientY - g.cy) < 9) return; const b = useGame.getState().s?.board, p = b && partOf(b, g.id); if (!p || places(p.kind).length < 2) return; g.moved = true; const at = near(g.id, e.clientX, e.clientY); if (at && (now.current?.at !== at || now.current.id !== g.id)) setGhost({ id: g.id, at }); point('grabbing'); };
    const up = (e: PointerEvent) => {
      if (controls) controls.enabled = true; if (e.pointerType !== 'mouse') setHover(null); const g = hold.current, c = pulling.current; hold.current = null; pulling.current = null; const G = useGame.getState();
      // A cable that was pulled into empty space is let go. After a mere click it stays on the pointer.
      if (c && Math.hypot(e.clientX - c.x, e.clientY - c.y) > 12 && !over.current && G.pull) G.set({ pull: null }); if (!g) return; used.current = performance.now(); point(''); const p = G.s && partOf(G.s.board, g.id); if (!p) return;
      if (g.moved) { const to = now.current; setGhost(null); if (to && to.at !== p.at) G.act({ t: 'move', id: p.id, at: to.at }); return; }
      if (G.pull) { G.set({ pull: null }); return; } G.set({ sel: p.id, tab: 'parts' });
    };
    const stop = () => { if (controls) controls.enabled = true; hold.current = null; pulling.current = null; setGhost(null); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop); return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); };
  }, [demo, near, controls, setGhost, setHover]);
  const hands = useMemo<Hands>(() => ({
    down: (id, e) => { if (e.button) return; e.stopPropagation(); const G = useGame.getState(); if (!G.s || !partOf(G.s.board, id) || G.s.status !== 'play') return; setHover(id); if (controls) controls.enabled = false; hold.current = { id, cx: e.nativeEvent.clientX, cy: e.nativeEvent.clientY, moved: false }; },
    over: (id) => { if (!hold.current) { setHover(id); point(id ? 'pointer' : ''); } },
  }), [controls, setHover]);
  const pins = useMemo<Pins>(() => ({
    down: (ref, e) => { if (e.button) return; e.stopPropagation(); setHover(ref); if (controls) controls.enabled = false; used.current = performance.now(); const G = useGame.getState(); if (!G.pull) pulling.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }; over.current = ref; G.pin(ref); },
    up: (ref, e) => { e.stopPropagation(); used.current = performance.now(); over.current = ref; const G = useGame.getState(); if (pulling.current && G.pull && G.pull !== ref) G.pin(ref); },
    over: (ref) => { over.current = ref; if (!hold.current) { setHover(ref); point(ref ? 'pointer' : ''); } },
  }), [controls, setHover]);
  const pick = useCallback((key: string, e: ThreeEvent<MouseEvent>) => { if (e.delta > 6 || performance.now() - used.current < 80 || useGame.getState().pull) return; e.stopPropagation(); used.current = performance.now(); useGame.getState().set({ sel: key, tab: 'parts' }); }, []);
  const show = useMemo(() => (ghost ? { ...board, parts: board.parts.map((p) => (p.id === ghost.id ? { ...p, at: ghost.at } : p)) } : board), [board, ghost]), held = ghost && partOf(show, ghost.id);
  return <><World /><Light board={show} /><Flakes board={board} /><Parts board={show} hands={demo ? undefined : hands} /><Cables board={show} want={want.cables} onPick={demo ? undefined : pick} />{!demo && <><Hits board={show} pins={pins} /><Hints board={show} /><Loose board={show} over={hover?.includes('.') ? hover : null} /></>}
    {held && places(held.kind).map((at) => !show.parts.some((p) => p.at === at) && <group key={at}>{(() => { const { c, s } = boxOf(held.kind, at), [w, h] = isPanel(held.kind) ? SIZE[held.kind] : [s[0], s[2]]; return isPanel(held.kind) ? <mesh position={c} rotation={[-0.9, 0, 0]} material={flat} raycast={() => null}><planeGeometry args={[w, h]} /></mesh> : <mesh position={c} scale={s} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} material={flat} raycast={() => null} />; })()}</group>)}{held && <Frame p={held} m={dropM} />}</>;
}
export default function Scene({ board, demo = false }: { board: Board; demo?: boolean }) {
  const [hover, setHover] = useState<string | null>(null), [ghost, setGhost] = useState<Ghost | null>(null), down = useRef(0), [sharp, setSharp] = useState(sharpest); useDemo(board, demo);
  useEffect(() => () => point(''), []);
  const shown = hover && (hover.includes('.') ? pinOf(board, hover) : partOf(board, split(hover)[0])) ? hover : null;
  return <><Canvas shadows="percentage" dpr={[1, sharp]} gl={{ toneMapping: THREE.NeutralToneMapping }} camera={{ fov: FOV, near: 1, far: 220, position: [0, 12, 36] }} style={{ touchAction: demo ? 'auto' : 'none' }} onPointerLeave={() => setHover(null)} onPointerDown={() => { down.current = performance.now(); }} onPointerMissed={() => { if (!demo && performance.now() - down.current < 400) useGame.setState({ sel: null, pull: null }); }}>
    <Actors board={board} demo={demo} hover={shown} setHover={setHover} ghost={ghost} setGhost={setGhost} /><Rig demo={demo} board={board} /><Clock still={demo && calm} /><Ready /><Spare less={setSharp} /><Track />
  </Canvas>{!demo && !ghost && <Names board={board} hover={shown} />}</>;
}
