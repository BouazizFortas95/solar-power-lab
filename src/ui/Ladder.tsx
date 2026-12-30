import type { ReactNode } from 'react';
import { progress, TIERS, type Tier } from '../engine/tiers';
import { useGame } from '../store/game';
import { say } from '../i18n';
import { useT } from './common';

/** The six tiers as the cells of one battery. Each cell is charged as far as its tier is done, and the yellow frame marks where to go on. */
export function Ladder({ at, onPick, current = false, children }: { at: Tier; onPick: (t: Tier) => void; /** The frame marks the open tier, not the next one to do */ current?: boolean; /** Text on the case of the battery */ children?: ReactNode }) {
  const T = useT(), { lang, best, look } = useGame();
  return <div className="relative pt-2"><span className="absolute top-0 left-8 h-3 w-10 rounded-t-md bg-bad" aria-hidden /><span className="absolute top-0 right-8 h-3 w-10 rounded-t-md bg-[#7b82ab]" aria-hidden />
    <div className="relative rounded-2xl bg-ink px-2 pt-2 pb-1 text-white sm:px-3">{children}<ol className="grid grid-cols-6 gap-0.5 sm:gap-1">{TIERS.map((t) => { const p = progress(t, best, look), full = p.n === p.of, here = at === t; return <li key={t} className="min-w-0"><button className="group grid w-full justify-items-center rounded-lg p-1 text-center focus-visible:outline-white" aria-current={current && here ? 'step' : undefined} aria-label={`${say(lang, T.ui.level, { n: t })}: ${T.tiers[t].name}. ${full ? T.ui.levelDone : say(lang, T.ui.levelOf, p)}`} onClick={() => onPick(t)}>
      <span className={`relative isolate grid h-11 w-full place-items-center overflow-hidden rounded-md bg-white/15 transition-colors group-hover:bg-white/30 ${here ? 'outline-3 outline-sun' : ''}`}><span className="absolute inset-x-0 bottom-0 -z-10 bg-store transition-[height] duration-700" style={{ height: `${(p.n / p.of) * 100}%` }} /><span className="text-2xl leading-none font-extrabold tabular-nums">{t}</span></span>
      <span className={`mt-1.5 text-[13px] leading-tight max-sm:text-xs ${here ? 'font-bold' : 'text-white/85'} ${current && !here ? 'max-sm:hidden' : ''}`}>{T.tiers[t].name}</span></button></li>; })}</ol></div></div>;
}
