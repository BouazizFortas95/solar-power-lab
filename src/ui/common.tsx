import { createPortal } from 'react-dom';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Kind } from '../engine/types';
import { useGame } from '../store/game';
import { dicts } from '../i18n';
import { SYMBOL } from './symbols';

export const useT = () => dicts[useGame((s) => s.lang)];
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const PATHS = {
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', more: 'M12 5.500v.01M12 12v.01M12 18.500v.01', sound: 'M4 9v6h4l5 4V5L8 9H4M16.500 8.500a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12', mute: 'M4 9v6h4l5 4V5L8 9H4M17 9l5 6M22 9l-5 6', check: 'M5 12.500l4.500 4.500L19 7.500', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', warn: 'M12 4l9.500 16h-19zM12 10v4.500M12 17.300v.01',
  play: 'M8 5.500v13l10.500-6.500z', pause: 'M8.500 6v12M15.500 6v12', fast: 'M4 6.500v11l8-5.500zM12 6.500v11l8-5.500z', hour: 'M20 12a8 8 0 1 1-2.500-5.800M20 4.500v4h-4M12 7.500V12l-3 2', morning: 'M6 6v12M19 6.500v11L9.500 12z', undo: 'M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-3', nums: 'M5 9l2.500-2v10M12 9a2.700 2.700 0 0 1 5.300.8c0 2.500-5.300 4.200-5.300 7.200h5.800',
  all: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', yard: 'M7.500 6h9l3 10h-15zM12 6v10M6 11h12M12 16v4', cabin: 'M3.500 11.500L12 4.500l8.500 7M6 10v9.500h12V10M10 19.500V14h4v5.500',
  sunny: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400', mixed: 'M9 3v1.500M3.500 8.500H5M4.900 4.900L6 6M13.500 5l-1 1M6.300 10.500a3.500 3.500 0 0 1 6.200-2.700M8 19.500a3.800 3.800 0 0 1 .3-7.600 5 5 0 0 1 9.500 1.100 3.300 3.300 0 0 1-.3 6.500z', grey: 'M7 18.500a4.300 4.300 0 0 1 .4-8.600 5.600 5.600 0 0 1 10.700 1.300 3.700 3.700 0 0 1-.4 7.300z', snow: 'M7 14.500a4 4 0 0 1 .4-8 5.400 5.400 0 0 1 10.300 1.300 3.400 3.400 0 0 1-.4 6.700M8 18v.01M12 16.500v.01M12 20.500v.01M16 18v.01',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ n, className = 'size-5' }: { n: IconName; className?: string }) => <svg viewBox="0 0 24 24" className={`shrink-0 ${className} ${n === 'back' || n === 'undo' ? 'rtl:-scale-x-100' : ''}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[n]} /></svg>;
/** Digits of equal width, so that running numbers stand still. This font would widen spaces, colons and points as well, so only the digits get it. */
export const N = ({ children }: { children: string | number }) => <>{String(children).split(/(\d+)/).map((x, i) => (i % 2 ? <span key={i} className="tabular-nums">{x}</span> : x))}</>;
/** Drawing of a part */
export const Sign = ({ k, className = 'size-6' }: { k: Kind; className?: string }) => <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={SYMBOL[k]} /></svg>;
export function Stars({ n, big = false }: { n: number; big?: boolean }) {
  const T = useT();
  return <span role="img" aria-label={T.ui.stars.replace('{n}', String(n))} className="inline-flex gap-0.5">{[1, 2, 3].map((i) => <svg key={i} viewBox="0 0 24 24" className={big ? 'size-10' : 'size-4.5'} fill={i <= n ? '#f0a000' : '#e8ecf6'} stroke={i <= n ? '#8a5a00' : '#aab2cf'} strokeWidth={1.2} aria-hidden><path d="M12 3l2.700 5.800 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z" /></svg>)}</span>;
}
export const LangSwitch = ({ sky = false }: { sky?: boolean }) => { const { lang, set } = useGame(); return <button className={sky ? 'btn-sky' : 'btn'} lang={lang === 'en' ? 'ar' : 'en'} onClick={() => set({ lang: lang === 'en' ? 'ar' : 'en' })}>{lang === 'en' ? 'العربية' : 'English'}</button>; };
export const SoundSwitch = () => { const { sound, set } = useGame(), T = useT(); return <button className="icon-btn" aria-label={sound ? T.ui.mute : T.ui.sound} title={sound ? T.ui.mute : T.ui.sound} onClick={() => set({ sound: !sound })}><Icon n={sound ? 'sound' : 'mute'} /></button>; };

/** Focus for a panel that replaced the button that opened it. Leaves the focus alone if it is still somewhere. */
export function useLanding<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => { if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true }); }, []);
  return ref;
}

/** Dialog that takes focus, keeps it inside, closes on Escape and gives focus back. */
export function Modal({ title, onClose, children, wide = false }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  const T = useT(), ref = useRef<HTMLDivElement>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null; ref.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && close.current) { e.stopPropagation(); close.current(); }
      if (e.key !== 'Tab') return;
      const f = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,summary,a[href]')], a = document.activeElement;
      if (!f.length) { e.preventDefault(); return; }
      if (e.shiftKey ? a === f[0] || a === ref.current : a === f[f.length - 1]) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('keydown', k, true); before?.focus?.(); };
  }, []);
  // Drawn in the page body, so a dialog opened from the dark bar does not take over its light text.
  return createPortal(<div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/55 p-3">
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`rise max-h-[calc(100dvh-1.5rem)] w-full overflow-y-auto rounded-2xl bg-card p-5 shadow-2xl outline-none sm:p-6 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
      <div className="mb-3 flex items-start justify-between gap-4"><h2 className="text-2xl leading-snug font-bold">{title}</h2>{onClose && <button className="icon-btn -me-2 -mt-1" onClick={onClose} aria-label={T.ui.close}><Icon n="close" /></button>}</div>
      {children}
    </div>
  </div>, document.body);
}
