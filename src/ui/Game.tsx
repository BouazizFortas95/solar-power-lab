import { useEffect, useState } from 'react';
import Scene from '../scene/Scene';
import type { Board, Season, Weather } from '../engine/types';
import { costOf } from '../engine/parts';
import { emptyBoard } from '../engine/board';
import { SEASONS, WEATHERS } from '../engine/sun';
import { BRIEFS, EXAMPLES, FAULTS, MISSIONS } from '../engine/content';
import { offers, PASS, passed, topicFor, TOPICS, type Tier } from '../engine/tiers';
import { asks, calm, checksOf, clueOf, goalOf, nextOf, useGame, type Tab, type View } from '../store/game';
import { eventText, fill, foundText, say } from '../i18n';
import { clueText } from '../i18n/clue';
import { CardModal, Question, TopicModal } from './Learn';
import { clock, Icon, LangSwitch, Modal, N, SoundSwitch, Stars, useT, type IconName } from './common';
import { EnergyPanel, PartsPanel, useKeys } from './Panel';
import { DayBand } from './Day';

function Ask({ title, text, yes, onYes, onClose }: { title: string; text: string; yes: string; onYes: () => void; onClose: () => void }) {
  const T = useT(); return <Modal title={title} onClose={onClose}><p className="leading-relaxed text-mute">{text}</p><div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={onClose}>{T.ui.cancel}</button><button className="btn-main" onClick={() => { onClose(); onYes(); }}>{yes}</button></div></Modal>;
}
/** Free lab: season, and the weather day by day. It only snows in winter. */
function Sky({ board, onClose }: { board: Board; onClose: () => void }) {
  const T = useT(), { act, lang } = useGame(), [season, setSeason] = useState<Season>(board.season), [days, setDays] = useState<Weather[]>(board.days), offered = WEATHERS.filter((w) => w !== 'snow' || season === 'winter'), real = days.map((w) => (offered.includes(w) ? w : 'grey'));
  return <Modal title={T.ui.sky} onClose={onClose}><h3 className="mb-1.5 text-sm font-semibold text-mute">{T.ui.season}</h3><div className="flex gap-1.5">{SEASONS.map((x) => <button key={x} className="chip flex-1" aria-pressed={season === x} onClick={() => setSeason(x)}>{T.season[x]}</button>)}</div>
    <h3 className="mt-4 mb-1.5 text-sm font-semibold text-mute">{T.ui.weather}</h3><ol className="grid gap-1.5">{real.map((w, i) => <li key={i}><label className="flex items-center gap-3"><Icon n={w} className="size-6" /><span className="flex-1 font-semibold">{say(lang, T.ui.dayN, { n: i + 1 })}</span><select className="slot" value={w} onChange={(e) => setDays(real.map((x, k) => (k === i ? (e.target.value as Weather) : x)))}>{offered.map((x) => <option key={x} value={x}>{T.weather[x]}</option>)}</select></label></li>)}</ol>
    <div className="mt-2 flex gap-2"><button className="btn-small" disabled={days.length > 6} onClick={() => setDays([...real, 'sunny'])}><Icon n="plus" className="size-4" />{T.ui.moreDays}</button><button className="btn-small" disabled={days.length < 2} onClick={() => setDays(real.slice(0, -1))}><Icon n="minus" className="size-4" />{T.ui.fewerDays}</button></div>
    <p className="mt-3 text-sm leading-relaxed text-mute">{T.ui.skyNote}</p><div className="mt-4 flex justify-end gap-2"><button className="btn" onClick={onClose}>{T.ui.cancel}</button><button className="btn-main" onClick={() => { act({ t: 'sky', season, days: real }); onClose(); }}>{T.ui.apply}</button></div></Modal>;
}
const BOARDS: Record<string, ['labEmpty' | 'labCabin' | 'labBig' | 'labPump', () => Board]> = { empty: ['labEmpty', emptyBoard], cabin: ['labCabin', EXAMPLES.cabin], big: ['labBig', EXAMPLES.big], pump: ['labPump', EXAMPLES.pump] };
function Top() {
  const T = useT(), { s, lang, go, submit, set, start, showAll, undo, past } = useGame(), [ask, setAsk] = useState(''), close = () => setAsk(''); if (!s) return null;
  const name = s.mode === 'mission' ? T.mission[s.ref].name : s.mode === 'fault' ? T.fault[s.ref].name : s.mode === 'exam' ? T.exam[s.ref].name : T.ui.lab, fresh = BOARDS[ask], soft = calm(s);
  const more: [string, string][] = s.mode === 'lab' ? Object.entries(BOARDS).map(([k, [t]]) => [k, T.ui[t]]) : [['restart', T.ui.restart], ...(s.strict ? [['all', T.ui.showAll] as [string, string]] : [])];
  return <header className="on-sun bg-sun [grid-area:top]"><div className="flex items-center gap-1 px-2 py-1 sm:gap-2 sm:px-3">
    <button className="icon-btn" aria-label={s.tier !== null ? T.ui.toLevel : s.mode === 'lab' ? T.ui.home : T.ui.list} onClick={() => (s.tier !== null ? go('tiers') : s.mode === 'lab' ? go('home') : go('list', s.mode))}><Icon n="back" /></button>
    <h1 className="line-clamp-2 min-w-0 flex-1 text-base leading-tight sm:text-xl">{name}</h1>
    {soft && <span className="px-2 text-sm whitespace-nowrap">{say(lang, T.ui.level, { n: s.tier! })}</span>}
    {s.mode !== 'lab' && !soft && <><span className="flex items-baseline gap-1.5 px-2 text-sm max-sm:hidden">{T.ui.mistakes}<span className="text-base font-bold tabular-nums">{s.mistakes}</span></span><span className="flex items-baseline gap-1.5 px-2 text-sm"><span className="max-sm:hidden">{T.ui.time}</span><span className="text-base font-bold" dir="ltr" aria-label={T.ui.time}><N>{clock(s.seconds)}</N></span></span></>}
    {s.mode === 'lab' && <button className="btn-main" aria-label={T.ui.sky} title={T.ui.sky} onClick={() => setAsk('sky')}><Icon n={s.board.days[0]} /><span className="max-sm:hidden">{T.ui.sky}</span></button>}
    {s.mode === 'exam' && <button className="btn-main" disabled={s.status === 'done'} onClick={() => setAsk('submit')}>{T.ui.submit}</button>}
    <button className="icon-btn" aria-label={T.ui.undo} title={T.ui.undo} disabled={!past.length || s.status !== 'play'} onClick={undo}><Icon n="undo" /></button><SoundSwitch /><button className="icon-btn" aria-label={T.ui.more} title={T.ui.more} onClick={() => setAsk('more')}><Icon n="more" className="size-6 [stroke-width:3]" /></button></div>
    {ask === 'sky' && <Sky board={s.board} onClose={close} />}
    {ask === 'more' && <Modal title={s.mode === 'lab' ? T.ui.labNew : name} onClose={close}><div className="grid gap-2">{more.map(([id, text]) => <button key={id} className="btn min-h-11" onClick={() => { if (id === 'all') { showAll(); close(); } else setAsk(id); }}>{text}</button>)}<div className="mt-2 border-t border-line pt-4 [&>button]:w-full"><LangSwitch /></div></div></Modal>}
    {ask === 'submit' && <Ask title={T.ui.submit} text={T.ui.submitAsk} yes={T.ui.submit} onYes={submit} onClose={close} />}
    {ask === 'restart' && <Ask title={T.ui.restart} text={T.ui.restartAsk} yes={T.ui.restart} onYes={() => start(s.mode, s.ref, s.tier)} onClose={close} />}
    {fresh && <Ask title={T.ui[fresh[0]]} text={T.ui.labAsk} yes={T.ui.replaceIt} onYes={() => { set({ lab: fresh[1]() }); start('lab', '', s.tier); }} onClose={close} />}
  </header>;
}

/** What to do now: the present step, the customer's complaint or the list of requirements. */
function Task() {
  const T = useT(), { s, lang, showMe, hint, hintsShown, test, set } = useGame(); if (!s || s.mode === 'lab') return null;
  const box = 'rise pointer-events-auto w-full max-w-[560px] rounded-2xl bg-card/97 px-4 py-2.5 shadow-[0_2px_18px_rgb(27_31_75/0.28)]', more = 'cursor-pointer text-sm font-semibold text-use', topic = s.tier === null ? undefined : topicFor(s, s.step);
  const read = topic && <button className="text-start text-sm font-semibold text-use underline underline-offset-4 hover:text-ink max-md:min-h-10" onClick={() => set({ topic })}>{say(lang, T.ui.readMore, { topic: T.topics[TOPICS.indexOf(topic)][0] })}</button>;
  if (s.mode === 'mission') {
    const goal = goalOf(s), n = MISSIONS.find((m) => m.id === s.ref)!.steps.length, M = T.mission[s.ref], open = s.found?.find((f) => !f.ok), next = clueOf(s); if (!goal) return null;
    return <section data-task className={box} aria-live="polite" key={s.step}>
      <div className="flex items-center justify-between gap-3"><p className="text-sm text-mute">{fill(T.ui.step, { n: s.step + 1, of: n })}</p><button className="btn-small" onClick={showMe}>{calm(s) && !s.clue ? T.ui.whatNow : T.ui.showMe}</button></div>
      <h2 className="mt-0.5 text-base leading-snug">{M.say[s.step]}</h2>
      {open && <p className="mt-1.5 rounded-lg bg-warm px-3 py-1.5 text-[15px] leading-snug"><span className="font-bold">{T.ui.now}:</span> {foundText(lang, s.board, open)}</p>}
      {next && next.c !== 'none' && <p className="rise mt-1.5 rounded-lg border-2 border-sun px-3 py-1.5 text-[15px] leading-snug">{clueText(lang, s.board, next)}</p>}
      <details className="mt-1 md:hidden"><summary className={more}>{T.ui.why}</summary><p className="mt-1 text-sm leading-relaxed text-mute">{M.why[s.step]}</p>{read}</details>
      <p className="mt-1 hidden text-sm leading-relaxed text-mute md:block">{M.why[s.step]}</p>{read && <div className="hidden md:block">{read}</div>}
      <div className="mt-2 flex gap-1" aria-hidden>{Array.from({ length: n }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < s.step ? 'bg-sun' : i === s.step ? 'bg-ink' : 'bg-line'}`} />)}</div>
    </section>;
  }
  const needs = <ul className="mt-2 grid gap-1.5 text-[15px] leading-snug">{checksOf(s).map((c, i) => { const m = s.failed?.[i]; return <li key={c.id} className="flex gap-2">{m === undefined ? <span className="mx-1 mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-ink" /> : <Icon n={m ? 'close' : 'check'} className={`mt-0.5 size-4.5 ${m ? 'text-bad' : 'text-ok'}`} />}<span><span className={m ? 'max-md:hidden' : ''}>{T.check[c.id]}</span>{m !== undefined && <span className="sr-only"> ({m ? T.ui.failed : T.ui.passed})</span>}{m && <span className="block text-sm font-semibold text-bad">{foundText(lang, s.board, m)}</span>}</span></li>; })}</ul>;
  if (s.mode === 'fault') { const f = T.fault[s.ref]; return <section data-task className={box} aria-live="polite">
    <div className="flex items-center justify-between gap-3"><p className="text-sm text-mute">{T.ui.customer}</p><button className="btn-small" disabled={hintsShown >= 2} onClick={hint}>{hintsShown >= 2 ? T.ui.noHints : T.ui.hint}</button></div>
    <p className="mt-1 text-base leading-snug font-semibold">{lang === 'ar' ? `«${f.say}»` : `“${f.say}”`}</p>
    {f.hints.slice(0, hintsShown).map((h) => <p key={h} className="rise mt-2 border-t border-line pt-2 text-sm leading-relaxed">{h}</p>)}
    <div className="relative mt-2 border-t border-line pt-2"><details className="min-h-10 [&>summary]:w-fit [&>summary]:py-2" open={innerWidth >= 860 || !!s.failed} key={String(!!s.failed)}><summary className={more}>{T.ui.should}</summary>{needs}</details>
    <button className="btn-main absolute end-0 top-2 max-md:px-3" onClick={test}>{T.ui.test}</button></div>
  </section>; }
  const brief = BRIEFS.find((b) => b.id === s.ref)!;
  return <section data-task className={`${box} !max-w-[480px]`}><p className="text-sm leading-relaxed text-mute">{T.exam[s.ref].text}</p><details className="mt-1.5" open={innerWidth >= 860}><summary className="cursor-pointer font-bold">{T.ui.needs}</summary>{needs}</details><p className="mt-2 border-t border-line pt-2 text-sm font-semibold">{say(lang, T.ui.cost, { n: costOf(s.board), of: brief.cost })}</p></section>;
}
function Notes() {
  const T = useT(), { note, lang, set, s } = useGame();
  useEffect(() => { if (!note) return; const t = setTimeout(() => useGame.setState((g) => (g.note?.id === note.id ? { note: null } : {})), note.ok ? 2200 : 9000); return () => clearTimeout(t); }, [note]);
  if (!note || !s) return null;
  if (note.ok) return <div role="status" key={note.id} className="rise rounded-lg bg-ink px-4 py-1.5 text-sm font-semibold text-white shadow">{say(lang, T.okay[note.code], note.p)}</div>;
  return <div role="alert" key={note.id} className="rise pointer-events-auto flex w-full max-w-[540px] items-start gap-2.5 rounded-xl border-2 border-bad bg-card py-2 ps-4 pe-1.5 text-[15px] leading-relaxed shadow-lg"><Icon n="warn" className="mt-0.5 size-5 text-bad" /><div className="flex-1">{note.event !== undefined ? eventText(lang, s.board, note.code, note.event) : say(lang, T.err[note.code], note.p)}</div><button className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-wash" aria-label={T.ui.close} onClick={() => set({ note: null })}><Icon n="close" className="size-4" /></button></div>;
}
function Views() {
  const T = useT(), { view, face, zoom, nums, set } = useGame(), btn = (n: IconName, name: string, run: () => void, on?: boolean, wide = false) => <button className={`grid size-10 place-items-center border-line hover:bg-wash not-first:border-t aria-pressed:bg-ink aria-pressed:text-white ${wide ? 'max-sm:hidden' : ''}`} aria-label={name} title={name} aria-pressed={on} onClick={run}><Icon n={n} className="size-5" /></button>, to = (v: View) => () => useGame.setState({ view: v, face: face + (v === view ? 1 : 0) });
  return <div className="pointer-events-auto grid shrink-0 overflow-hidden rounded-xl bg-card shadow-[0_2px_18px_rgb(27_31_75/0.28)]">{btn('all', T.ui.viewAll, to('all'), view === 'all')}{btn('yard', T.ui.viewYard, to('yard'), view === 'yard')}{btn('cabin', T.ui.viewCabin, to('cabin'), view === 'cabin')}{btn('plus', T.ui.zoomIn, () => useGame.setState({ zoom: zoom + 1 }), undefined, true)}{btn('minus', T.ui.zoomOut, () => useGame.setState({ zoom: zoom - 1 }), undefined, true)}{btn('nums', T.ui.nums, () => set({ nums: !nums }), nums, true)}</div>;
}
function Done() {
  const T = useT(), { s, go, set, start, best, look } = useGame(), [shown, setShown] = useState(false), done = s?.status === 'done', wait = s?.mode === 'mission' ? 1500 : 0;
  // First a moment to look at the plant: the last step often makes something run.
  useEffect(() => { setShown(false); if (!done) return; const t = setTimeout(() => setShown(true), wait); return () => clearTimeout(t); }, [done, wait]);
  if (!s || !done || !shown) return null;
  const next = nextOf(s), soft = calm(s), held = asks(s), over = s.tier !== null && !next && s.tier < 5 && passed(s.tier, best, look), f = s.mode === 'fault' ? FAULTS.find((x) => x.id === s.ref)! : null;
  return <Modal title={s.mode === 'mission' ? T.ui.done : f ? T.ui.fixed : T.ui.graded}>
    {s.stars && <Stars n={s.stars} big />}
    {f && <p className="mt-3 leading-relaxed">{T.fault[f.id].cause}</p>}
    {s.score && <><p className="flex items-baseline gap-3"><span dir="ltr"><span className="text-5xl font-extrabold tabular-nums">{s.score.total}</span> <span className="text-xl text-mute">/ 100</span></span><span className="ms-auto text-mute">{T.ui.grade}</span><span className="text-3xl font-extrabold">{s.score.grade}</span></p>
      <dl className="mt-3 grid gap-1">{s.score.rows.map((r) => <div key={r.k} className="flex justify-between"><dt>{r.k === 'needs' ? T.ui.needsRow : r.k === 'lean' ? T.ui.leanRow : T.ui.speedRow}</dt><dd className="font-semibold" dir="ltr">{r.got} / {r.max}</dd></div>)}</dl>
      <ul className="mt-3 grid gap-1.5 border-t border-line pt-3">{BRIEFS.find((b) => b.id === s.ref)!.checks.map((c, i) => { const ok = s.score!.met[i]; return <li key={c.id} className="flex gap-2"><Icon n={ok ? 'check' : 'close'} className={`mt-0.5 size-4.5 ${ok ? 'text-ok' : 'text-bad'}`} /><span>{T.check[c.id]}<span className="sr-only"> ({ok ? T.ui.passed : T.ui.failed})</span></span></li>; })}</ul></>}
    {s.mode === 'mission' && s.tier !== null && <Question s={s} />}
    {!soft && <dl className="mt-4 flex flex-wrap gap-x-7 gap-y-2 text-sm">{([[T.ui.time, clock(s.seconds)], [T.ui.mistakes, s.mistakes], ...(s.mode === 'exam' ? [] : [[T.ui.hints, s.hints]])] as [string, string | number][]).map(([k, v]) => <div key={k}><dt className="text-mute">{k}</dt><dd className="text-lg font-bold">{v}</dd></div>)}</dl>}
    <div className="mt-6 grid gap-2">{next && !held && (!s.score || s.score.total >= PASS) && <button className="btn-main min-h-11" onClick={() => start(next.mode, next.ref, s.tier)}>{T.ui.next}</button>}{over && !held && <button className="btn-main min-h-11" onClick={() => { set({ tier: (s.tier! + 1) as Tier }); go('tiers'); }}>{T.ui.nextLevel}</button>}<button className="btn" onClick={() => start(s.mode, s.ref, s.tier)}>{T.ui.again}</button><button className="btn" onClick={() => (s.tier !== null ? go('tiers') : go('list', s.mode))}>{s.tier !== null ? T.ui.toLevel : T.ui.list}</button></div>
  </Modal>;
}

const PANEL = { parts: PartsPanel, energy: EnergyPanel }, TABS: Tab[] = ['parts', 'energy'];
export default function Game() {
  const T = useT(), { s, sel, pull, tab, set, ready, tick, cards, topic } = useGame(); useKeys();
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) tick(); }, 1000); return () => clearInterval(t); }, [tick]);
  if (!s) return null; const tabs = TABS.filter((k) => k === 'parts' || offers(s, 'energy')), show = pull || !tabs.includes(tab) ? 'parts' : tab, Panel = PANEL[show];
  return <div className="game">
    <Top />
    <aside className="flex min-h-0 flex-col border-line bg-card [grid-area:panel] max-[859px]:border-t min-[860px]:border-s">{tabs.length > 1 && <div role="tablist" className="flex shrink-0 border-b border-line px-1">{tabs.map((k) => <button key={k} role="tab" aria-selected={show === k} className="min-h-11 flex-1 border-b-4 border-transparent font-semibold text-mute hover:text-ink aria-selected:border-sun aria-selected:text-ink" onClick={() => set({ tab: k, pull: null, ...(k === 'parts' && show === 'parts' ? { sel: null } : {}) })}>{T.ui[k]}</button>)}</div>}
      <div className="min-h-0 flex-1 overflow-y-auto" key={show === 'parts' ? `${sel}${pull}` : show}><Panel /></div></aside>
    <div className="relative isolate min-h-0 min-w-0 overflow-hidden bg-air [grid-area:view]">
      <div className="absolute inset-0 isolate" dir="ltr"><Scene board={s.board} /></div>
      {!ready && <div role="status" className="absolute inset-0 z-30 grid place-content-center justify-items-center gap-4 bg-air"><span className="size-8 animate-spin rounded-full border-4 border-ink/20 border-t-sun" />{T.ui.loading}</div>}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between gap-2 p-2.5 sm:p-3">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0 flex-1"><Task /></div><Views /></div>
        <div className="grid grid-cols-[minmax(0,1fr)] justify-items-center"><Notes /></div>
      </div>
    </div>
    <DayBand /><Done />{ready && (topic ? <TopicModal t={topic} onClose={() => set({ topic: null })} /> : cards.length > 0 && <CardModal cards={cards} title={T.ui.meet} onClose={() => set({ cards: [] })} />)}
  </div>;
}
