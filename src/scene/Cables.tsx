import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Board, Cable, Gauge } from '../engine/types';
import { keyOf, signOf } from '../engine/parts';
import { live, useGame } from '../store/game';
import { COLOR, routes, socketAt, type V3 } from './layout';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const THICK: Record<Gauge, number> = { 1.5: 0.02, 4: 0.029, 16: 0.046 };
const tube = (l: V3[], r: number, seg = Math.max(12, l.length), round = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.map((p) => new THREE.Vector3(...p))), seg, r, round);
/** Is hit by the pointer but never drawn. */
const clear = new THREE.MeshBasicMaterial({ visible: false }), halo = new THREE.MeshBasicMaterial({ color: COLOR.pick, transparent: true, opacity: 0.55, depthWrite: false }), wish = new THREE.MeshBasicMaterial({ color: COLOR.want, transparent: true, opacity: 0.6, depthWrite: false });
const ROUND = 6;
/** All cables as a single shape. `at` holds the share of the way, the metres from the start, and the number of the cable. */
function weave(all: { line: V3[]; r: number }[]) {
  const rings = all.reduce((n, s) => n + s.line.length, 0), pos = new Float32Array(rings * ROUND * 3), nor = new Float32Array(rings * ROUND * 3), at = new Float32Array(rings * ROUND * 3), index = new Uint32Array(Math.max(0, rings - all.length) * ROUND * 6);
  let v = 0, k = 0; const t = new THREE.Vector3(), side = new THREE.Vector3(), top = new THREE.Vector3();
  all.forEach(({ line: l, r }, n) => {
    const far = [0]; for (let i = 1; i < l.length; i++) far.push(far[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1], l[i][2] - l[i - 1][2])); side.set(0.31, 0.2, 0.93);
    l.forEach((p, i) => {
      // Each ring takes over the direction of the one before, so the tube does not twist where it runs straight up.
      const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)]; t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); side.addScaledVector(t, -side.dot(t)); if (side.lengthSq() < 1e-4) side.set(t.y, -t.x, 0.1).addScaledVector(t, -0.1 * t.z); side.normalize(); top.crossVectors(t, side);
      for (let q = 0; q < ROUND; q++, v++) {
        const w = (q / ROUND) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), e = [side.x * c + top.x * s, side.y * c + top.y * s, side.z * c + top.z * s]; for (let d = 0; d < 3; d++) { nor[v * 3 + d] = e[d]; pos[v * 3 + d] = p[d] + e[d] * r; } at.set([far[i] / far[l.length - 1], far[i], n], v * 3);
        if (i) { const o = v - q, h = (q + 1) % ROUND; index.set([v - ROUND, o + h - ROUND, v, v, o + h - ROUND, o + h], k); k += 6; }
      }
    });
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('at', new THREE.BufferAttribute(at, 3)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
}
/** `now` has one point for each cable: how far its lights have moved, how bright they are, whether it has burnt, and the signs of its ends. */
const paint = (now: THREE.DataTexture) => new THREE.ShaderMaterial({
  uniforms: { now: { value: now }, red: { value: new THREE.Color(COLOR.plus) }, dark: { value: new THREE.Color('#343a66') }, spark: { value: new THREE.Color('#ffe08a') }, day: { value: 1 } },
  vertexShader: 'uniform sampler2D now; attribute vec3 at; varying vec2 u; varying vec3 n, w, e; flat varying vec4 s; void main() { u = at.xy; s = texelFetch(now, ivec2(int(at.z + 0.5), 0), 0); w = normal; n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 red, dark, spark; uniform float day; varying vec2 u; varying vec3 n, w, e; flat varying vec4 s; void main() {
    float gap = abs(u.x - 0.5); if (s.z > 0.5 && gap < 0.04) discard; float first = step(1.5, s.w), last = step(0.5, s.w - 2.0 * first); vec3 c = mix(dark, red, mix(first, last, step(0.5, u.x)));
    c *= (0.42 + 0.34 * max(0.0, w.y) + 0.34 * max(0.0, w.z)) * mix(0.55, 1.35, day) + 0.12; c = mix(c, vec3(0.012), s.z * smoothstep(0.2, 0.05, gap));
    float k = clamp(dot(normalize(n), normalize(e)), 0.0, 1.0), d = fract(u.y * 1.7 - s.x) - 0.5; c = mix(c, spark * 1.15, s.y * smoothstep(0.17, 0.05, abs(d)) * (0.35 + 0.65 * k)); gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
    }`,
});
const sign = (c: Cable, end: 'a' | 'b') => (signOf(c[end]) || signOf(c[end === 'a' ? 'b' : 'a']) || 1) > 0;
function Cores({ all }: { all: { key: string; line: V3[]; r: number; ends: number }[] }) {
  const { g, m, now, data } = useMemo(() => { const data = new Float32Array(all.length * 4), now = new THREE.DataTexture(data, all.length, 1, THREE.RGBAFormat, THREE.FloatType); all.forEach((x, i) => { data[i * 4 + 3] = x.ends; }); now.needsUpdate = true; return { g: weave(all), m: paint(now), now, data }; }, [all]);
  useEffect(() => () => { g.dispose(); m.dispose(); now.dispose(); }, [g, m, now]);
  useFrame(({ scene }, dt) => {
    const { sim } = live; if (!sim) return; const { s, speed } = useGame.getState(), go = calm || (s && s.status === 'done') ? 0 : speed === 'stop' && live.to === null ? 0.55 : 1;
    all.forEach(({ key }, i) => { const amp = sim.now.amps.get(key) ?? 0, a = Math.abs(amp); data[i * 4] = (data[i * 4] + Math.sign(amp) * (0.25 + Math.min(2.4, a * 0.2)) * go * Math.min(0.05, dt) * (a > 0.03 ? 1 : 0)) % 1; data[i * 4 + 1] = a > 0.03 ? Math.min(1, 0.5 + a * 0.06) : 0; data[i * 4 + 2] = sim.burnt.has(key) ? 1 : 0; });
    m.uniforms.day.value = Math.min(1, scene.environmentIntensity * 1.6); now.needsUpdate = true;
  });
  return <mesh geometry={g} material={m} castShadow raycast={() => null} frustumCulled={false} />;
}
/** The area around a cable that can be clicked. */
function Grip({ line, r, picked, want, onPick }: { line: V3[]; r: number; picked: boolean; want: boolean; onPick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const hit = useMemo(() => tube(line, Math.max(0.075, r * 2), Math.max(10, Math.round(line.length * 0.8)), 5), [line, r]); useEffect(() => () => hit.dispose(), [hit]);
  return <>{(picked || want) && <mesh geometry={hit} material={picked ? halo : wish} raycast={() => null} />}{onPick && <mesh geometry={hit} material={clear} onClick={onPick} onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }} />}</>;
}
export function Cables({ board, want = [], onPick }: { board: Board; want?: string[]; onPick?: (key: string, e: ThreeEvent<MouseEvent>) => void }) {
  const sel = useGame((s) => s.sel), list = useMemo(() => { const at = routes(board); return board.cables.flatMap((c) => { const line = at.get(c); return line ? [{ key: keyOf(c), line, r: THICK[c.mm], ends: (sign(c, 'a') ? 2 : 0) + (sign(c, 'b') ? 1 : 0) }] : []; }); }, [board]);
  return <>{list.length > 0 && <Cores all={list} />}{onPick && list.map((c) => <Grip key={c.key} line={c.line} r={c.r} picked={sel === c.key} want={want.includes(c.key)} onPick={(e) => onPick(c.key, e)} />)}</>;
}
/** The cable that is being pulled. Its loose end follows the pointer, or lies on the terminal below it. */
const pulled = { p: new THREE.MeshBasicMaterial({ color: COLOR.plus, depthTest: false }), n: new THREE.MeshBasicMaterial({ color: '#3b4170', depthTest: false }) };
export function Loose({ board, over }: { board: Board; over: string | null }) {
  const pull = useGame((s) => s.pull), ref = useRef<THREE.Mesh>(null), raycaster = useThree((s) => s.raycaster), at = pull ? socketAt(board, pull) : null, tmp = useMemo(() => ({ plane: new THREE.Plane(), v: new THREE.Vector3(), n: new THREE.Vector3() }), []);
  useFrame(({ pointer, camera }) => {
    const m = ref.current; if (!m || !at) return; const aim = over && over !== pull ? socketAt(board, over) : null; if (aim) tmp.v.set(...aim); else { camera.getWorldDirection(tmp.n); tmp.plane.setFromNormalAndCoplanarPoint(tmp.n, tmp.v.set(at[0], at[1], at[2] + 0.2)); raycaster.setFromCamera(pointer, camera); if (!raycaster.ray.intersectPlane(tmp.plane, tmp.v)) return; }
    const { x, y, z } = tmp.v, sag = Math.min(0.7, Math.hypot(x - at[0], y - at[1]) * 0.16); m.geometry.dispose(); m.geometry = tube([at, [at[0], at[1], at[2] + 0.12], [(at[0] + x) / 2, (at[1] + y) / 2 - sag, (at[2] + z) / 2 + 0.2], [x, y, z + 0.1], [x, y, z]], 0.032, 22);
  });
  return pull && at ? <mesh ref={ref} material={signOf(pull) < 0 ? pulled.n : pulled.p} raycast={() => null} renderOrder={9} frustumCulled={false}><bufferGeometry /></mesh> : null;
}
