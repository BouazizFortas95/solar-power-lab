import { useState } from 'react';
import { isKind, QUESTIONS, TOPICS, type Card, type Topic } from '../engine/tiers';
import { asks, useGame, type Session } from '../store/game';
import { Icon, Modal, Sign, useT } from './common';

/** The name of a part with its sign, or an idea on a yellow label. */
export function CardName({ c }: { c: Card }) {
  const T = useT(); return isKind(c) ? <span className="flex items-center gap-2"><Sign k={c} className="size-6.5 text-use" />{T.kind[c]}</span> : <span className="rounded-md bg-warm px-2.5 py-0.5">{T.idea[c]}</span>;
}
/** Three lines about each new thing: what it does, how to use it and the usual mistake. */
export function CardModal({ cards, title, onClose }: { cards: Card[]; title: string; onClose: () => void }) {
  const T = useT(), rows = [T.ui.does, T.ui.spot, T.ui.trap];
  return <Modal title={title} onClose={onClose}><div className="grid gap-5">{cards.map((c) => <section key={c}><h3 className="flex text-lg leading-snug font-bold"><CardName c={c} /></h3>
    <dl className="mt-2 grid gap-1.5 leading-relaxed">{T.card[c].map((x, i) => <div key={i} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3"><dt className={i === 2 ? 'font-semibold text-bad' : 'text-mute'}>{rows[i]}</dt><dd>{x}</dd></div>)}</dl></section>)}</div>
    <button className="btn-main mt-6 min-h-11 w-full" onClick={onClose}>{T.ui.gotIt}</button></Modal>;
}
/** One subject of the academy, on its own. */
export function TopicModal({ t, onClose }: { t: Topic; onClose: () => void }) {
  const T = useT(), [name, what, trap] = T.topics[TOPICS.indexOf(t)];
  return <Modal title={name} onClose={onClose}><p className="leading-relaxed">{what}</p><p className="mt-3 flex gap-2 text-[15px] leading-relaxed text-mute"><Icon n="warn" className="mt-0.5 size-5 text-[#8a5a00]" /><span><span className="sr-only">{T.ui.trap}: </span>{trap}</span></p><button className="btn-main mt-5 min-h-11 w-full" onClick={onClose}>{T.ui.gotIt}</button></Modal>;
}
/** A question with fixed answers. Each answer gets its reply, and after a wrong one the player can choose again. */
export function Choice({ options, right, tried, onPick }: { options: { id: string; text: string; reply: string }[]; right: string; tried: string[]; onPick: (id: string) => void }) {
  const T = useT(), last = options.find((o) => o.id === tried.at(-1)), over = tried.includes(right);
  return <><ul className="mt-2.5 grid gap-2">{options.map(({ id, text }) => { const used = tried.includes(id), good = used && id === right; return <li key={id}><button className={`flex min-h-11 w-full items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-start text-[15px] leading-snug font-semibold ${good ? 'border-ok bg-ok/10 !opacity-100' : used ? 'border-line !opacity-60' : 'border-ink/20 enabled:hover:border-ink'}`} disabled={used || over} onClick={() => onPick(id)}><span className="flex-1">{text}</span>{used && <Icon n={good ? 'check' : 'close'} className={`size-5 ${good ? 'text-ok' : 'text-bad'}`} />}</button></li>; })}</ul>
    <p role="status" className="mt-2.5 text-[15px] leading-relaxed">{last && <><span className={`font-bold ${last.id === right ? 'text-ok' : 'text-bad'}`}>{last.id === right ? T.ui.yes : T.ui.no}</span> {last.reply}</>}</p></>;
}
/** The question after a mission. */
export function Question({ s }: { s: Session }) {
  const T = useT(), answer = useGame((g) => g.answer), Q = T.question[s.ref], { options, right } = QUESTIONS[s.ref], [ref] = useState(s.ref); if (ref !== s.ref || (!asks(s) && !s.tried.length)) return null;
  return <section className="mt-4 border-t border-line pt-3"><h3 className="text-sm font-normal text-mute">{T.ui.question}</h3><p className="mt-0.5 leading-snug font-bold">{Q.ask}</p><Choice options={options.map((id) => ({ id, text: Q.options[id][0], reply: Q.options[id][1] }))} right={right} tried={s.tried} onPick={answer} /></section>;
}
