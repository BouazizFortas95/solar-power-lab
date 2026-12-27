import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import type { Board } from '../engine/types';
import { CABIN, roofAt, SLOPE, TERRACE, TREE } from '../engine/site';
import { cloud, DAY, lightOf, sunAt } from '../engine/sun';
import { live, minute } from '../store/game';
import { B, C, geo, M, mat, Many, R, seeded, tex } from './kitlib';
import { FLOOR, WALL, type V3 } from './layout';

/* ---------- time of day and weather ---------- */
const col = (h: string) => new THREE.Color(h), step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SKY = { top: col('#4d9be6'), low: col('#cfe7f5'), duskTop: col('#5b6fb8'), duskLow: col('#ffb978'), nightTop: col('#0a0f2e'), nightLow: col('#2a356b'), greyTop: col('#94a3b1'), greyLow: col('#ccd5db') };
const SUN = { low: col('#ffa65c'), high: col('#fff3dd'), moon: col('#93a8ee'), sky: col('#e6f1ff'), night: col('#6a7cc4'), earth: col('#a59f7c'), dark: col('#3a4270') };
const GRASS = { summer: col('#94a666'), spring: col('#7ea860'), winter: col('#a39c7e') }, WHITE = col('#f3f7fc');
export const mood = { top: col('#000'), low: col('#000'), night: 0, glow: 0, side: 0, snow: 0, up: 0 };
/** Snow on the ground: while it falls and on the day after. */
const cover = (b: Board, m: number) => { const d = Math.floor(m / DAY), w = (k: number) => b.days[((k % b.days.length) + b.days.length) % b.days.length]; return w(d) === 'snow' ? 0.95 : d > 0 && w(d - 1) === 'snow' ? 0.7 : 0; };

const paintSky = new THREE.ShaderMaterial({
  depthWrite: false, depthTest: false, uniforms: { top: { value: mood.top }, low: { value: mood.low }, glow: { value: new THREE.Vector2() }, night: { value: 0 }, wide: { value: 1 } },
  vertexShader: 'varying vec2 u; void main() { u = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
  fragmentShader: `uniform vec3 top, low; uniform vec2 glow; uniform float night, wide; varying vec2 u; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    void main() { float y = smoothstep(0.45, 1.05, u.y); vec3 c = mix(low, top, y); float s = max(0.0, 1.0 - abs(u.x - glow.y) * 1.3); c += vec3(0.75, 0.24, 0.04) * glow.x * s * s * (1.0 - y);
    vec2 g = u * vec2(wide, 1.0) * 46.0, i = floor(g); float r = h(i), d = length(fract(g) - 0.2 - 0.6 * vec2(h(i + 3.1), h(i + 7.7))); c += night * step(0.9, r) * smoothstep(0.07, 0.0, d) * (r - 0.86) * 7.0; gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
    }`,
});
const cutSky = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
const ground = { grass: new THREE.MeshLambertMaterial(), hill: new THREE.MeshLambertMaterial(), far: new THREE.MeshLambertMaterial() }, crown = mat('#5d9638', { rough: 0.95 }).clone(), pines = new THREE.MeshLambertMaterial({ color: '#3f6d46' });
crown.flatShading = true; ground.hill.flatShading = true; ground.far.flatShading = true;

/** Sun, moon and sky follow the clock of the plant. The electric light in the cabin belongs to the lamp. */
export function Light({ board }: { board: Board }) {
  const sun = useRef<THREE.DirectionalLight>(null), sky = useRef<THREE.HemisphereLight>(null), gl = useThree((s) => s.gl), scene = useThree((s) => s.scene), drawn = useRef({ m: -9, n: 0 });
  useLayoutEffect(() => { gl.shadowMap.autoUpdate = false; drawn.current = { m: -9, n: 6 }; }, [gl, board]);
  useEffect(() => { scene.fog = new THREE.Fog('#cfe7f5', 46, 130); return () => { scene.fog = null; }; }, [scene]);
  useFrame(({ size }) => {
    const L = sun.current, H = sky.current; if (!L || !H) return; const t = minute(), m = t % DAY, day = Math.floor(t / DAY), w = board.days[day % board.days.length], s = sunAt(board.season, m), up = s[1], l = lightOf(board.season, w, m, day), c = cloud(w, m, day);
    const d = step(-0.13, 0.2, up), dusk = Math.exp(-(((up - 0.03) / 0.13) ** 2)) * (1 - 0.8 * c), moon = step(0, -0.16, up), snow = cover(board, t);
    mood.top.copy(SKY.nightTop).lerp(SKY.top, d).lerp(SKY.duskTop, dusk * 0.6).lerp(SKY.greyTop, d * c * 0.85); mood.low.copy(SKY.nightLow).lerp(SKY.low, d).lerp(SKY.duskLow, dusk * 0.75).lerp(SKY.greyLow, d * c * 0.85); mood.night = 1 - d; mood.up = up; mood.snow = snow;
    const u = paintSky.uniforms; u.night.value = moon * (1 - c * 0.9); (u.glow.value as THREE.Vector2).set(dusk, s[0] < 0 ? -0.05 : 1.05); u.wide.value = size.width / size.height;
    if (up > 0.005) { L.position.set(s[0] * 40, s[1] * 40, s[2] * 40); L.intensity = 3.5 * (l.beam / 950) ** 0.75; L.color.copy(SUN.low).lerp(SUN.high, step(0.02, 0.4, up)); } else { L.position.set(-14, 30, 20); L.intensity = 0.42 * moon; L.color.copy(SUN.moon); }
    H.intensity = 0.62 + 1.25 * Math.sqrt(l.flat / 900) + 0.35 * c * d; H.color.copy(SUN.night).lerp(SUN.sky, d); H.groundColor.copy(SUN.dark).lerp(SUN.earth, d); scene.environmentIntensity = 0.12 + 0.5 * d; (scene.fog as THREE.Fog | null)?.color.copy(mood.low).multiplyScalar(0.96);
    const grass = GRASS[board.season]; ground.grass.color.copy(grass).lerp(WHITE, snow); ground.hill.color.copy(grass).multiplyScalar(0.8).lerp(WHITE, snow * 0.94); ground.far.color.set('#8aa3bd').lerp(WHITE, 0.15 + snow * 0.5); crown.color.set(board.season === 'winter' ? '#7d8a45' : '#5d9638').lerp(WHITE, snow * 0.5); pines.color.set('#3f6d46').lerp(WHITE, snow * 0.5);
    // Shadows are drawn anew only when the sun has moved or something was built.
    const k = drawn.current; if (Math.abs(t - k.m) > 1.5) { k.m = t; k.n = Math.max(1, k.n); } if (k.n > 0) { k.n--; gl.shadowMap.needsUpdate = true; }
  });
  return <><mesh geometry={geo('sky', cutSky)} material={paintSky} renderOrder={-10} frustumCulled={false} raycast={() => null} />
    <hemisphereLight ref={sky} /><directionalLight ref={sun} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.035} target-position={[-1, 3, -1.5]}><orthographicCamera attach="shadow-camera" args={[-11.5, 11.5, 11.5, -11.5, 5, 90]} /></directionalLight>
    <Environment resolution={64} frames={1}><color attach="background" args={['#a8bcd0']} /><Lightformer intensity={3} position={[0, 6, 8]} rotation={[-0.6, Math.PI, 0]} scale={[14, 5, 1]} /><Lightformer intensity={1.2} position={[-8, 3, 2]} rotation={[0, Math.PI / 2, 0]} scale={[8, 3, 1]} /></Environment></>;
}
/** Falling snow */
export function Flakes({ board }: { board: Board }) {
  const ref = useRef<THREE.Points>(null), g = useMemo(() => { const r = seeded(7), p = new Float32Array(420 * 3); for (let i = 0; i < 420; i++) { p[i * 3] = -13 + r() * 24; p[i * 3 + 1] = r() * 11; p[i * 3 + 2] = 1 + r() * 8; } const x = new THREE.BufferGeometry(); x.setAttribute('position', new THREE.BufferAttribute(p, 3)); return x; }, []);
  useEffect(() => () => g.dispose(), [g]);
  useFrame((_, dt) => { const o = ref.current!; o.visible = board.days[Math.floor(minute() / DAY) % board.days.length] === 'snow'; if (!o.visible) return; const a = g.attributes.position as THREE.BufferAttribute, p = a.array as Float32Array, k = Math.min(0.05, dt); for (let i = 0; i < p.length; i += 3) { p[i + 1] -= k * (1.1 + (i % 7) * 0.12); p[i] += k * 0.35 * Math.sin(p[i + 1] + i); if (p[i + 1] < 0) p[i + 1] += 11; } a.needsUpdate = true; });
  return <points ref={ref} geometry={g} raycast={() => null} frustumCulled={false}><pointsMaterial color="#ffffff" size={0.075} transparent opacity={0.9} depthWrite={false} /></points>;
}

/* ---------- drawn surfaces ---------- */
const planks = (key: string, tone: string, dark: string, rep: [number, number], up = false) => tex(key, 256, 256, (c) => { const r = seeded(11); c.fillStyle = tone; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { c.fillStyle = `rgba(${r() > 0.5 ? '255,235,200' : '90,50,10'},${0.05 + r() * 0.13})`; if (up) c.fillRect(i * 32, 0, 32, 256); else c.fillRect(0, i * 32, 256, 32); c.fillStyle = dark; if (up) c.fillRect(i * 32, 0, 1.6, 256); else { c.fillRect(0, i * 32, 256, 1.6); c.fillRect(r() * 250, i * 32, 1.6, 32); } } }, rep);
const stones = () => tex('stones', 512, 256, (c) => { const r = seeded(23), tone = ['#b8ae9b', '#a59c8b', '#c6bcaa', '#9b9486', '#b0a48c']; c.fillStyle = '#93897a'; c.fillRect(0, 0, 512, 256); for (let y = 0; y < 5; y++) for (let x = -(y % 2) * 30; x < 512;) { const w = 48 + r() * 62; c.fillStyle = tone[Math.floor(r() * 5)]; c.beginPath(); c.roundRect(x + 2.5, y * 51.2 + 2.5, Math.min(w, x + w > 482 ? 512 - x : w) - 5, 46, 11); c.fill(); x += x + w > 482 ? 999 : w; } }, [6, 1]);
const roofTex = () => tex('roof', 256, 256, (c) => { c.fillStyle = '#b4523f'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(60,10,10,0.34)'; c.fillRect(i * 32, 0, 3, 256); c.fillStyle = 'rgba(255,220,200,0.22)'; c.fillRect(i * 32 + 3, 0, 3, 256); } }, [3, 1]);
const lambert = (map: THREE.Texture, color = '#ffffff') => new THREE.MeshLambertMaterial({ map, color });
let skins: Record<'stone' | 'wall' | 'floor' | 'roof' | 'side', THREE.MeshLambertMaterial> | null = null;
const skin = () => (skins ??= { stone: lambert(stones()), wall: lambert(planks('wallplanks', '#ecd9b6', 'rgba(120,80,40,0.5)', [3, 2])), floor: lambert(planks('floorplanks', '#c4935c', 'rgba(70,35,10,0.6)', [3, 2])), roof: lambert(roofTex()), side: lambert(planks('sideplanks', '#c08a52', 'rgba(70,35,10,0.55)', [2, 2], true)) });

/** Hill, terrace, tree and the empty cabin. Only what the engine knows about throws shadows that fall on the panels. */
export function World() {
  const S = skin(), w = CABIN.x[1] - CABIN.x[0], mid = (CABIN.x[0] + CABIN.x[1]) / 2, deep = CABIN.z[1] - CABIN.z[0], back = CABIN.z[0], long = Math.hypot(deep, CABIN.ridge - CABIN.eave) + 0.7;
  const wood = useMemo(() => { const r = seeded(5), l: [V3, number][] = []; for (let i = 0; i < 46; i++) { const x = -40 + r() * 76, z = -14 - r() * 7; l.push([[x, 2.6 + (-z - 12) * 0.34, z], 0.55 + r() * 0.6]); } return l; }, []), trees = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => { const o = new THREE.Object3D(); wood.forEach(([p, s], i) => { o.position.set(p[0], p[1] + s * 1.1, p[2]); o.scale.set(s, s * 1.4, s); o.updateMatrix(); trees.current!.setMatrixAt(i, o.matrix); }); trees.current!.instanceMatrix.needsUpdate = true; }, [wood]);
  const side = useMemo(() => { const s = new THREE.Shape(); s.moveTo(CABIN.z[1] - 0.1, 0); s.lineTo(back, 0); s.lineTo(back, roofAt(back) - 0.13); s.lineTo(CABIN.z[1] - 0.1, roofAt(CABIN.z[1] - 0.1) - 0.13); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4); return g; }, [back]);
  const no = { raycast: () => null };
  return <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 12.5]} material={ground.grass} receiveShadow {...no}><planeGeometry args={[160, 33]} /></mesh>
    {/* The terrace: a wall of stones with level ground behind it. The cabin stands in a gap. */}
    {([[-49, CABIN.x[0] - 0.1, -0.8], [48, CABIN.x[1] + 0.15, -1.7]] as V3[]).map(([far, x, z]) => <group key={x}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(far + x) / 2, TERRACE, z - 5]} material={ground.grass} receiveShadow {...no}><planeGeometry args={[Math.abs(far - x), 10]} /></mesh>
      <mesh position={[(x + (far < 0 ? -16 : 16)) - (far < 0 ? 8 : -8), TERRACE / 2, z]} material={S.stone} receiveShadow {...no}><planeGeometry args={[48, TERRACE]} /></mesh>
      <mesh position={[(x + (far < 0 ? -16 : 16)) - (far < 0 ? 8 : -8), TERRACE + 0.03, z + 0.02]} material={M.stone} receiveShadow {...no}><boxGeometry args={[48, 0.12, 0.34]} /></mesh></group>)}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[mid, TERRACE, back - 3.4]} material={ground.grass} receiveShadow {...no}><planeGeometry args={[9.4, 6.6]} /></mesh>
    {([[-17, 0, -22, 16, 5.6], [6, -0.4, -25, 19, 6.4], [28, -0.3, -22, 15, 5.8], [-40, 0, -26, 18, 7]] as const).map(([x, y, z, a, h]) => <mesh key={x} position={[x, y, z]} scale={[a, h, a * 0.62]} geometry={geo('mound', () => new THREE.IcosahedronGeometry(1, 4))} material={ground.hill} {...no} />)}
    {([[-30, -52, 22, 15], [-8, -60, 26, 19], [16, -56, 22, 14], [36, -62, 28, 20], [-52, -60, 26, 17]] as const).map(([x, z, a, h]) => <mesh key={x} position={[x, h / 2 - 8, z]} rotation={[0, x, 0]} geometry={geo(`peak${a}${h}`, () => new THREE.ConeGeometry(a, h, 7, 1))} material={ground.far} {...no} />)}
    <instancedMesh ref={trees} args={[geo('pine', () => new THREE.ConeGeometry(0.62, 2.1, 7)), pines, wood.length]} {...no} frustumCulled={false} />
    {/* The tree whose shadow the engine calculates */}
    <group>{TREE.crown.map(([p, r]) => <mesh key={r} position={p} scale={r} rotation={[r * 9, r * 5, 0]} geometry={geo('leaves', () => new THREE.IcosahedronGeometry(1, 2))} material={crown} castShadow receiveShadow {...no} />)}<C a={0.13} b={0.24} h={3} p={[TREE.at[0], TERRACE + 1.5, TREE.at[2]]} r={[0, 0, 0]} m={M.woodDark} seg={9} /></group>
    {/* Cabin */}
    <mesh position={[mid, FLOOR / 2, (CABIN.z[1] + back) / 2 + 0.1]} material={S.floor} receiveShadow {...no}><boxGeometry args={[w + 0.24, FLOOR, deep + 0.5]} /></mesh>
    <mesh position={[mid, (CABIN.ridge - 0.1) / 2, WALL - 0.06]} material={S.wall} castShadow receiveShadow {...no}><boxGeometry args={[w, CABIN.ridge - 0.1, 0.12]} /></mesh>
    {CABIN.x.map((x, i) => <mesh key={x} geometry={side} position={[x + (i ? 0.12 : 0), 0, 0]} rotation={[0, -Math.PI / 2, 0]} material={S.side} castShadow receiveShadow {...no} />)}
    <mesh position={[mid, (CABIN.eave + CABIN.ridge) / 2 - 0.02 + 0.02, (CABIN.z[0] + CABIN.z[1]) / 2 + 0.05]} rotation={[(SLOPE * Math.PI) / 180, 0, 0]} material={S.roof} castShadow receiveShadow {...no}><boxGeometry args={[w + 0.75, 0.1, long]} /></mesh>
    {[CABIN.x[0] + 0.02, CABIN.x[1] - 0.02].map((x) => <R key={x} s={[0.2, 4.2, 0.2]} p={[x, 2.1, CABIN.z[1] - 0.1]} m={M.woodDark} />)}
    <R s={[w + 0.3, 0.2, 0.16]} p={[mid, CABIN.eave - 0.22, CABIN.z[1] - 0.05]} m={M.woodDark} />
    {/* Furniture: a board behind the controller, a table, a shelf and a carpet */}
    <R s={[3.76, 1.62, 0.05]} p={[3.23, 1.86, WALL + 0.02]} m={mat('#dfe5ec', { rough: 0.8 })} q={0.02} />
    <R s={[1.72, 0.07, 0.86]} p={[6.66, 0.9, -3.42]} m={M.wood} /><Many at={[[5.9, 0.48, -3.78], [7.42, 0.48, -3.78], [5.9, 0.48, -3.06], [7.42, 0.48, -3.06]]} s={[0.08, 0.78, 0.08]} m={M.woodDark} />
    <R s={[1.1, 0.06, 0.42]} p={[6.2, 1.56, -3.68]} m={M.wood} /><Many at={[[5.85, 1.46, -3.72], [6.55, 1.46, -3.72]]} s={[0.05, 0.16, 0.3]} m={M.woodDark} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.6, FLOOR + 0.012, -1.3]} receiveShadow material={mat('#5a48c8', { rough: 0.95 })} {...no}><planeGeometry args={[2.5, 1.35]} /></mesh><mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.6, FLOOR + 0.018, -1.3]} receiveShadow material={mat('#efe6d2', { rough: 0.95 })} {...no}><planeGeometry args={[2.2, 1.06]} /></mesh><mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.6, FLOOR + 0.024, -1.3]} receiveShadow material={mat('#d9604a', { rough: 0.95 })} {...no}><planeGeometry args={[1.9, 0.76]} /></mesh>
    <B s={[1.9, 0.045, 0.72]} p={[3.14, FLOOR + 0.02, -3.42]} m={M.woodDark} />
  </group>;
}
export const lampOn = () => { const { sim } = live; if (!sim) return false; for (const [id, d] of sim.now.devices) if (d.on && d.powered && sim.board.parts.find((p) => p.id === id)?.kind === 'lamp') return true; return false; };
