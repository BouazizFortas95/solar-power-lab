import type { Board } from './types';
import type { Brief } from './content';
import { judge } from './goals';
import { costOf } from './parts';

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** One finished mission or repair. `mistakes` counts refused actions, `hints` also counts "Show me". */
export interface Run { mistakes: number; hints: number; seconds: number; par: number }
export function stars({ mistakes, hints, seconds, par }: Run): 1 | 2 | 3 {
  if (hints === 0 && mistakes <= 2 && seconds <= par * 2) return 3;
  return hints <= 2 && mistakes <= 5 ? 2 : 1;
}

export type RowKey = 'needs' | 'lean' | 'time';
export interface Score { rows: { k: RowKey; got: number; max: number }[]; total: number; grade: string; met: boolean[]; cost: number }
/** Exam result. A low price and speed only count for the share of the work that was really delivered. */
export function examScore(b: Board, brief: Brief, seconds: number): Score {
  const met = brief.checks.map((c) => judge(b, c).every((f) => f.ok)), share = met.filter(Boolean).length / met.length, cost = costOf(b);
  const rows = [
    { k: 'needs' as const, max: 70, got: Math.round(70 * share) },
    { k: 'lean' as const, max: 15, got: Math.round(15 * share * clamp(2 - cost / brief.cost)) },
    { k: 'time' as const, max: 15, got: Math.round(15 * share * clamp(2 - seconds / brief.par)) },
  ];
  const total = rows.reduce((n, r) => n + r.got, 0);
  return { rows, total, met, cost, grade: total >= 90 ? 'A' : total >= 80 ? 'B' : total >= 70 ? 'C' : total >= 60 ? 'D' : 'F' };
}
