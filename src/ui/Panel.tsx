import { useEffect, type ReactNode } from 'react';
import type { Board, Cable, Device, Kind, Part, Place } from '../engine/types';
import { AMPS, BATTERIES, BEARS, cableOf, CONTROLS, GAUGES, isBattery, isControl, isDevice, isPanel, keyOf, lengthOf, LOAD, ohmsOf, onRoof, PANELS, partOf, pinsOf, places, PRICE, split } from '../engine/parts';
import { suits, terminals } from '../engine/board';
import { offers, type Tool } from '../engine/tiers';
import { SLOPE } from '../engine/site';
import { DAY } from '../engine/sun';
import { wantOf } from '../engine/sim';
import { chosen, freeFor, kitOf, live, minute, missionOf, selected, useGame, usePulse, wanted } from '../store/game';
import { partName, pinName, placeName, refName, say, whenText } from '../i18n';
import { Icon, N, Sign, useLanding, useT } from './common';

const Title = ({ children, className = '' }: { children: ReactNode; className?: string }) => { const ref = useLanding<HTMLHeadingElement>(); return <h2 ref={ref} tabIndex={-1} className={className}>{children}</h2>; };
const Close = () => { const T = useT(), set = useGame((s) => s.set); return <button className="icon-btn -me-2 -mt-1.5" aria-label={T.ui.close} onClick={() => set({ sel: null })}><Icon n="close" /></button>; };
/** Whether the open level already shows a part of the panel. Outside the ladder everything is there. */
const useOffer = () => { const s = useGame((g) => g.s); return (x: Tool) => !s || offers(s, x); };
const one = (v: number) => (Math.abs(v) < 0.05 ? '0' : Math.abs(v) < 20 ? v.toFixed(1) : String(Math.round(v)));
const Num = ({ v, u }: { v: string; u: string }) => <span dir="ltr" className="font-bold whitespace-nowrap"><N>{v}</N><span className="font-medium"> {u}</span></span>;
/** Meters: name and value, two in a row */
type Row = [string, string, string];
const Meters = ({ list }: { list: Row[] }) => <dl className="grid grid-cols-2 gap-x-6 text-[15px]">{list.map(([k, v, u]) => <div key={k} className="flex items-baseline justify-between gap-2 border-t border-line py-1.5"><dt className="leading-tight text-mute">{k}</dt><dd><Num v={v} u={u} /></dd></div>)}</dl>;
const H3 = ({ children }: { children: ReactNode }) => <h3 className="mb-1.5 text-sm font-semibold text-mute">{children}</h3>;
const Alarm = ({ children }: { children: ReactNode }) => <p className="flex items-start gap-2 rounded-lg bg-[#fdeceb] px-3 py-2 leading-snug font-semibold text-bad"><Icon n="warn" className="mt-0.5 size-5" />{children}</p>;
const Slide = ({ name, text, min, max, v, run }: { name: string; text: string; min: number; max: number; v: number; run: (v: number) => void }) => <label className="grid"><span className="flex items-baseline justify-between text-sm font-semibold text-mute">{name}<span className="text-base font-bold text-ink">{text}</span></span><input type="range" dir="ltr" className="h-8 w-full" min={min} max={max} step={5} value={v} aria-valuetext={text} onChange={(e) => run(Number(e.target.value))} /></label>;

function PanelBox({ p }: { p: Part }) {
  const T = useT(), has = useOffer(), { lang, act } = useGame(), n = live.sim?.now.panels.get(p.id), snow = live.sim?.snow.get(p.id) ?? 0, dust = p.dust ?? 0, tilt = p.tilt ?? 0, dir = p.dir ?? 0, light = n ? n.light.reduce((a, b) => a + b, 0) / n.light.length : 0;
  return <><Meters list={[[T.ui.watt, one(n?.w ?? 0), 'W'], [T.ui.could2, one(n?.best ?? 0), 'W'], ...(has('meters') ? [[T.ui.volt, one(n?.volt ?? 0), 'V'], [T.ui.amp, one(n?.amp ?? 0), 'A']] as Row[] : []), ...(has('heat') ? [[T.ui.light, String(Math.round(light)), 'W/m²'], [T.ui.cells, String(Math.round(n?.cell ?? 0)), '°C']] as Row[] : [])]} />
    {snow > 0.02 && <Alarm>{say(lang, T.ui.snowy, { n: Math.round(snow * 100) })}</Alarm>}{dust > 0.02 && <Alarm>{say(lang, T.ui.dirty, { n: Math.round(dust * 100) })}</Alarm>}{(snow > 0.02 || dust > 0.02) && <button className="btn-main justify-self-start" onClick={() => act({ t: 'clean', id: p.id })}>{T.ui.clean}</button>}
    {onRoof(p) ? <p className="leading-relaxed text-mute">{say(lang, T.ui.roofFixed, { n: Math.round(SLOPE) })}</p> : <div className="grid gap-2"><Slide name={T.ui.tilt} text={tilt === 0 ? T.ui.flat : tilt === 90 ? T.ui.upright : say(lang, T.ui.deg, { n: tilt })} min={0} max={90} v={tilt} run={(v) => act({ t: 'set', id: p.id, key: 'tilt', v })} />
      {/* The picture looks to the north, so west is on the left there, and here too. */}<Slide name={T.ui.dir} text={dir === 0 ? T.ui.south : say(lang, dir > 0 ? T.ui.west : T.ui.east, { n: Math.abs(dir) })} min={-90} max={90} v={-dir} run={(v) => act({ t: 'set', id: p.id, key: 'dir', v: -v })} /></div>}</>;
}
function ControlBox({ p }: { p: Part }) {
  const T = useT(), has = useOffer(), { act } = useGame(), c = live.sim?.now.ctl, st = c?.state ?? 'none', bad = st === 'reversed' || st === 'overvolt' || st === 'noBattery', d = c?.cut ? T.state.cut : null;
  return <>{bad ? <Alarm>{T.state[st]}</Alarm> : <p className="font-bold">{T.state[st]}</p>}{d && <Alarm>{d}</Alarm>}
    <div className="grid gap-3"><div><H3>{T.ui.inside}</H3><Meters list={[[T.ui.volt, one(c?.inV ?? 0), 'V'], [T.ui.amp, one(c?.inA ?? 0), 'A']]} /></div><div><H3>{T.ui.outside}</H3><Meters list={[[T.ui.volt, one(c?.outV ?? 0), 'V'], [T.ui.amp, one(c?.outA ?? 0), 'A']]} /></div></div>
    {has('prof') && <div><H3>{T.ui.profile}</H3><div className="flex flex-wrap gap-1.5">{BATTERIES.map((k) => <button key={k} className="chip" aria-pressed={(p.prof ?? 'lead') === k} onClick={() => (p.prof ?? 'lead') !== k && act({ t: 'prof', id: p.id, prof: k })}>{T.kind[k]}</button>)}</div></div>}
    {has('saver') && <label className="flex cursor-pointer items-start gap-3"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--color-use)]" checked={!!p.save} onChange={(e) => act({ t: 'save', id: p.id, v: e.target.checked })} /><span><span className="block leading-tight font-semibold">{T.ui.saver}</span><span className="mt-0.5 block text-sm leading-snug text-mute">{T.ui.saverText}</span></span></label>}</>;
}
function BatteryBox({ p }: { p: Part }) {
  const T = useT(), n = live.sim?.now.bat.get(p.id), q = Math.floor((live.sim?.charge.get(p.id) ?? 0) * 100), amp = n?.amp ?? 0;
  return <><div><p className="flex items-baseline justify-between"><span className="text-3xl font-extrabold" dir="ltr"><N>{`${q} %`}</N></span><span className="font-semibold text-mute">{amp > 0.05 ? T.ui.charging : amp < -0.05 ? T.ui.giving : T.ui.resting}</span></p><div className="mt-1 h-3 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full bg-store" style={{ width: `${q}%` }} /></div></div>
    <Meters list={[[T.ui.volt, (n?.volt ?? 0).toFixed(1), 'V'], [T.ui.amp, one(Math.abs(amp)), 'A'], [T.ui.watt, one(Math.abs(amp * (n?.volt ?? 0))), 'W']]} /></>;
}
function FuseBox({ p, b }: { p: Part; b: Board }) {
  const T = useT(), { act } = useGame(), sim = live.sim, c = b.cables.find((x) => split(x.a)[0] === p.id || split(x.b)[0] === p.id);
  return <>{sim?.blown.has(p.id) && <><Alarm>{T.ui.blown}</Alarm><button className="btn-main justify-self-start" onClick={() => act({ t: 'renew', id: p.id })}>{T.ui.renew}</button></>}<Meters list={[[T.ui.amp, one(Math.abs((c && sim?.now.amps.get(keyOf(c))) ?? 0)), 'A']]} />
    <div><H3>{T.ui.rating}</H3><div className="flex flex-wrap gap-1.5" dir="ltr">{AMPS.map((v) => <button key={v} className="chip min-w-13 px-2" aria-pressed={p.amp === v} onClick={() => p.amp !== v && act({ t: 'set', id: p.id, key: 'amp', v })}>{v} A</button>)}</div></div></>;
}
function DeviceBox({ p }: { p: Part }) {
  const T = useT(), has = useOffer(), { act, lang } = useGame(), sim = live.sim, n = sim?.now.devices.get(p.id), s = LOAD[p.kind as Device], from = p.from ?? 0, to = p.to ?? 24;
  const code = !n || !n.on ? 'off' : n.saved ? 'saved' : n.volt > s.max ? 'high' : n.powered ? (n.watt < 0.5 ? 'rest' : 'on') : n.volt > 3 ? 'low' : 'dark', bad = code === 'high' || code === 'low' || code === 'dark';
  const pick = (key: 'from' | 'to') => <label className="flex items-center gap-2 font-semibold">{key === 'from' ? T.ui.from : T.ui.until}<select className="slot" value={key === 'from' ? from : to} onChange={(e) => act({ t: 'set', id: p.id, key, v: Number(e.target.value) })}>{Array.from({ length: 25 }, (_, h) => <option key={h} value={h}>{h}:00</option>)}</select></label>;
  return <>{bad ? <Alarm>{T.dev[code]}</Alarm> : <p className="font-bold">{T.dev[code]}</p>}<Meters list={[[T.ui.watt, one(n?.watt ?? 0), 'W'], ...(has('meters') ? [[T.ui.volt, one(n?.volt ?? 0), 'V'], [T.ui.amp, one(n && n.volt > 0.5 ? n.watt / n.volt : 0), 'A']] as Row[] : [])]} />
    {p.kind === 'pump' && <p className="flex items-baseline justify-between"><span className="text-mute">{T.ui.water}</span><span className="text-xl font-extrabold">{say(lang, T.ui.litres, { n: Math.floor(sim?.days[Math.floor(sim.t / DAY)]?.litres ?? 0) })}</span></p>}
    {has('hours') && <div><H3>{T.ui.hours}{from === to ? `: ${T.ui.never}` : from === 0 && to === 24 ? `: ${T.ui.always}` : ''}</H3><div className="flex flex-wrap gap-x-4 gap-y-2">{pick('from')}{pick('to')}</div></div>}</>;
}
/** Every terminal with its cables, so that the whole plant can be wired without the picture. */
function Wires({ p, b }: { p: Part; b: Board }) {
  const T = useT(), has = useOffer(), { lang, set, act } = useGame(), all = terminals(b);
  return <div><H3>{T.ui.connections}</H3><ul className="grid gap-2.5">{pinsOf(p.kind).map((pin) => { const ref = `${p.id}.${pin}`, l = b.cables.filter((c) => c.a === ref || c.b === ref), minus = /n$/.test(pin); return <li key={pin}>
    <p className="flex items-center gap-2 text-[15px] font-semibold"><span className={`grid size-4.5 place-items-center rounded-full text-white ${p.kind === 'fuse' ? 'bg-mute' : minus ? 'bg-ink' : 'bg-bad'}`} aria-hidden>{p.kind !== 'fuse' && <Icon n={minus ? 'minus' : 'plus'} className="size-3" />}</span>{pinName(lang, pin)}{!l.length && <span className="ms-auto text-sm font-normal text-mute">{T.ui.noCable}</span>}</p>
    {l.map((c) => <button key={keyOf(c)} className="mt-1 flex min-h-9 w-full items-center gap-2 rounded-lg bg-wash px-3 text-start text-sm font-semibold hover:bg-line" onClick={() => set({ sel: keyOf(c) })}><span className="flex-1 leading-tight">{refName(lang, b, c.a === ref ? c.b : c.a)}</span>{live.sim?.burnt.has(keyOf(c)) ? <Icon n="warn" className="size-4.5 text-bad" /> : has('meters') && <span dir="ltr"><N>{`${one(Math.abs(live.sim?.now.amps.get(keyOf(c)) ?? 0))} A`}</N></span>}</button>)}
    <select className="slot mt-1 w-full font-medium" aria-label={`${pinName(lang, pin)}: ${T.ui.connect}`} value="" onChange={(e) => { if (e.target.value) act({ t: 'wire', a: ref, b: e.target.value }); }}><option value="">{T.ui.connect}</option>{all.filter((r) => suits(b, ref, r) && !cableOf(b, ref, r)).map((r) => <option key={r} value={r}>{refName(lang, b, r)}</option>)}</select></li>; })}</ul></div>;
}
function Inspector({ p, b }: { p: Part; b: Board }) {
  usePulse(); const T = useT(), has = useOffer(), { lang, act, s } = useGame(), kin: Kind[] = isPanel(p.kind) ? PANELS : isControl(p.kind) ? CONTROLS : isBattery(p.kind) ? BATTERIES : [], change = kin.length > 0 && has('swap') && !p.fixed && (!missionOf(s) || wanted(s).ids.includes(p.id)), spots = places(p.kind), free = spots.filter((at) => at === p.at || !b.parts.some((x) => x.at === at));
  return <div className="grid gap-4 px-4 py-4"><div className="flex items-start gap-3"><Sign k={p.kind} className="mt-0.5 size-8 text-use" /><div className="flex-1"><Title className="text-lg leading-tight">{partName(lang, b, p.id)}</Title><p className="mt-1 text-sm leading-relaxed text-mute">{T.role[p.kind]}</p></div><Close /></div>
    {isPanel(p.kind) ? <PanelBox p={p} /> : isControl(p.kind) ? <ControlBox p={p} /> : isBattery(p.kind) ? <BatteryBox p={p} /> : p.kind === 'fuse' ? <FuseBox p={p} b={b} /> : <DeviceBox p={p} />}
    {change && <div><H3>{T.ui.swap}</H3><div className="flex flex-wrap gap-1.5">{kin.map((k) => <button key={k} className="chip" aria-pressed={p.kind === k} onClick={() => p.kind !== k && act({ t: 'swap', id: p.id, kind: k })}>{T.kind[k]}</button>)}</div></div>}
    {spots.length > 1 && has('move') && <label className="grid gap-1.5"><span className="text-sm font-semibold text-mute">{T.ui.place}</span><select className="slot w-full" value={p.at} onChange={(e) => act({ t: 'move', id: p.id, at: e.target.value as Place })}>{free.map((at) => <option key={at} value={at}>{placeName(lang, at)}</option>)}</select></label>}
    <Wires p={p} b={b} />{!p.fixed && <button className="btn justify-self-start" onClick={() => act({ t: 'remove', id: p.id })}>{T.ui.remove}</button>}
  </div>;
}
function CableBox({ c, b }: { c: Cable; b: Board }) {
  usePulse(); const T = useT(), has = useOffer(), { lang, set, act } = useGame(), k = keyOf(c), amp = Math.abs(live.sim?.now.amps.get(k) ?? 0), burnt = live.sim?.burnt.has(k);
  return <div className="grid gap-4 px-4 py-4"><div className="flex items-start justify-between"><Title className="text-lg">{T.ui.cable}</Title><Close /></div>
    {burnt && <><Alarm>{T.ui.burnt}</Alarm><button className="btn-main justify-self-start" onClick={() => act({ t: 'gauge', a: c.a, b: c.b, mm: c.mm })}>{T.ui.newCable}</button></>}
    <ul className="grid gap-1.5">{[c.a, c.b].map((r) => <li key={r}><button className="flex min-h-10 w-full items-center gap-3 rounded-lg bg-wash px-3 text-start font-semibold hover:bg-line" onClick={() => set({ sel: split(r)[0] })}><Sign k={partOf(b, split(r)[0])!.kind} className="size-6 text-use" />{refName(lang, b, r)}</button></li>)}</ul>
    {has('meters') && <Meters list={[[T.ui.amp, one(amp), 'A'], ...(has('gauge') ? [[T.ui.lost, one(amp * amp * ohmsOf(b, c)), 'W'], [T.ui.long, String(lengthOf(b, c)), 'm']] as Row[] : [])]} />}
    {has('gauge') && <div><H3>{T.ui.thick}</H3><div className="grid gap-1.5">{GAUGES.map((mm) => <button key={mm} className="chip min-h-11 justify-between px-4" aria-pressed={c.mm === mm} onClick={() => c.mm !== mm && act({ t: 'gauge', a: c.a, b: c.b, mm })}><span className="flex items-center gap-3"><span className="w-9 rounded-full bg-current" style={{ height: 2 + mm * 0.55 }} aria-hidden /><span dir="ltr">{mm} mm²</span></span><span className="font-medium">{say(lang, T.ui.bears, { n: BEARS[mm] })}</span></button>)}</div></div>}
    <button className="btn justify-self-start" onClick={() => { act({ t: 'cut', a: c.a, b: c.b }); set({ sel: null }); }}>{T.ui.unplug}</button></div>;
}
const GROUPS: [string, Kind[]][] = [['gPanels', PANELS], ['gHeart', [...CONTROLS, ...BATTERIES, 'fuse']], ['gDevices', ['lamp', 'fridge', 'router', 'laptop', 'fan', 'heater', 'pump']]];
/** The one number that says most about a part */
function Reading({ p }: { p: Part }) {
  const n = live.sim?.now, bad = live.sim?.blown.has(p.id) || (isDevice(p.kind) && n?.devices.get(p.id)?.on && !n.devices.get(p.id)!.powered && !n.devices.get(p.id)!.saved) || (isControl(p.kind) && (n?.ctl.cut || ['reversed', 'overvolt', 'noBattery'].includes(n?.ctl.state ?? '')));
  const text = isPanel(p.kind) ? `${Math.round(n?.panels.get(p.id)?.w ?? 0)} W` : isBattery(p.kind) ? `${Math.floor((live.sim?.charge.get(p.id) ?? 0) * 100)} %` : isDevice(p.kind) ? `${Math.round(n?.devices.get(p.id)?.watt ?? 0)} W` : p.kind === 'fuse' ? `${p.amp} A` : `${one(n?.ctl.outA ?? 0)} A`;
  return <span className="flex items-center gap-1.5">{bad && <Icon n="warn" className="size-4.5 text-bad" />}<span dir="ltr"><N>{text}</N></span></span>;
}
export function PartsPanel() {
  usePulse(); const T = useT(), { s, sel, lang, set, add, pull } = useGame(); if (!s) return null; const b = s.board, c = chosen(s, sel), p = selected(s, sel);
  if (pull) return <div className="rise grid gap-3 px-4 py-4"><Title className="text-lg">{refName(lang, b, pull)}</Title><p className="leading-relaxed text-mute">{T.ui.aim}</p><button className="btn justify-self-start" onClick={() => set({ pull: null })}>{T.ui.cancel}</button></div>;
  if (c) return <CableBox key={sel} c={c} b={b} />; if (p) return <Inspector key={p.id} p={p} b={b} />;
  const kit = kitOf(s), need = wanted(s).kinds;
  return <div>
    <section className="px-4 pt-3 pb-3"><Title>{T.ui.box}</Title>{!kit.length ? <p className="mt-1 leading-relaxed text-mute">{T.ui.noneNeeded}</p> : GROUPS.map(([g, l]) => { const k = l.filter((x) => kit.includes(x)); return k.length > 0 && <div key={g} className="mt-2">{kit.length > 6 && <h3 className="text-sm font-semibold text-mute">{T.ui[g as 'gPanels']}</h3>}<ul className="mt-1 grid grid-cols-2 gap-1.5">{k.map((x) => { const n = need.filter((y) => y === x).length, room = freeFor(b, x).length > 0; return <li key={x}><button title={room ? T.role[x] : T.ui.noRoom} disabled={!room} onClick={() => add(x)} className={`flex min-h-11 w-full items-center gap-2 rounded-xl border-2 px-2 text-start text-sm leading-tight font-semibold transition-colors ${n ? 'border-sun bg-warm hover:bg-[#ffe3a0]' : 'border-line enabled:hover:border-ink'}`}><Sign k={x} className={`size-6.5 ${n ? '' : 'text-use'}`} /><span className="min-w-0">{T.kind[x]}{s.mode === 'exam' && PRICE[x] && <span className="block font-medium text-mute">{say(lang, T.ui.coins, { n: PRICE[x]! })}</span>}</span>{n > 1 && <span className="ms-auto tabular-nums" dir="ltr">×{n}</span>}</button></li>; })}</ul></div>; })}</section>
    <section className="border-t border-line px-4 py-3"><h2>{T.ui.here}</h2>{b.parts.length ? <ul className="mt-1">{b.parts.map((x) => <li key={x.id}><button className="-mx-2 flex min-h-9.5 w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 text-start hover:bg-wash" onClick={() => set({ sel: x.id })}><Sign k={x.kind} className="size-6 text-use" /><span className="flex-1 leading-tight">{partName(lang, b, x.id)}</span><Reading p={x} /></button></li>)}</ul> : <p className="mt-1 leading-relaxed text-mute">{T.ui.nothing}</p>}</section>
  </div>;
}

export function EnergyPanel() {
  usePulse(); const T = useT(), { s, lang } = useGame(), sim = live.sim; if (!s || !sim) return null; const b = s.board, devices = b.parts.filter((p) => isDevice(p.kind)), wh = (p: Part) => Math.round(wantOf({ ...b, parts: [p] })), fridge = devices.find((p) => p.kind === 'fridge'), day = Math.floor(sim.t / DAY), th = 'pb-1 text-end text-sm leading-tight font-semibold text-mute align-bottom first:text-start', td = 'py-1.5 text-end first:text-start', log = sim.events.slice(-12).reverse(), num = (v: number) => <span dir="ltr"><N>{v.toLocaleString('en')}</N></span>;
  return <div className="grid gap-6 px-4 py-4"><section><Title>{T.ui.budget}</Title><p className="mt-1 text-sm leading-relaxed text-mute">{T.ui.budgetNote}</p>
    {!devices.length ? <p className="mt-2">{T.ui.noDevices}</p> : <table className="mt-3 w-full border-collapse text-[15px]"><thead><tr><th scope="col" className={th}>{T.ui.device}</th><th scope="col" className={th}><span dir="ltr">W</span></th><th scope="col" className={th}><span dir="ltr">h</span></th><th scope="col" className={th}><span dir="ltr">Wh</span></th></tr></thead>
      <tbody>{devices.map((p) => { const w = LOAD[p.kind as Device].watt, e = wh(p); return <tr key={p.id} className="border-t border-line"><th scope="row" className="py-1.5 pe-2 text-start leading-tight font-medium">{partName(lang, b, p.id)}</th>{p.kind === 'pump' ? <td colSpan={3} className="py-1.5 text-end text-sm text-mute">{T.ui.asMuch}</td> : <><td className={td}>{w}</td><td className={td}><span dir="ltr">{(e / w).toFixed(e % w ? 1 : 0)}{p.kind === 'fridge' && '*'}</span></td><td className={`${td} font-semibold`}>{num(e)}</td></>}</tr>; })}</tbody>
      <tfoot><tr className="border-t-2 border-ink font-bold"><th scope="row" className="py-1.5 text-start">{T.ui.total}</th><td /><td /><td className={td}>{num(Math.round(devices.reduce((n, p) => n + (p.kind === 'pump' ? 0 : wh(p)), 0)))}</td></tr></tfoot></table>}{fridge && <p className="mt-1 text-sm text-mute">* {say(lang, T.ui.motor, { n: (wh(fridge) / LOAD.fridge.watt).toFixed(0) })}</p>}</section>
    <section><h2>{T.ui.days}</h2>{!sim.days.some(Boolean) ? <p className="mt-1 text-mute">{T.ui.daysNone}</p> : <table className="mt-2 w-full border-collapse text-[15px]"><thead><tr><th scope="col" className={th}><span className="sr-only">{T.ui.weather}</span></th>{([['harvest', 'Wh'], ['used', 'Wh'], ['losses', 'Wh'], ['lowest', '%']] as const).map(([k, unit]) => <th key={k} scope="col" className={`${th} ps-2`}>{T.ui[k]} <span dir="ltr">{unit}</span></th>)}</tr></thead>
      <tbody>{sim.days.map((d, i) => d && <tr key={i} className="border-t border-line"><th scope="row" className="py-1.5 text-start leading-tight font-medium whitespace-nowrap"><span className="flex items-center gap-1.5"><Icon n={b.days[i % b.days.length]} className="size-5 text-mute" /><span>{say(lang, T.ui.dayN, { n: i + 1 })}<span className="sr-only"> {T.weather[b.days[i % b.days.length]]}</span>{i === day && <span className="block text-sm text-mute">{T.ui.today}</span>}</span></span></th><td className={td}>{num(Math.round(d.harvest))}</td><td className={td}>{num(Math.round(d.used))}</td><td className={td}>{num(Math.round(d.loss))}</td><td className={td}>{sim.charge.size ? num(Math.floor(d.low * 100)) : '–'}</td></tr>)}</tbody></table>}</section>
    <section><h2>{T.ui.log}</h2>{log.length ? <ul className="mt-1.5 grid gap-1.5">{log.map((e, i) => <li key={i} className="flex gap-2 leading-snug"><Icon n="warn" className="mt-0.5 size-4.5 text-bad" />{whenText(lang, b, e)}</li>)}</ul> : <p className="mt-1 text-mute">{T.ui.logNone}</p>}</section></div>;
}

export const useKeys = () => useEffect(() => {
  const k = (e: KeyboardEvent) => {
    const g = useGame.getState(), el = e.target as HTMLElement, field = el.closest?.('input:not([type=range]):not([type=checkbox]),select,textarea'); if (document.querySelector('[role=dialog]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !field) { e.preventDefault(); g.undo(); return; }
    if (e.key === 'Escape') { if (g.pull) g.set({ pull: null }); else g.set({ sel: null }); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !field && g.sel) { e.preventDefault(); const c = chosen(g.s, g.sel); if (c) { g.act({ t: 'cut', a: c.a, b: c.b }); g.set({ sel: null }); } else g.act({ t: 'remove', id: g.sel }); return; }
    // The space bar and the right arrow belong to the clock only while no control has the focus.
    if (g.s?.status !== 'play' || el.matches?.('input,select,textarea,button,a,summary')) return;
    if (e.key === ' ') { e.preventDefault(); g.set({ speed: g.speed === 'stop' ? 'play' : 'stop' }); } else if (e.key === 'ArrowRight') g.jump(Math.floor(minute() / 60) * 60 + 60);
  };
  window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
}, []);
