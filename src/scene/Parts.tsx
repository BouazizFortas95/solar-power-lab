import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Board, Kind, Part } from '../engine/types';
import { isBattery, isControl, isPanel, onRoof, pinsOf, SHEET, signOf } from '../engine/parts';
import { axes, SIZE, TERRACE } from '../engine/site';
import { DAY } from '../engine/sun';
import { live } from '../store/game';
import { B, C, G, geo, M, mat, Many, R, row, tex } from './kitlib';
import { baseOf, boxOf, pinAt, type V3 } from './layout';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** What the running plant says about a part at this moment */
const device = (id: string) => live.sim?.now.devices.get(id), runs = (id: string) => { const d = device(id); return !!d && d.on && d.powered; };
/** A material of its own for something that lights up. `level` is asked for with every picture. */
function useGlow(color: string, glow: string, level: () => number) { const m = useMemo(() => new THREE.MeshStandardMaterial({ color, emissive: glow, emissiveIntensity: 0, roughness: 0.4 }), [color, glow]), at = useRef(0); useEffect(() => () => m.dispose(), [m]); useFrame((_, dt) => { const to = level(); at.current += (to - at.current) * Math.min(1, dt * 14); m.emissiveIntensity = at.current; }); return m; }

/* ---------- terminals ---------- */
const plus = () => tex('plus', 32, 32, (c) => { c.fillStyle = '#fff'; c.fillRect(13, 5, 6, 22); c.fillRect(5, 13, 22, 6); }), minus = () => tex('minus', 32, 32, (c) => { c.fillStyle = '#fff'; c.fillRect(5, 13, 22, 6); });
/** A screw terminal in the colour of its sign */
function Pin({ p, pin }: { p: Part; pin: string }) {
  const at = pinAt(p, pin), s = signOf(`x.${pin}`), top = isBattery(p.kind) || (p.kind !== 'fuse' && !isControl(p.kind) && !isPanel(p.kind)), q = useMemo(() => { if (!isPanel(p.kind)) return undefined; const { n, u, v } = axes(p); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...n))); }, [p]);
  return <group position={at} quaternion={q}><group rotation={top && !isPanel(p.kind) ? [-0.75, 0, 0] : [0, 0, 0]}>
    <C a={0.082} h={0.1} m={s > 0 ? M.red : s < 0 ? M.dark : M.brass} seg={18} /><C a={0.1} h={0.045} p={[0, 0, -0.03]} m={M.steel} seg={18} noShadow />
    {s !== 0 && <mesh position={[0, 0, 0.052]} geometry={geo('sign', () => new THREE.PlaneGeometry(0.115, 0.115))} material={s > 0 ? mat('#ffffff', { map: plus(), opacity: 1 }) : mat('#ffffff', { map: minus(), opacity: 1 })} raycast={() => null} />}</group></group>;
}

/* ---------- panel ---------- */
const cells = (kind: 'small' | 'large') => { const nx = kind === 'small' ? 4 : 6, ny = kind === 'small' ? 9 : 10; return tex(`cells${kind}`, nx * 64, ny * 64, (c, w, h) => { c.fillStyle = '#e4e9f2'; c.fillRect(0, 0, w, h); for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) { const g = c.createLinearGradient(x * 64, y * 64, x * 64 + 64, y * 64 + 64); g.addColorStop(0, '#1c2c70'); g.addColorStop(1, '#25388a'); c.fillStyle = g; c.beginPath(); c.roundRect(x * 64 + 2, y * 64 + 2, 60, 60, 9); c.fill(); c.fillStyle = 'rgba(220,228,250,0.55)'; c.fillRect(x * 64 + 21, y * 64 + 2, 1.6, 60); c.fillRect(x * 64 + 42, y * 64 + 2, 1.6, 60); } }); };
const dustTex = () => tex('dust', 128, 192, (c) => { let r = 9; const n = () => (r = (r * 16807) % 2147483647) / 2147483647; c.fillStyle = '#c0a878'; c.fillRect(0, 0, 128, 192); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${n() > 0.5 ? '232,214,170' : '120,96,56'},0.28)`; c.beginPath(); c.ellipse(n() * 128, n() * 192, 3 + n() * 13, 2 + n() * 7, n() * 3, 0, 7); c.fill(); } });
function PanelPart({ p }: { p: Part }) {
  const kind = p.kind as 'small' | 'large', [w, h] = SIZE[kind], c = baseOf(p.at), roof = onRoof(p), q = useMemo(() => { const { n, u, v } = axes(p); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...n))); }, [p]);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ map: cells(kind), roughness: 0.16, metalness: 0.35, envMapIntensity: 1.5 }), [kind]), dust = useMemo(() => new THREE.MeshStandardMaterial({ map: dustTex(), roughness: 1, transparent: true, depthWrite: false }), []), snow = useRef<THREE.Mesh>(null), film = useRef<THREE.Mesh>(null);
  useEffect(() => () => glass.dispose(), [glass]); useEffect(() => () => dust.dispose(), [dust]);
  useFrame(() => { const s = live.sim?.snow.get(p.id) ?? p.snow ?? 0, k = snow.current!, f = film.current!; k.visible = s > 0.03; k.scale.set(w * 0.99, h * 0.99 * Math.min(1, 0.35 + s * 0.7), 0.03 + 0.11 * s); k.position.set(0, -h / 2 + k.scale.y / 2, 0.02 + k.scale.z / 2); f.visible = (p.dust ?? 0) > 0.01; dust.opacity = Math.min(0.94, (p.dust ?? 0) * 1.35); });
  const n = SHEET[kind].groups, tall = c[1] - TERRACE;
  return <>
    <group position={c} quaternion={q}>
      <R s={[w, h, 0.07]} p={[0, 0, -0.012]} m={M.alu} q={0.015} /><mesh position={[0, 0, 0.0245]} scale={[w - 0.07, h - 0.07, 1]} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} material={glass} receiveShadow />
      <mesh ref={film} position={[0, 0, 0.029]} scale={[w - 0.07, h - 0.07, 1]} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} material={dust} receiveShadow raycast={() => null} />
      <mesh ref={snow} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} material={mat('#f6faff', { rough: 0.9 })} receiveShadow raycast={() => null} />
      <R s={[0.74, 0.17, 0.05]} p={[0, -h / 2 + 0.1, 0.035]} m={M.plastic} q={0.02} />
      {/* The rows with a bypass diode of their own */}
      {Array.from({ length: n - 1 }, (_, i) => <B key={i} s={[0.012, h - 0.09, 0.004]} p={[((i + 1) / n - 0.5) * w, 0, 0.026]} m={M.alu} noShadow />)}
      {roof ? <Many at={[[-w * 0.36, h * 0.36, -0.09], [w * 0.36, h * 0.36, -0.09], [-w * 0.36, -h * 0.36, -0.09], [w * 0.36, -h * 0.36, -0.09]]} s={[0.07, 0.07, 0.12]} m={M.darkSteel} /> : <B s={[w * 0.8, 0.07, 0.06]} p={[0, 0, -0.08]} m={M.darkSteel} />}
    </group>
    {!roof && <><C a={0.055} h={tall - 0.06} p={[c[0], TERRACE + tall / 2 - 0.06, c[2] - 0.1]} r={[0, 0, 0]} m={M.darkSteel} seg={12} /><C a={0.3} b={0.36} h={0.1} p={[c[0], TERRACE + 0.05, c[2] - 0.1]} r={[0, 0, 0]} m={M.stone} seg={18} /></>}
  </>;
}

/* ---------- controller, battery, fuse ---------- */
/** Sun, battery and lamp above the terminals they belong to */
const signs = (dark: boolean) => tex(`signs${dark}`, 768, 128, (c) => {
  c.strokeStyle = c.fillStyle = dark ? '#dfe4ff' : '#1d2048'; c.lineWidth = 8; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.arc(128, 64, 17, 0, 7); c.fill(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; c.beginPath(); c.moveTo(128 + Math.cos(a) * 30, 64 + Math.sin(a) * 30); c.lineTo(128 + Math.cos(a) * 42, 64 + Math.sin(a) * 42); c.stroke(); }
  c.strokeRect(344, 44, 80, 48); c.fillRect(356, 30, 14, 12); c.fillRect(398, 30, 14, 12); c.beginPath(); c.moveTo(356, 68); c.lineTo(376, 68); c.moveTo(366, 58); c.lineTo(366, 78); c.moveTo(394, 68); c.lineTo(412, 68); c.stroke();
  c.beginPath(); c.arc(640, 54, 28, 2.5, 0.64); c.lineTo(654, 92); c.lineTo(626, 92); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(630, 106); c.lineTo(650, 106); c.stroke();
});
const LAMP: Record<string, string> = { charge: '#38d07a', full: '#38d07a', night: '#6f86ff', noBattery: '#ffb400', none: '#ffb400', reversed: '#ff3b2e', overvolt: '#ff3b2e' };
function Controller({ p }: { p: Part }) {
  const c = baseOf('C'), big = p.kind === 'mppt', state = useMemo(() => new THREE.MeshStandardMaterial({ color: '#222', emissiveIntensity: 2.2 }), []), load = useMemo(() => new THREE.MeshStandardMaterial({ color: '#222', emissiveIntensity: 2 }), []), bar = useRef<THREE.Mesh>(null), glow = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f5a31a', toneMapped: false }), []);
  useEffect(() => () => { state.dispose(); load.dispose(); glow.dispose(); }, [state, load, glow]);
  useFrame(() => { const ctl = live.sim?.now.ctl; if (!ctl) return; const blink = !calm && (ctl.state === 'reversed' || ctl.state === 'overvolt' || ctl.cut) && performance.now() % 900 > 450; state.emissive.set(blink && !ctl.cut ? '#000' : LAMP[ctl.state]); load.emissive.set(ctl.state === 'noBattery' || ctl.state === 'none' ? '#111' : ctl.cut ? (blink ? '#000' : '#ff3b2e') : '#38d07a'); const w = Math.min(1, (ctl.inV * ctl.inA) / 300); bar.current!.scale.x = Math.max(0.001, w * 0.62); bar.current!.position.x = -0.31 + (w * 0.62) / 2; });
  return <group position={c}>
    {big && <Many at={row(15, [-0.84, 0.44, -0.01], [0.12, 0, 0])} s={[0.035, 0.12, 0.22]} m={M.darkSteel} />}
    <R s={[1.9, 0.86, 0.24]} m={big ? mat('#2c3160', { rough: 0.45, metal: 0.2 }) : mat('#8fa3c4', { rough: 0.5 })} q={0.05} />
    <R s={[1.84, 0.2, 0.06]} p={[0, -0.36, 0.11]} m={M.plastic} q={0.02} />
    <mesh position={[0, -0.16, 0.1215]} geometry={geo('signs', () => new THREE.PlaneGeometry(1.8, 0.3))} material={mat('#ffffff', { map: signs(big), opacity: 1 })} raycast={() => null} />
    <R s={[0.74, 0.3, 0.03]} p={[0, 0.2, 0.115]} m={mat('#0f1330', { rough: 0.2 })} q={0.012} /><mesh ref={bar} position={[0, 0.2, 0.133]} scale={[0.4, 0.13, 1]} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} material={glow} raycast={() => null} />
    <C a={0.055} h={0.05} p={[-0.62, 0.2, 0.12]} m={state} noShadow /><C a={0.055} h={0.05} p={[0.62, 0.2, 0.12]} m={load} noShadow />
  </group>;
}
function BatteryPart({ p }: { p: Part }) {
  const c = baseOf(p.at), li = p.kind === 'lithium', ref = useRef<THREE.Mesh>(null), fill = useMemo(() => new THREE.MeshBasicMaterial({ color: '#2fc99f', toneMapped: false }), []); useEffect(() => () => fill.dispose(), [fill]);
  useFrame(() => { const q = live.sim?.charge.get(p.id) ?? 0, m = ref.current!; m.scale.x = Math.max(0.001, q * 0.92); m.position.x = -0.46 + (q * 0.92) / 2; fill.color.set(q < (li ? 0.12 : 0.4) ? '#ff6a4d' : '#2fc99f'); });
  return <group position={c}><R s={[1.2, li ? 0.76 : 0.72, 0.66]} p={[0, li ? 0.38 : 0.36, 0]} m={li ? mat('#e8ecf4', { rough: 0.4 }) : mat('#3d4668', { rough: 0.6 })} q={0.05} />{!li && <><R s={[1.24, 0.1, 0.7]} p={[0, 0.73, 0]} m={mat('#2e3553', { rough: 0.6 })} q={0.03} /><Many at={row(6, [-0.4, 0.785, 0.1], [0.16, 0, 0])} s={[0.09, 0.03, 0.09]} m={M.dark} /></>}
    {li && <R s={[1.21, 0.11, 0.67]} p={[0, 0.13, 0]} m={mat('#0b8f74', { rough: 0.5 })} q={0.03} />}
    <R s={[1.0, 0.24, 0.03]} p={[0, 0.42, 0.33]} m={mat('#10142e', { rough: 0.3 })} q={0.012} /><mesh ref={ref} position={[0, 0.42, 0.347]} scale={[0.9, 0.15, 1]} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} material={fill} raycast={() => null} /><Many at={row(9, [-0.368, 0.42, 0.348], [0.092, 0, 0])} s={[0.012, 0.16, 0.004]} m={mat('#10142e', { rough: 0.3 })} />
    <Many at={[[-0.35, 0.79, 0], [0.35, 0.79, 0]]} s={[0.2, 0.07, 0.2]} m={M.plastic} /></group>;
}
const STRIP: Record<number, string> = { 5: '#c8a26a', 10: '#d8402e', 15: '#3a7fd0', 20: '#f0c419', 30: '#3aa05a', 40: '#e07a2a' };
function Fuse({ p }: { p: Part }) {
  const c = baseOf(p.at), amp = p.amp ?? 20, whole = useRef<THREE.Group>(null), broken = useRef<THREE.Group>(null), body = mat(STRIP[amp] ?? '#f0c419', { rough: 0.3 });
  useFrame(() => { const bad = live.sim?.blown.has(p.id) ?? !!p.blown; whole.current!.visible = !bad; broken.current!.visible = bad; });
  const label = tex(`amp${amp}`, 128, 64, (x) => { x.fillStyle = [15, 30, 10].includes(amp) ? '#fff' : '#1d2048'; x.font = '700 50px "Fustat Variable", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(`${amp} A`, 64, 35); });
  return <group position={c}><R s={[0.74, 0.22, 0.09]} p={[0, 0, -0.02]} m={M.plastic} q={0.03} /><R s={[0.36, 0.25, 0.11]} p={[0, 0.02, 0.06]} m={body} q={0.03} />
    <group ref={whole}><mesh position={[0, 0.02, 0.1165]} geometry={geo('amp', () => new THREE.PlaneGeometry(0.34, 0.17))} material={mat('#ffffff', { map: label, opacity: 1 })} raycast={() => null} /></group>
    <group ref={broken}><R s={[0.3, 0.19, 0.012]} p={[0, 0.02, 0.114]} m={mat('#241a18', { rough: 0.9 })} q={0.005} /><B s={[0.19, 0.03, 0.01]} p={[-0.02, 0.02, 0.124]} r={[0, 0, 0.7]} m={mat('#ff6a4d', { emissive: '#ff3b1e', glow: 0.8 })} noShadow /><B s={[0.19, 0.03, 0.01]} p={[-0.02, 0.02, 0.124]} r={[0, 0, -0.7]} m={mat('#ff6a4d', { emissive: '#ff3b1e', glow: 0.8 })} noShadow /></group></group>;
}

/* ---------- devices ---------- */
function Lamp({ p }: { p: Part }) {
  const c = baseOf('lamp'), bulb = useGlow('#fff3d6', '#ffd48a', () => (runs(p.id) ? 3.2 : 0)), light = useRef<THREE.PointLight>(null);
  useFrame((_, dt) => { const l = light.current!, to = runs(p.id) ? 26 : 0; l.intensity += (to - l.intensity) * Math.min(1, dt * 9); });
  return <group position={c}><R s={[0.46, 0.2, 0.06]} p={[0, 0.12, 0.02]} m={M.plastic} q={0.025} /><C a={0.022} h={0.34} p={[0, 0.02, 0.2]} r={[Math.PI / 2 - 0.3, 0, 0]} m={M.brass} seg={10} /><C a={0.13} b={0.29} h={0.26} p={[0, -0.12, 0.34]} r={[0, 0, 0]} m={mat('#f0a000', { rough: 0.5, side: THREE.DoubleSide })} /><mesh position={[0, -0.25, 0.34]} geometry={geo('bulb', () => new THREE.SphereGeometry(0.125, 18, 12))} material={bulb} /><pointLight ref={light} position={[-1.2, -0.25, 1.5]} color="#ffcf8f" distance={9} decay={1.5} intensity={0} /></group>;
}
function Fridge({ p }: { p: Part }) {
  const c = baseOf('fridge'), led = useGlow('#333', '#38d07a', () => (runs(p.id) ? 2.5 : 0)), body = useRef<THREE.Group>(null);
  // While its motor turns, the refrigerator trembles a little.
  useFrame(() => { body.current!.position.x = !calm && (device(p.id)?.watt ?? 0) > 5 ? Math.sin(performance.now() / 17) * 0.0035 : 0; });
  return <group position={c}><group ref={body}><R s={[0.84, 1.66, 0.74]} p={[0, 0.85, -0.03]} m={mat('#e9f0f2', { rough: 0.35 })} q={0.07} /><R s={[0.8, 0.46, 0.06]} p={[0, 1.41, 0.36]} m={mat('#f7fafb', { rough: 0.3 })} q={0.05} /><R s={[0.8, 1.06, 0.06]} p={[0, 0.62, 0.36]} m={mat('#f7fafb', { rough: 0.3 })} q={0.05} /><R s={[0.045, 0.26, 0.06]} p={[-0.3, 1.38, 0.42]} m={M.steel} q={0.02} /><R s={[0.045, 0.42, 0.06]} p={[-0.3, 0.86, 0.42]} m={M.steel} q={0.02} /><C a={0.026} h={0.02} p={[0.3, 1.56, 0.395]} m={led} noShadow /></group><Many at={[[-0.3, 0.02, 0.2], [0.3, 0.02, 0.2]]} s={[0.1, 0.05, 0.1]} m={M.plastic} /></group>;
}
function Router({ p }: { p: Part }) {
  const c = baseOf('router'), led = useGlow('#222', '#53d8ff', () => (runs(p.id) ? (calm || Math.sin(performance.now() / 90) > -0.2 ? 3 : 0.7) : 0)), on = useGlow('#222', '#38d07a', () => (runs(p.id) ? 2.5 : 0));
  return <group position={[c[0], c[1] - 0.13, c[2]]}><R s={[0.6, 0.12, 0.34]} p={[0, 0.07, 0.06]} m={M.plastic} q={0.03} />{[-0.24, 0.24].map((x) => <C key={x} a={0.018} h={0.42} p={[x * 1.12, 0.3, -0.08]} r={[0, 0, -x * 0.6]} m={M.plastic} seg={8} />)}<C a={0.017} h={0.02} p={[-0.05, 0.09, 0.235]} m={on} noShadow /><C a={0.017} h={0.02} p={[0.05, 0.09, 0.235]} m={led} noShadow /></group>;
}
const page = () => tex('page', 256, 160, (c) => { c.fillStyle = '#f7f9ff'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#5a48c8'; c.fillRect(0, 0, 256, 22); c.fillStyle = '#c9cfe6'; for (let i = 0; i < 5; i++) c.fillRect(18, 40 + i * 15, 90 - ((i * 37) % 40), 6); c.fillStyle = '#f0a000'; [22, 48, 74, 60, 30].forEach((h, i) => c.fillRect(136 + i * 21, 130 - h, 15, h)); });
function Laptop({ p }: { p: Part }) {
  const c = baseOf('laptop'), m = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0d1026', emissive: '#ffffff', emissiveMap: page(), emissiveIntensity: 0, roughness: 0.25 }), []); useEffect(() => () => m.dispose(), [m]); useFrame(() => { m.emissiveIntensity = runs(p.id) ? 0.95 : 0; });
  return <group position={c}><R s={[0.62, 0.035, 0.42]} p={[0, 0.02, 0.1]} m={M.steel} q={0.012} /><Many at={Array.from({ length: 33 }, (_, i): V3 => [-0.25 + (i % 11) * 0.05, 0.04, 0.02 + Math.floor(i / 11) * 0.06])} s={[0.04, 0.008, 0.045]} m={M.plastic} /><G p={[0, 0.03, -0.1]} r={[-0.22, 0, 0]}><R s={[0.62, 0.42, 0.025]} p={[0, 0.21, 0]} m={M.steel} q={0.01} /><mesh position={[0, 0.215, 0.0135]} geometry={geo('screen', () => new THREE.PlaneGeometry(0.57, 0.36))} material={m} raycast={() => null} /></G><R s={[0.44, 0.05, 0.1]} p={[0, 0.02, 0.44]} m={M.plastic} q={0.015} /></group>;
}
function Fan({ p }: { p: Part }) {
  const c = baseOf('fan'), ref = useRef<THREE.Group>(null), v = useRef(0); useFrame((_, dt) => { v.current += ((runs(p.id) ? 16 : 0) - v.current) * Math.min(1, dt * 2); if (!calm) ref.current!.rotation.z -= v.current * Math.min(0.05, dt); });
  return <group position={c}><C a={0.17} h={0.04} p={[0, 0.02, 0]} r={[0, 0, 0]} m={M.plastic} /><C a={0.025} h={0.28} p={[0, 0.17, 0]} r={[0, 0, 0]} m={M.steel} seg={10} /><G p={[0, 0.45, 0.05]}><C a={0.06} h={0.16} p={[0, 0, -0.07]} m={M.plastic} /><group ref={ref}>{[0, 1, 2, 3].map((i) => <G key={i} r={[0, 0, (i * Math.PI) / 2]}><R s={[0.1, 0.19, 0.012]} p={[0.02, 0.12, 0.03]} r={[0, 0.5, 0]} m={mat('#5a48c8', { rough: 0.4 })} q={0.005} /></G>)}</group>{[0.25, 0.17].map((r) => <mesh key={r} position={[0, 0, 0.055]} geometry={geo(`cage${r}`, () => new THREE.TorusGeometry(r, 0.009, 6, 28))} material={M.steel} />)}<Many at={[[0, 0, 0.055]]} s={[0.5, 0.012, 0.012]} m={M.steel} /><Many at={[[0, 0, 0.055]]} s={[0.012, 0.5, 0.012]} m={M.steel} /></G><R s={[0.44, 0.05, 0.1]} p={[0, 0.02, 0.42]} m={M.plastic} q={0.015} /></group>;
}
function Heater({ p }: { p: Part }) {
  const c = baseOf('heater'), bar = useGlow('#6b2e22', '#ff4b14', () => (runs(p.id) ? 2.6 : 0)), light = useRef<THREE.PointLight>(null); useFrame((_, dt) => { const l = light.current!; l.intensity += ((runs(p.id) ? 5 : 0) - l.intensity) * Math.min(1, dt * 3); });
  return <group position={c}><R s={[0.98, 0.62, 0.26]} p={[0, 0.42, 0]} m={mat('#c9ced8', { rough: 0.4, metal: 0.3 })} q={0.06} /><B s={[0.86, 0.44, 0.02]} p={[0, 0.42, 0.125]} m={mat('#2a2430', { rough: 0.5 })} noShadow />{[0.3, 0.42, 0.54].map((y) => <C key={y} a={0.028} h={0.8} p={[0, y, 0.15]} r={[0, 0, Math.PI / 2]} m={bar} seg={10} noShadow />)}<Many at={row(8, [-0.35, 0.42, 0.19], [0.1, 0, 0])} s={[0.012, 0.46, 0.012]} m={M.steel} /><Many at={[[-0.36, 0.06, 0], [0.36, 0.06, 0]]} s={[0.1, 0.12, 0.34]} m={M.plastic} /><R s={[0.46, 0.05, 0.14]} p={[0, 0.745, 0]} m={M.plastic} q={0.015} /><pointLight ref={light} position={[0, 0.5, 0.9]} color="#ff7a3c" distance={3.5} intensity={0} /></group>;
}
const water = new THREE.MeshStandardMaterial({ color: '#4fb4e6', roughness: 0.12, metalness: 0.1 }), stream = new THREE.MeshStandardMaterial({ color: '#8fd4f5', roughness: 0.1, transparent: true, opacity: 0.85 });
/** Litres that make the basin full. More water runs over its rim. */
const FULL = 4000;
function Pump({ p }: { p: Part }) {
  const c = baseOf('pump'), jet = useRef<THREE.Mesh>(null), pool = useRef<THREE.Mesh>(null), rod = useRef<THREE.Group>(null);
  useFrame(() => { const { sim } = live, w = device(p.id)?.watt ?? 0, day = sim?.days[Math.floor(sim.t / DAY)], k = Math.min(1, w / 60), t = performance.now(); jet.current!.visible = w > 1.5; jet.current!.scale.set(0.35 + 0.65 * k + (calm ? 0 : 0.05 * Math.sin(t / 60)), 1, 0.35 + 0.65 * k); pool.current!.position.y = 0.08 + 0.42 * Math.min(1, (day?.litres ?? 0) / FULL); rod.current!.rotation.y = calm ? 0 : (t / 1000) * 12 * k; });
  return <group position={c}>
    <mesh position={[0.58, 0.29, 0]} geometry={geo('well', () => new THREE.CylinderGeometry(0.5, 0.54, 0.58, 20, 1, true))} material={mat('#a79d8b', { rough: 0.95, side: THREE.DoubleSide })} castShadow receiveShadow /><mesh position={[0.58, 0.59, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={geo('rim', () => new THREE.TorusGeometry(0.49, 0.06, 8, 24))} material={M.stone} castShadow />
    <C a={0.44} h={0.05} p={[0.58, 0.55, 0]} r={[0, 0, 0]} m={M.woodDark} />
    <C a={0.17} h={0.42} p={[0.58, 0.8, 0]} r={[0, 0, 0]} m={mat('#2f7fc4', { rough: 0.4 })} /><group ref={rod} position={[0.58, 1.02, 0]}><Many at={[[0, 0, 0]]} s={[0.26, 0.035, 0.07]} m={M.steel} /></group><R s={[0.5, 0.2, 0.06]} p={[0.58, 0.98, 0.1]} m={M.plastic} q={0.02} />
    <C a={0.045} h={0.95} p={[0.02, 0.86, 0]} r={[0, 0, Math.PI / 2]} m={M.steel} seg={12} /><C a={0.045} h={0.12} p={[-0.45, 0.82, 0]} r={[0, 0, 0]} m={M.steel} seg={12} />
    <mesh ref={jet} position={[-0.45, 0.46, 0]} geometry={geo('jet', () => new THREE.CylinderGeometry(0.035, 0.055, 0.62, 10))} material={stream} raycast={() => null} />
    <R s={[1.16, 0.08, 1.1]} p={[-0.62, 0.04, 0]} m={M.stone} q={0.03} />{([[-1.16, 0, 0.1, 1.1], [-0.08, 0, 0.1, 1.1], [-0.62, 0.5, 1.16, 0.1], [-0.62, -0.5, 1.16, 0.1]] as const).map(([x, z, a, b]) => <R key={`${x}${z}`} s={[a, 0.56, b]} p={[x, 0.28, z]} m={mat('#b9b0a0', { rough: 0.95 })} q={0.025} />)}
    <mesh ref={pool} position={[-0.62, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={geo('pool', () => new THREE.PlaneGeometry(1, 0.92))} material={water} receiveShadow raycast={() => null} />
  </group>;
}
const BODY: Record<Kind, (x: { p: Part }) => React.ReactNode> = { small: PanelPart, large: PanelPart, pwm: Controller, mppt: Controller, lead: BatteryPart, lithium: BatteryPart, fuse: Fuse, lamp: Lamp, fridge: Fridge, router: Router, laptop: Laptop, fan: Fan, heater: Heater, pump: Pump };
const One = memo(({ p }: { p: Part }) => { const X = BODY[p.kind]; return <group><X p={p} />{pinsOf(p.kind).map((n) => <Pin key={n} p={p} pin={n} />)}</group>; });

/* ---------- areas for the pointer, and frames ---------- */
export interface Hands { down: (id: string, e: ThreeEvent<PointerEvent>) => void; over: (id: string | null) => void }
const clear = new THREE.MeshBasicMaterial({ visible: false });
/** Middle, size and direction of the space around a part. Panels are turned, everything else stands straight. */
export function hull(p: Part): { c: V3; s: V3; q?: THREE.Quaternion } { if (!isPanel(p.kind)) return boxOf(p.kind, p.at); const { n, u, v } = axes(p), [w, h] = SIZE[p.kind]; return { c: baseOf(p.at), s: [w + 0.06, h + 0.06, 0.16], q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...n))) }; }
export function Frame({ p, m, t = 0.035 }: { p: Part; m: THREE.Material; t?: number }) {
  const { c, s, q } = useMemo(() => hull(p), [p]), [a, b, d] = [s[0] / 2, s[1] / 2, s[2] / 2], g = geo('box', () => new THREE.BoxGeometry(1, 1, 1)), no = { raycast: () => null, renderOrder: 6 };
  return <group position={c} quaternion={q}>{[-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [<mesh key={`x${i}${j}`} position={[0, i * b, j * d]} scale={[s[0] + t, t, t]} geometry={g} material={m} {...no} />, <mesh key={`y${i}${j}`} position={[i * a, 0, j * d]} scale={[t, s[1] + t, t]} geometry={g} material={m} {...no} />, <mesh key={`z${i}${j}`} position={[i * a, j * b, 0]} scale={[t, t, s[2] + t]} geometry={g} material={m} {...no} />]))}</group>;
}
function Touch({ p, hands }: { p: Part; hands: Hands }) { const { c, s, q } = useMemo(() => hull(p), [p]); return <mesh userData={{ part: p.id }} position={c} quaternion={q} scale={s} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} material={clear} onPointerDown={(e) => hands.down(p.id, e)} onPointerOver={(e) => { e.stopPropagation(); hands.over(p.id); }} onPointerOut={() => hands.over(null)} />; }
export function Parts({ board, hands }: { board: Board; hands?: Hands }) { return <>{board.parts.map((p) => <group key={p.id}><One p={p} />{hands && <Touch p={p} hands={hands} />}</group>)}</>; }
