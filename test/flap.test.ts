/**
 * 翻牌看板的純函式：哪些格子要翻、倒數文字、各方向可見的班次、跨日分鐘數。
 */
import { describe, expect, it } from 'vitest';
import { etaLabel, flapCells, isSoon, minutesSince, visibleRows } from '@/lib/flap';
import type { BoardEntry } from '@/lib/types';

describe('flapCells', () => {
  it('marks only the cells that differ from the previous value', () => {
    expect(flapCells('16:07', '16:02', { min: 5 }).map((c) => c.changed)).toEqual([false, false, false, false, true]);
  });

  it('does not animate on first render', () => {
    expect(flapCells('434', null, { min: 4 }).every((c) => !c.changed)).toBe(true);
  });

  it('pads to at least four cells and keeps long names whole', () => {
    expect(flapCells('基隆', null, { min: 4 }).map((c) => c.ch)).toEqual(['基', '隆', ' ', ' ']);
    expect(flapCells('臺北-環島', null, { min: 4 })).toHaveLength(5);
  });

  it('staggers cells by 45ms from the base delay', () => {
    expect(flapCells('12', '34', { min: 2, baseDelayMs: 70 }).map((c) => c.delayMs)).toEqual([70, 115]);
  });

  it('flips padded cells when a longer value becomes shorter', () => {
    expect(flapCells('基隆', '新左營', { min: 4 }).map((c) => c.changed)).toEqual([true, true, true, false]);
  });
});

describe('etaLabel / isSoon', () => {
  it('formats the countdown', () => {
    expect(etaLabel(600, 600)).toBe('現在');
    expect(etaLabel(599, 600)).toBe('現在');
    expect(etaLabel(608, 600)).toBe('8 分');
    expect(etaLabel(659, 600)).toBe('59 分');
    expect(etaLabel(660, 600)).toBe('—');
  });

  it('treats three minutes or less as soon', () => {
    expect(isSoon(603, 600)).toBe(true);
    expect(isSoon(604, 600)).toBe(false);
  });
});

describe('visibleRows', () => {
  const e = (depMin: number, direction: 0 | 1): BoardEntry => ({
    time: '', depMin, trainNo: String(depMin), type: 'qj', typeName: '區間', destName: '基隆', platform: '—', delayMin: 0, direction,
  });

  it('keeps one direction, drops departed trains, sorts and limits', () => {
    const rows = visibleRows([e(605, 0), e(590, 0), e(601, 1), e(603, 0), e(620, 0)], 0, 600, 2);
    expect(rows.map((r) => r.depMin)).toEqual([603, 605]);
  });

  it('keeps a late train on the board until its expected departure', () => {
    const late = { ...e(598, 0), delayMin: 8 };
    expect(visibleRows([late, e(610, 0)], 0, 601, 5).map((r) => r.depMin)).toEqual([598, 610]);
    expect(visibleRows([late], 0, 607, 5)).toHaveLength(0);
  });
});

describe('minutesSince', () => {
  it('minutesSince handles the day rollover', () => {
    expect(minutesSince('2026-12-04', '2026-12-04', 1438)).toBe(1438);
    expect(minutesSince('2026-12-04', '2026-12-05', 1)).toBe(1441);
    expect(minutesSince('2026-12-04', '2026-12-07', 1)).toBe(Infinity);
  });
});
