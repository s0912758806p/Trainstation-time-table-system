'use client';
/**
 * 看板每分鐘自動更新（components/DepartureBoard.tsx 使用）。
 *
 * 以 lib/liveBoardCore.ts 的 createPoller 對齊整分鐘輪詢 GET /api/board/[id]：
 * 分頁在背景時暫停、回到前景立刻抓一次；抓取失敗保留上一次的資料並把 status 設為 'error'。
 * 伺服器在臺鐵／TDX 失敗時會回傳模擬資料（source: 'mock'）：畫面原本是真實資料時，這種回應也當成失敗，
 * 不把模擬班次換上看板。date 是目前看板資料所屬的日期（跨午夜後會變成新的一天），車次連結用它。
 * 每次更新都保留上一次畫面用的 entries 與 nowMin（prevEntries／prevNowMin），讓元件逐字比對、
 * 只翻變動的格子；初始為 null，伺服器渲染的第一個畫面不播放動畫。
 * tick 每次更新加 1，元件用奇偶切換兩組相同的翻牌動畫，讓同一格連續變動時也會重新播放。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { minutesSince } from './flap';
import { nowMinTW, todayTW } from './format';
import { createPoller } from './liveBoardCore';
import type { BoardEntry, BoardPayload, DataSource } from './types';

const TIMEOUT_MS = 10_000;

interface LiveState {
  payload: BoardPayload;
  prevEntries: BoardEntry[] | null;
  nowMin: number;
  prevNowMin: number | null;
  tick: number;
  status: 'ok' | 'error';
}

export interface LiveBoard {
  entries: BoardEntry[];
  prevEntries: BoardEntry[] | null;
  nowMin: number;
  prevNowMin: number | null;
  tick: number;
  status: 'ok' | 'error';
  source: DataSource;
  date: string;
  paused: boolean;
  togglePause(): void;
}

/** 抓不到新資料時仍讓倒數往前走，畫面上的班次保持上一次的資料 */
function failed(s: LiveState): LiveState {
  return {
    ...s,
    prevEntries: s.payload.entries,
    prevNowMin: s.nowMin,
    nowMin: minutesSince(s.payload.date, todayTW(), nowMinTW()),
    tick: s.tick + 1,
    status: 'error',
  };
}

export function useLiveBoard(stationId: string, initial: BoardPayload, opts: { intervalMs?: number } = {}): LiveBoard {
  const intervalMs = opts.intervalMs ?? 60_000;
  const [state, setState] = useState<LiveState>({
    payload: initial, prevEntries: null, nowMin: initial.nowMin, prevNowMin: null, tick: 0, status: 'ok',
  });
  const [paused, setPaused] = useState(false);
  const resumed = useRef(false);

  useEffect(() => {
    if (paused) {
      resumed.current = true;
      return;
    }
    const controllers = new Set<AbortController>();
    const poller = createPoller({
      fetchBoard: async () => {
        const ctrl = new AbortController();
        controllers.add(ctrl);
        const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
        try {
          const res = await fetch(`/api/board/${encodeURIComponent(stationId)}`, { cache: 'no-store', signal: ctrl.signal });
          if (!res.ok) throw new Error(`board ${res.status}`);
          return (await res.json()) as BoardPayload;
        } finally {
          clearTimeout(timer);
          controllers.delete(ctrl);
        }
      },
      onData: (p) => setState((s) => (p.source === 'mock' && s.payload.source !== 'mock' ? failed(s) : {
        payload: p,
        prevEntries: s.payload.entries,
        prevNowMin: s.nowMin,
        nowMin: minutesSince(p.date, todayTW(), nowMinTW()),
        tick: s.tick + 1,
        status: 'ok',
      })),
      onError: () => setState(failed),
      isHidden: () => document.visibilityState === 'hidden',
      schedule: (fn, ms) => setTimeout(fn, ms),
      cancel: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      now: () => Date.now(),
    }, intervalMs);

    const onVisibility = () => { if (document.visibilityState === 'visible') poller.onVisible(); };
    poller.start();
    // 從暫停恢復時立刻抓一次；第一次掛載用伺服器渲染的資料，不必馬上重抓
    if (resumed.current) poller.onVisible();
    resumed.current = false;
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      poller.stop();
      for (const c of controllers) c.abort();
    };
  }, [stationId, intervalMs, paused]);

  const togglePause = useCallback(() => setPaused((p) => !p), []);

  return {
    entries: state.payload.entries,
    prevEntries: state.prevEntries,
    nowMin: state.nowMin,
    prevNowMin: state.prevNowMin,
    tick: state.tick,
    status: state.status,
    source: state.payload.source,
    date: state.payload.date,
    paused,
    togglePause,
  };
}
