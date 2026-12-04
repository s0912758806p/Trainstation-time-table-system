/**
 * 看板輪詢核心（lib/liveBoardCore.ts）：對齊整分鐘、背景時跳過、回到前景只補抓一次、失敗不覆蓋舊資料。
 * 用假的排程與時鐘，不依賴真實計時器。
 */
import { describe, expect, it, vi } from 'vitest';
import { createPoller } from '@/lib/liveBoardCore';
import type { BoardPayload } from '@/lib/types';

const PAYLOAD: BoardPayload = { entries: [], source: 'tra', date: '2026-12-04', nowMin: 600 };
const flush = () => new Promise((r) => setTimeout(r, 0));

function harness(opts: { now?: number; hidden?: boolean; fail?: boolean } = {}) {
  let now = opts.now ?? Date.parse('2026-12-04T02:00:42.000Z');
  let hidden = opts.hidden ?? false;
  const timers: { fn: () => void; ms: number; id: number }[] = [];
  let nextId = 1;
  const deps = {
    fetchBoard: vi.fn(async () => {
      if (opts.fail) throw new Error('network');
      return PAYLOAD;
    }),
    onData: vi.fn(),
    onError: vi.fn(),
    isHidden: () => hidden,
    schedule: vi.fn((fn: () => void, ms: number) => {
      const t = { fn, ms, id: nextId++ };
      timers.push(t);
      return t.id;
    }),
    cancel: vi.fn((id: unknown) => {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    }),
    now: () => now,
  };
  /** 觸發最早排定的計時器，時鐘前進到那一刻 */
  const fire = () => {
    const t = timers.shift();
    if (!t) throw new Error('no timer');
    now += t.ms;
    t.fn();
  };
  return { deps, fire, timers, setHidden: (v: boolean) => { hidden = v; } };
}

describe('createPoller', () => {
  it('schedules the first poll at the next whole minute', () => {
    const h = harness();
    createPoller(h.deps, 60_000).start();
    expect(h.deps.schedule).toHaveBeenCalledTimes(1);
    expect(h.timers[0].ms).toBe(18_000);
  });

  it('polls on each tick and hands the data over', async () => {
    const h = harness();
    createPoller(h.deps, 60_000).start();
    h.fire();
    await flush();
    expect(h.deps.fetchBoard).toHaveBeenCalledTimes(1);
    expect(h.deps.onData).toHaveBeenCalledWith(PAYLOAD);
    expect(h.timers[0].ms).toBe(60_000);
  });

  it('skips polls while hidden', async () => {
    const h = harness({ hidden: true });
    createPoller(h.deps, 60_000).start();
    h.fire();
    await flush();
    expect(h.deps.fetchBoard).not.toHaveBeenCalled();
    expect(h.timers).toHaveLength(1);
  });

  it('refetches once when the page becomes visible again', async () => {
    const h = harness({ hidden: true });
    const p = createPoller(h.deps, 60_000);
    p.start();
    for (let i = 0; i < 5; i++) h.fire();
    h.setHidden(false);
    p.onVisible();
    await flush();
    expect(h.deps.fetchBoard).toHaveBeenCalledTimes(1);
    expect(h.timers).toHaveLength(1);
  });

  it('keeps the last entries when a poll fails', async () => {
    const h = harness({ fail: true });
    createPoller(h.deps, 60_000).start();
    h.fire();
    await flush();
    expect(h.deps.onError).toHaveBeenCalledTimes(1);
    expect(h.deps.onData).not.toHaveBeenCalled();
    expect(h.timers).toHaveLength(1);
  });

  it('stops scheduling and ignores late responses after stop', async () => {
    const h = harness();
    const p = createPoller(h.deps, 60_000);
    p.start();
    h.fire();
    p.stop();
    await flush();
    expect(h.deps.onData).not.toHaveBeenCalled();
    expect(h.timers).toHaveLength(0);
  });
});
