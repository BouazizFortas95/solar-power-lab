import { useEffect, useMemo, useState } from 'react';
import type { Season } from '../engine/types';
import { SEASONS, sunAt } from '../engine/sun';
import { best, currentAt, curveOf } from '../engine/panel';
import { dayOf } from '../engine/path';
import type { Seen } from '../engine/tiers';
import { useGame } from '../store/game';
import { say } from '../i18n';
import { Icon, LangSwitch, useT } from './common';

const Slide = ({ name, text, min, max, step, v, run }: { name: string; text: string; min: number; max: number; step: number; v: number; run: (v: number) => void }) => <label className="grid"><span className="flex items-baseline justify-between gap-2 text-[15px] text-mute">{name}<span className="text-lg font-bold text-ink" dir="auto">{text}</span></span><input type="range" dir="ltr" className="h-8 w-full" min={min} max={max} step={step} value={v} aria-valuetext={text} onChange={(e) => run(Number(e.target.value))} /></label>;
const MAXV = 26, MAXA = 6.5, MAXW = 115;
/** Current above, power below, over the same voltage. Computed with the panel of the game. */
function Curves() {
  const T = useT(), [sun, setSun] = useState(1000), [cell, setCell] = useState(25), [volt, setVolt] = useState(13), [shade, setShade] = useState(false), c = useMemo(() => curveOf('small', [sun, shade ? sun * 0.2 : sun], cell), [sun, cell, shade]), top = best(c), amp = Math.max(0, currentAt(c, volt)), watt = amp * volt;
  const pts = Array.from({ length: 105 }, (_, i) => i / 4).map((v) => ({ v, i: Math.max(0, currentAt(c, v)) })), x = (v: number) => (v / MAXV) * 100, ya = (i: number) => 38 - (i / MAXA) * 36, yw = (w: number) => 98 - (w / MAXW) * 52, path = (f: (p: { v: number; i: number }) => number) => pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.v).toFixed(2)} ${f(p).toFixed(2)}`).join('');
  const move = (e: React.PointerEvent) => { if (e.type === 'pointermove' && !e.buttons && e.pointerType !== 'mouse') return; const r = e.currentTarget.getBoundingClientRect(); setVolt(Math.max(0, Math.min(24, Math.round(((e.clientX - r.left) / r.width) * MAXV * 4) / 4))); }, dot = (y: number, big = false) => <span className={`absolute -translate-1/2 rounded-full border-2 border-white ${big ? 'size-4 bg-ink' : 'size-3 bg-sun outline-2 outline-ink'}`} style={{ left: `${x(big ? volt : top.v)}%`, top: `${y}%` }} aria-hidden />;
  return <section className="mt-6"><h2 className="text-2xl">{T.ui.curve}</h2><p className="mt-1 max-w-[70ch] leading-relaxed text-mute">{T.ui.curveText}</p>
    <div className="mt-4 grid items-center gap-x-10 gap-y-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"><div dir="ltr"><div className="relative h-72 cursor-ew-resize" style={{ touchAction: 'pan-y' }} onPointerDown={move} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'mouse') move(e); }}><svg role="img" aria-label={`${T.ui.curveTop}: ${Math.round(top.w)} W, ${top.v.toFixed(1)} V`} viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full [&_*]:[vector-effect:non-scaling-stroke]">
      <rect width="100" height="38" fill="#fff" /><rect y="46" width="100" height="52" fill="#fff" />{[5, 10, 15, 20, 25].map((v) => <path key={v} d={`M${x(v)} 0V38M${x(v)} 46V98`} stroke="#e3eaf6" strokeWidth={1} />)}
      <path d={path((p) => ya(p.i))} fill="none" stroke="#1b1f4b" strokeWidth={2} strokeLinejoin="round" /><path d={`${path((p) => yw(p.i * p.v))}L100 98L0 98Z`} fill="#f0a000" fillOpacity={0.2} /><path d={path((p) => yw(p.i * p.v))} fill="none" stroke="#f0a000" strokeWidth={2.5} strokeLinejoin="round" /><path d="M0 38H100M0 98H100" stroke="#aab2cf" strokeWidth={1} /><path d={`M${x(volt)} 0V38M${x(volt)} 46V98`} stroke="#1b1f4b" strokeWidth={1.5} strokeDasharray="4 4" /></svg>
      {dot(yw(top.w))}{dot(ya(amp), true)}{dot(yw(watt), true)}<span className="absolute top-1 right-2 text-sm font-semibold text-mute" dir="auto">{T.ui.amp}</span><span className="absolute top-[47%] right-2 text-sm font-semibold text-mute" dir="auto">{T.ui.watt}</span></div>
      <div className="relative h-5 text-xs text-mute" aria-hidden>{[0, 5, 10, 15, 20, 25].map((v) => <span key={v} className="absolute whitespace-nowrap" style={{ left: `${x(v)}%`, translate: v ? '-50% 0' : undefined }}>{v} V</span>)}</div></div>
      <div className="grid gap-2"><p className="flex flex-wrap items-baseline gap-x-2 text-xl font-bold" dir="ltr" role="status"><span>{volt.toFixed(1)} V × {amp.toFixed(1)} A =</span><span className="text-4xl font-extrabold">{Math.round(watt)} W</span></p><p className="mb-2 text-mute">{T.ui.curveTop}: <span dir="ltr" className="font-bold whitespace-nowrap text-ink">{Math.round(top.w)} W</span></p>
        <Slide name={T.ui.curveVolt} text={`${volt.toFixed(1)}\u00a0V`} min={0} max={24} step={0.25} v={volt} run={setVolt} /><Slide name={T.ui.curveSun} text={`${sun}\u00a0W/m²`} min={100} max={1000} step={50} v={sun} run={setSun} /><Slide name={T.ui.curveWarm} text={`${cell}\u00a0°C`} min={-10} max={70} step={5} v={cell} run={setCell} />
        <label className="flex min-h-10 cursor-pointer items-center gap-3 font-semibold"><input type="checkbox" className="size-5 accent-[var(--color-use)]" checked={shade} onChange={(e) => setShade(e.target.checked)} />{T.ui.shade}</label></div></div>
  </section>;
}
/** Two small pictures for the two sliders: the noon sun over the tilted panel, seen from the side, and the turned panel, seen from above. */
function Views({ season, tilt, dir }: { season: Season; tilt: number; dir: number }) {
  const T = useT(), up = Math.asin(sunAt(season, 720)[1]), t = (tilt * Math.PI) / 180, [cx, cy] = [62, 54], [dx, dy] = [-Math.cos(up), -Math.sin(up)], half = 17, word = 'fill-mute text-[11px] font-semibold';
  return <div className="grid grid-cols-2 gap-2" dir="ltr" aria-hidden><svg viewBox="0 0 100 92" className="w-full rounded-xl bg-card"><path d="M6 72H94" stroke="#aab2cf" strokeWidth={2} strokeLinecap="round" /><path d={`M${cx} ${cy}V72`} stroke="#555b86" strokeWidth={3} />
      {[-7, 7].map((k) => <path key={k} d={`M${cx + dx * 40 - dy * k} ${cy + dy * 40 + dx * k}L${cx + dx * 7 - dy * k} ${cy + dy * 7 + dx * k}`} stroke="#f0a000" strokeWidth={2} strokeDasharray="4 3" />)}<circle cx={cx + dx * 45} cy={cy + dy * 45} r={6.5} fill="#f0a000" />
      <path d={`M${cx - Math.cos(t) * half} ${cy + Math.sin(t) * half}L${cx + Math.cos(t) * half} ${cy - Math.sin(t) * half}`} stroke="#1b1f4b" strokeWidth={5} strokeLinecap="round" /><text x={6} y={85} className={word}>{T.ui.south}</text></svg>
    <svg viewBox="0 0 100 92" className="w-full rounded-xl bg-card"><g transform={`translate(50 32) rotate(${dir})`}><rect x={-20} y={-9} width={40} height={18} rx={2} fill="#1b1f4b" /><path d="M-10 -9V9M0 -9V9M10 -9V9" stroke="#5a48c8" strokeWidth={1.5} /><path d="M0 13V29M-5 24L0 29L5 24" fill="none" stroke="#f0a000" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /></g><text x={50} y={85} textAnchor="middle" className={word}>{T.ui.south}</text></svg></div>;
}
/** How much a day gives, for a tilt and a direction. With an aim it is a task of tier 0: the season is fixed, and the best tilt is not told. */
export function Path({ aim, onSeen }: { aim?: { season: Season; tilt: number; dir: number; wh: number }; onSeen?: (x: Seen) => void }) {
  const T = useT(), lang = useGame((s) => s.lang), [chosen, setSeason] = useState<Season>('winter'), season = aim?.season ?? chosen, [tilt, setTilt] = useState(aim?.tilt ?? 20), [dir, setDir] = useState(aim?.dir ?? 0), bars = useMemo(() => dayOf(season, tilt, dir), [season, tilt, dir]), sum = Math.round(bars.reduce((a, b) => a + b, 0));
  const ideal = useMemo(() => { let at = 0, most = 0; for (let t = 0; t <= 90; t += 5) { const w = dayOf(season, t, 0, 30).reduce((a, b) => a + b, 0); if (w > most) { most = w; at = t; } } return at; }, [season]);
  // A task counts as soon as the sliders come to rest, not while they are being pulled past the goal.
  useEffect(() => { if (!onSeen) return; const t = setTimeout(() => onSeen({ tool: 'path', season, wh: sum }), 900); return () => clearTimeout(t); }, [season, sum, onSeen]);
  return <section className={aim ? 'mt-3' : 'mt-11'}>{!aim && <h2 className="text-2xl">{T.ui.path}</h2>}<p className={`mt-1 max-w-[70ch] leading-relaxed text-mute ${aim ? 'max-md:text-sm' : ''}`}>{T.ui.pathText}</p>
    <div className="mt-4 grid items-center gap-x-10 gap-y-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"><div dir="ltr" role="img" aria-label={`${T.ui.perDay}: ${sum} Wh`}><div className={`flex items-end gap-0.5 border-b border-[#aab2cf] ${aim ? 'h-60 max-md:h-32' : 'h-60'}`}>{bars.map((w, h) => <div key={h} className="group relative flex h-full flex-1 items-end"><div className="w-full rounded-t-[4px] bg-sun transition-[height] duration-150 group-hover:bg-[#ffb826]" style={{ height: `${w}%` }} />{w >= 1 && <span className="absolute inset-x-0 text-center text-xs text-mute max-sm:text-[10px]" style={{ bottom: `calc(${w}% + 2px)` }}>{Math.round(w)}</span>}</div>)}</div><div className="relative h-5 text-xs text-mute">{[0, 6, 12, 18, 24].map((h) => <span key={h} className="absolute" style={{ left: `${(h / 24) * 100}%`, translate: `${h ? (h === 24 ? -100 : -50) : 0}% 0` }}>{h}:00</span>)}</div></div>
      <div className="grid gap-2"><p className="flex items-baseline justify-between gap-3" role="status"><span className="text-mute">{T.ui.perDay}</span><span className="text-4xl font-extrabold" dir="ltr">{sum} Wh</span></p>{aim ? <p className={`-mt-2 text-end font-semibold ${sum >= aim.wh ? 'text-ok' : 'text-mute'}`}>{say(lang, T.ui.target, { n: aim.wh })}</p> : <p className="mb-2 flex items-baseline justify-between gap-3"><span className="text-mute">{T.ui.bestTilt}</span><button className="btn-small text-base" onClick={() => { setTilt(ideal); setDir(0); }}>{say(lang, T.ui.deg, { n: ideal })}</button></p>}
        <Views season={season} tilt={tilt} dir={dir} />
        {!aim && <div className="mb-1 flex gap-1.5">{SEASONS.map((x) => <button key={x} className="chip flex-1" aria-pressed={season === x} onClick={() => setSeason(x)}>{T.season[x]}</button>)}</div>}
        <Slide name={T.ui.tilt} text={tilt === 0 ? T.ui.flat : tilt === 90 ? T.ui.upright : say(lang, T.ui.deg, { n: tilt })} min={0} max={90} step={5} v={tilt} run={setTilt} /><Slide name={T.ui.dir} text={dir === 0 ? T.ui.south : say(lang, dir > 0 ? T.ui.west : T.ui.east, { n: Math.abs(dir) })} min={-90} max={90} step={5} v={-dir} run={(v) => setDir(v ? -v : 0)} /></div></div>
  </section>;
}
export default function Academy() {
  const T = useT(), go = useGame((s) => s.go);
  return <div className="min-h-dvh"><header className="on-sun bg-sun"><div className="mx-auto flex max-w-5xl items-center gap-3 px-3 py-2 sm:px-6"><button className="icon-btn" aria-label={T.ui.home} onClick={() => go('home')}><Icon n="back" /></button><h1 className="flex-1 text-2xl leading-tight">{T.ui.academy}</h1><LangSwitch /></div></header>
    <main className="mx-auto max-w-5xl px-5 pb-6 sm:px-8"><Curves /><Path />
      <dl className="mt-12 grid gap-x-12 md:grid-cols-2">{T.topics.map(([name, what, trap]) => <div key={name} className="border-t-2 border-white py-5"><dt className="text-lg leading-snug font-bold">{name}</dt><dd className="mt-1 leading-relaxed">{what}</dd><dd className="mt-2 flex gap-2 text-sm leading-relaxed text-mute"><Icon n="warn" className="mt-0.5 size-5 text-[#8a5a00]" />{trap}</dd></div>)}</dl>
      <p className="border-t-2 border-white py-5 text-sm leading-relaxed text-mute">{T.ui.honest}</p>
    </main></div>;
}
