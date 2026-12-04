/**
 * 看板輪詢的核心（不依賴 React 與瀏覽器，方便單元測試；lib/useLiveBoard.ts 接上真實的 fetch、計時器與分頁狀態）。
 *
 * - 對齊整分鐘：下一次在「下一個 intervalMs 的整數倍」觸發，讓倒數和頁面時鐘同步跳動。
 * - 分頁在背景（isHidden）時只排下一次、不抓資料；回到前景呼叫 onVisible() 立刻抓一次，
 *   不補發背景期間錯過的次數。
 * - 抓取失敗只呼叫 onError，不呼叫 onData，畫面保留上一次的資料。
 * - stop() 之後不再排程，進行中的請求回來也不會回呼。
 */
import type { BoardPayload } from './types';

export interface PollerDeps {
  fetchBoard(): Promise<BoardPayload>;
  onData(p: BoardPayload): void;
  onError(): void;
  isHidden(): boolean;
  schedule(fn: () => void, ms: number): unknown;
  cancel(handle: unknown): void;
  now(): number;
}

export function createPoller(deps: PollerDeps, intervalMs: number) {
  let handle: unknown = null;
  let stopped = true;

  const scheduleNext = () => {
    if (stopped) return;
    handle = deps.schedule(tick, intervalMs - (deps.now() % intervalMs));
  };

  const poll = () => {
    deps.fetchBoard().then(
      (p) => { if (!stopped) deps.onData(p); },
      () => { if (!stopped) deps.onError(); },
    );
  };

  function tick() {
    handle = null;
    scheduleNext();
    if (!deps.isHidden()) poll();
  }

  return {
    start() {
      stopped = false;
      scheduleNext();
    },
    stop() {
      stopped = true;
      if (handle !== null) deps.cancel(handle);
      handle = null;
    },
    onVisible() {
      if (stopped) return;
      if (handle !== null) deps.cancel(handle);
      handle = null;
      scheduleNext();
      poll();
    },
  };
}
