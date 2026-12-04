/**
 * 翻牌看板的純函式（不依賴 React，方便單元測試）。
 *
 * - 翻牌：新舊字串逐字比對，只有不同的格子標成 changed，元件只讓這些格子播放翻牌動畫；
 *   第一次渲染（prev 為 null）一律不翻。格數至少 min，不足補空白，長站名（臺北-環島）不截斷。
 *   每格依序延遲 45ms，每列再錯開 ROW_STAGGER_MS，看起來像機場的翻牌板一格一格翻過去。
 * - 可見列：以「預計開車時間」（表定 + 誤點分鐘）判斷是否已開出，誤點的車在表定時間過後仍留在看板上。
 * - 倒數：已到或已過顯示「現在」，1–59 分顯示「N 分」，60 分以上顯示「—」（時間欄已經足夠）；
 *   3 分鐘內算「即將發車」。
 * - 跨日：看板資料屬於某一天；過了午夜，現在的分鐘數要加 1440 才能和昨天的班次比較，
 *   隔超過一天就視為過期（Infinity），呼叫端應重新抓資料。
 */
import type { BoardEntry } from './types';

export interface FlapCell {
  ch: string;
  changed: boolean;
  delayMs: number;
}

export const ROW_STAGGER_MS = 70;
const CELL_STAGGER_MS = 45;

function pad(s: string, n: number): string[] {
  const chars = Array.from(s);
  while (chars.length < n) chars.push(' ');
  return chars;
}

export function flapCells(cur: string, prev: string | null, opts: { min: number; baseDelayMs?: number }): FlapCell[] {
  const chars = pad(cur, opts.min);
  const before = prev === null ? null : pad(prev, chars.length);
  const base = opts.baseDelayMs ?? 0;
  return chars.map((ch, i) => ({ ch, changed: before !== null && before[i] !== ch, delayMs: base + i * CELL_STAGGER_MS }));
}

export function etaLabel(depMin: number, nowMin: number): string {
  const m = depMin - nowMin;
  if (m <= 0) return '現在';
  return m < 60 ? `${m} 分` : '—';
}

export function isSoon(depMin: number, nowMin: number): boolean {
  return depMin - nowMin <= 3;
}

/** 某方向、尚未開出（預計開車時間 = 表定 + 誤點）的前 n 班，依表定開車時間排序 */
export function visibleRows(entries: BoardEntry[], dir: 0 | 1, nowMin: number, n: number): BoardEntry[] {
  return entries
    .filter((e) => e.direction === dir && e.depMin + e.delayMin >= nowMin)
    .sort((a, b) => a.depMin - b.depMin)
    .slice(0, n);
}

/** 以看板資料那天的午夜起算的分鐘數；today 比 boardDate 晚超過一天時回傳 Infinity */
export function minutesSince(boardDate: string, today: string, nowMin: number): number {
  if (today === boardDate) return nowMin;
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${boardDate}T00:00:00Z`)) / 86_400_000);
  return days === 1 ? nowMin + 1440 : Infinity;
}
