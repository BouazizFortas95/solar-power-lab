import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { minute, useGame, type Mode } from '../store/game';
import { BRIEFS, EXAMPLES, FAULTS, MISSIONS } from '../engine/content';
import { report } from '../engine/goals';
import { DAY } from '../engine/sun';
import { hourText } from '../i18n';
import { sfx } from '../audio/audio';
import { passed, TIERS } from '../engine/tiers';
import { Ladder } from './Ladder';
import { Icon, LangSwitch, Modal, SoundSwitch, Stars, useT } from './common';

const Scene = lazy(() => document.fonts.load('600 24px "Fustat Variable"').catch(() => undefined).then(() => import('../scene/Scene')));
const HOURS = [8, 10, 12, 14, 16];
/** The five ways to play as bars of a day: as high as the panels of the cabin in the picture could give at that hour. */
function Bars({ power }: { power: number[] }) {
  const T = useT(), { go, start, best } = useGame(), top = Math.max(...power), line = useRef<HTMLDivElement>(null), count = (m: Mode, of: number) => { const n = Object.keys(best).filter((k) => k.startsWith(m + ':')).length; return n ? `${n}/${of}` : ''; };
  const list: [string, string, string, () => void][] = [[T.ui.missions, T.ui.missionsText, count('mission', MISSIONS.length), () => go('list', 'mission')], [T.ui.faults, T.ui.faultsText, count('fault', FAULTS.length), () => go('list', 'fault')], [T.ui.exam, T.ui.examText, count('exam', BRIEFS.length), () => go('list', 'exam')], [T.ui.lab, T.ui.labText, '', () => start('lab')], [T.ui.academy, T.ui.academyText, '', () => go('academy')]];
  // The hand of the clock goes across the bars together with the sun in the picture.
  useEffect(() => { let id = 0; const draw = () => { id = requestAnimationFrame(draw); const el = line.current; if (!el) return; const m = minute() % DAY, x = (m / 60 - 7) / 10; el.style.opacity = x > 0 && x < 1 ? '1' : '0'; el.style.left = `${x * 100}%`; const t = hourText(m - (m % 10)); if (el.dataset.t !== t) { el.dataset.t = t; el.firstElementChild!.textContent = t; } }; draw(); return () => cancelAnimationFrame(id); }, []);
  return <nav className="relative" data-bars>{/* The hand of the clock runs behind the bars, so that it never crosses their text. */}
    <div dir="ltr" className="pointer-events-none absolute inset-x-10 inset-y-0 hidden lg:block" aria-hidden><div ref={line} className="absolute -top-6 bottom-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_6px_rgb(27_31_75/0.6)] transition-opacity duration-500"><span className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-full rounded-lg bg-white px-2 text-sm leading-6 font-bold text-ink" /></div></div>
    <div className="bars relative lg:px-10">{list.map(([name, text, note, run], i) => <button key={name} dir="auto" className="bar flex flex-col gap-0.5 px-5 py-3 lg:px-5 lg:pt-4 lg:pb-2.5" style={{ '--k': power[i] / top } as React.CSSProperties} onClick={() => { sfx('bar'); run(); }}>
    <span className="flex w-full items-baseline justify-between gap-2"><span className="text-xl leading-tight font-bold lg:text-[1.55rem]">{name}</span>{note && <span className="font-semibold" dir="ltr">{note}</span>}</span><span className="text-[15px] leading-snug">{text}</span><span className="mt-auto hidden text-sm font-semibold lg:block" dir="ltr" aria-hidden>{HOURS[i]}:00</span></button>)}</div></nav>;
}
export function Home() {
  const T = useT(), { best, look, reset, ready, set, go } = useGame(), [ask, setAsk] = useState(false), [board] = useState(() => ({ ...EXAMPLES.cabin(), days: ['sunny' as const, 'mixed' as const] })), power = useMemo(() => { const l = report(board, 1).days[0].line.best; return HOURS.map((h) => l[h * 12]); }, [board]);
  return <main className="relative grid min-h-dvh grid-rows-[50dvh_auto_auto] bg-air lg:h-dvh lg:grid-rows-[1fr_auto] lg:overflow-hidden">
    <div className="relative min-h-0 lg:absolute lg:inset-0" aria-hidden dir="ltr"><Suspense fallback={null}><div className="absolute inset-0"><Scene board={board} demo /></div></Suspense>{!ready && <span className="absolute inset-0 m-auto size-8 animate-spin rounded-full border-4 border-ink/20 border-t-sun" />}</div>
    <header data-head className="on-sky absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-x-8 gap-y-2 bg-linear-to-b from-ink/85 via-ink/55 to-transparent px-5 pt-4 pb-14 text-white lg:px-10 lg:pt-7">
      <div className="max-w-2xl"><h1 className="text-[2.1rem] leading-[1.1] font-extrabold tracking-tight sm:text-5xl lg:text-6xl rtl:leading-[1.3] rtl:tracking-normal">{T.ui.title}</h1><p className="mt-2 max-w-[46ch] text-[15px] leading-relaxed lg:text-lg lg:leading-relaxed">{T.ui.subtitle}</p></div>
      <div className="flex items-center gap-2"><LangSwitch sky /><SoundSwitch />{(Object.keys(best).length > 0 || look.length > 0) && <button className="ms-2 text-sm underline underline-offset-4" onClick={() => setAsk(true)}>{T.ui.reset}</button>}</div>
    </header>
    <section className="relative z-10 mx-3 -mt-4 lg:absolute lg:end-10 lg:top-24 lg:m-0 lg:w-[31rem]"><Ladder at={TIERS.find((t) => !passed(t, best, look)) ?? 5} onPick={(tier) => { set({ tier }); go('tiers'); }}><div className="px-1 pt-0.5 pb-1.5"><h2 className="text-lg leading-tight">{T.ui.levels}</h2><p className="text-sm leading-snug text-white/85">{T.ui.levelsText}</p></div></Ladder></section>
    <div className="relative max-lg:py-3 lg:row-start-2"><Bars power={power} /></div>
    {ask && <Modal title={T.ui.reset} onClose={() => setAsk(false)}><p className="leading-relaxed text-mute">{T.ui.resetAsk}</p><div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={() => setAsk(false)}>{T.ui.cancel}</button><button className="btn-main" onClick={() => { reset(); setAsk(false); }}>{T.ui.eraseAll}</button></div></Modal>}
  </main>;
}

/** The missions run through one day. A finished one has its sun. */
function Course() {
  const T = useT(), { start, best } = useGame();
  return <ol className="relative mt-5 mb-8 overflow-hidden rounded-2xl bg-card"><div className="dawn absolute inset-y-0 start-0 w-16 sm:w-24" aria-hidden />{MISSIONS.map((m, i) => { const n = best[`mission:${m.id}`], done = n !== undefined; return <li key={m.id} className="relative"><button className="group grid w-full grid-cols-[4rem_1fr] items-center text-start sm:grid-cols-[6rem_1fr]" onClick={() => start('mission', m.id)}>
    <span className="grid place-items-center"><span className={`grid size-10 place-items-center rounded-full text-lg font-bold tabular-nums ${done ? 'bg-sun text-ink shadow-[0_0_0_5px_rgb(255_241_204/0.55)]' : 'bg-white/92 text-ink'}`}>{i + 1}</span></span>
    <span className={`grid min-w-0 grid-cols-[1fr_auto] items-center gap-x-4 px-4 py-3.5 group-hover:bg-warm sm:px-6 ${i ? 'border-t border-line' : ''}`}><span className="text-lg leading-snug font-bold">{T.mission[m.id].name}</span>{done && <Stars n={n} />}<span className="col-span-2 mt-0.5 leading-snug text-mute">{T.mission[m.id].text}</span></span></button></li>; })}</ol>;
}
export function List() {
  const T = useT(), { list, go, start, best } = useGame(), items = list === 'fault' ? FAULTS.map((f) => ({ id: f.id, name: T.fault[f.id].name, text: T.fault[f.id].say, par: 0 })) : BRIEFS.map((b) => ({ id: b.id, ...T.exam[b.id], par: b.par }));
  return <div className="min-h-dvh"><header className="on-sun bg-sun"><div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2"><button className="icon-btn" aria-label={T.ui.home} onClick={() => go('home')}><Icon n="back" /></button><h1 className="text-2xl leading-tight">{list === 'mission' ? T.ui.missions : list === 'fault' ? T.ui.faults : T.ui.exam}</h1></div></header>
    <main className="mx-auto max-w-3xl px-3 sm:px-4">{list === 'mission' ? <Course /> : <ul className="mt-5 mb-8 overflow-hidden rounded-2xl bg-card">{items.map((x, i) => { const b = best[`${list}:${x.id}`], ok = list === 'exam' ? (b ?? 0) >= 60 : b !== undefined; return <li key={x.id} className={i ? 'border-t border-line' : ''}><button className="flex w-full items-center gap-4 px-4 py-4 text-start hover:bg-warm sm:gap-5 sm:px-6" onClick={() => start(list, x.id)}>
      <span className={`grid size-9 shrink-0 place-items-center rounded-full ${ok ? 'bg-sun' : 'border-2 border-line text-mute'}`}>{ok ? <Icon n="check" /> : <span className="font-bold tabular-nums">{i + 1}</span>}</span><span className="min-w-0 flex-1"><span className="block text-lg leading-snug font-bold">{x.name}</span><span className="mt-0.5 block leading-relaxed text-mute">{x.text}</span></span>
      <span className="shrink-0 text-end text-sm font-semibold">{list === 'exam' ? (b !== undefined ? T.ui.best.replace('{n}', String(b)) : T.ui.par.replace('{t}', String(Math.round(x.par / 60)))) : b !== undefined && <Stars n={b} />}</span></button></li>; })}</ul>}</main></div>;
}
