# 翻牌看板與緊湊版面（v2.2）實作計劃

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 車站看板每分鐘自動更新，變動的字以機場式翻牌動畫切換；首頁、車站頁、查詢結果改成資訊更緊湊的版面。

**Architecture:** 新增 `GET /api/board/[id]` 回傳某站看板資料；看板改成 client 元件，以 `useLiveBoard` 每分鐘輪詢這支 API，並用純函式 `flapCells` 比對新舊字串，只讓變動的格子播放 CSS 翻牌動畫。版面改動只動頁面與既有元件的排版，資料層（`lib/data`）不變。

**Tech Stack:** Next.js 16 App Router（Route Handler）、React 19、Tailwind CSS 4 + `app/globals.css` 元件樣式、Vitest（node 環境）、Playwright（`page.clock`、`page.route`、`emulateMedia`）。

**Spec:** Claude Design canvas「台鐵時刻 · Redesign」第四列「v2.2 提案」五張畫面：
- 翻牌看板元件：https://claude.ai/artifact/3bjnh7jvwn6gLUvfTUkRxh#artboard-FlapBoard
- 首頁：#artboard-CompactHome；車站頁：#artboard-CompactStation；查詢結果：#artboard-CompactResults；手機看板：#artboard-MobileBoard

設計稿的翻牌邏輯（`project/FlapBoard.dc.html`）可以直接當成行為參考：只翻變動的格子、兩組同內容的 keyframes 交替使用、每格錯開 45ms、每列錯開 70ms。

## 已定案的決定（使用者 2026-12-04 授權「照你的判斷」）

| 項目 | 決定 | 不採用的做法與原因 |
|---|---|---|
| 更新機制 | client 每 60 秒輪詢 `/api/board/[id]`，對齊整分鐘；分頁隱藏時暫停，回到前景立即抓一次 | `router.refresh()`：會重跑整頁的伺服器資料（車站清單、查詢表單），太重。SSE／WebSocket：資料每分鐘才變一次，Vercel serverless 上不划算 |
| 翻牌範圍 | 時間、車次、開往逐字翻；車種徽章、倒數整格翻；頂部時鐘逐字翻 | 整列重繪：看不出哪裡變了 |
| 首次載入 | 伺服器渲染的文字直接顯示，不播放動畫；第一次輪詢之後才翻 | 載入就全部翻：干擾閱讀、拖慢首屏 |
| 欄位 | 時間、車次、車種、開往、倒數。只有非表定資料（TDX，`scheduled === false`）才多顯示月台與狀態 | 臺鐵開放資料的月台全是「—」、狀態全是「表定」，佔寬度卻沒有資訊 |
| 倒數 | `≤ 0` 顯示「現在」；1–59 分顯示「N 分」；≥ 60 分顯示「—」；≤ 3 分用綠色 | ≥ 60 分還顯示「1 時 5 分」：欄位放不下，時間欄已經足夠 |
| 方向 | 桌面（≥ 1024px）兩個方向並排；較窄時用分頁切換 | 永遠分頁：桌面一次只能看一半 |
| 每方向列數 | 首頁 8、車站頁 10、手機 8 | — |
| 無障礙 | 翻牌格子 `aria-hidden`，另放 `sr-only` 完整文字；不加 `aria-live` | `aria-live`：每分鐘朗讀整張看板，干擾螢幕閱讀器使用者 |
| 減少動態 | `prefers-reduced-motion: reduce` 時不播放動畫，只換字 | — |
| 暫停 | 看板標題列有「暫停更新／繼續更新」按鈕（`aria-pressed`） | — |
| 首頁 | 移除深藍 hero 與營運公告區塊（公告仍在右上角通知鈴）；會員統計只留在會員中心；查詢表單改成單列 | — |
| 車站頁 | 左側 300px 車站清單改成標題列裡的「切換車站」按鈕，沿用現有 `StationPicker` 對話框（內建搜尋與地區分頁） | 設計稿畫的是輸入框加地區分段鈕；`StationPicker` 已經有同樣的功能，而且在手機上也能用 |
| 查詢結果 | 卡片改成一班一列的表格（≥ 768px）；篩選從側欄移到列表上方的一列 | — |

## Global Constraints

- 資料層 `lib/data`、`lib/tra`、`lib/tdx` 的行為不變；`getBoard()` 仍是看板唯一的資料來源。
- 頁尾資料來源標示（`components/TopBar.tsx` 的 `SOURCE_NOTE`）不變。
- 觸控目標 ≥ 44px；文字對比 ≥ 4.5:1；不得出現水平捲動（`e2e/layout.mobile.spec.ts` 會檢查）。
- 不新增任何 npm 套件；動畫只用 CSS。
- `/api/board/[id]` 的 `id` 只接受 `^\d{4}$`，其餘回 400，不呼叫資料層（同 `docs/architecture.md` 的外部 API 參數檢查原則）。
- 跨專案鐵律：同一個 PR 內同步更新 README（功能、截圖、常見問題）、CHANGELOG（未發佈段落）、被改動檔案的檔頭註解、`docs/architecture.md`（新增一條決定）。
- 每個 Task 結束時 `npm run lint`、`npm run typecheck`、`npm test` 都要通過。

## Review Focus

1. **分頁長時間在背景或筆電睡眠後回來**：應該立刻抓一次新資料，而不是一次補發多個請求或顯示好幾小時前的看板。→ Task 3 測試 `refetches once when the page becomes visible again`。
2. **API 失敗或逾時**：保留上一次的看板，標題列的說明文字改成「更新失敗，將於下一分鐘重試」，不清空、不亂翻。→ Task 3 測試 `keeps the last entries when a poll fails`。
3. **跨過午夜**：23:58 載入的看板，在 00:01 時倒數不可變成負數或一千多分；跨日後要重新抓資料。→ Task 1 測試 `minutesSince handles the day rollover`。
4. **使用者開啟「減少動態」**：完全不播放翻牌動畫，只換字。→ Task 4 e2e `reduced motion disables the flip animation`。
5. **某方向沒有班次（深夜）或站名特別長（臺北-環島、5 個字）**：顯示「今日此方向已無班次」；長站名不被截斷也不撐破欄寬。→ Task 1 測試 `pads to at least four cells and keeps long names whole`、Task 4 e2e `empty direction shows the no-trains row`。

---

## File Structure

| 檔案 | 動作 | 責任 |
|---|---|---|
| `lib/flap.ts` | 新增 | 純函式：翻牌格子、倒數文字、可見列、跨日分鐘數 |
| `app/api/board/[id]/route.ts` | 新增 | 看板資料 API（含參數檢查與快取標頭） |
| `lib/useLiveBoard.ts` | 新增 | client hook：輪詢、背景暫停、失敗保留舊資料、暫停開關 |
| `components/FlapText.tsx` | 新增 | 把 `FlapCell[]` 畫成翻牌格子＋ sr-only 文字 |
| `components/DepartureBoard.tsx` | 改寫 | 使用上述三者；並排／分頁兩種排版；欄位依 `scheduled` 決定 |
| `app/globals.css` | 修改 | `.flap*`、`.fx-a/.fx-b` keyframes、reduced-motion、看板緊湊欄寬 |
| `app/(site)/page.tsx`、`components/SearchForm.tsx`、`components/HomeWidgets.tsx` | 修改 | 緊湊首頁、單列查詢列、常用路線 chips、精簡下一趟行程 |
| `app/(site)/stations/[id]/page.tsx`、`components/StationSwitcher.tsx`（新增） | 修改／新增 | 緊湊車站頁；切換車站按鈕 |
| `components/ResultsList.tsx` | 改寫 | 表格列、上方篩選列 |
| `test/flap.test.ts`、`test/board-api.test.ts` | 新增 | 單元測試 |
| `e2e/board.spec.ts` | 新增 | 翻牌、減少動態、暫停、空方向 |
| `e2e/site.spec.ts`、`e2e/search.spec.ts` | 修改 | 配合新版面更新選擇器 |

---

### Task 1: 翻牌與看板的純函式 `lib/flap.ts`

**Files:**
- Create: `lib/flap.ts`
- Test: `test/flap.test.ts`

**Interfaces:**
- Produces:
  - `type FlapCell = { ch: string; changed: boolean; delayMs: number }`
  - `flapCells(cur: string, prev: string | null, opts: { min: number; baseDelayMs?: number }): FlapCell[]`：格數 = `max(min, [...cur].length)`；不足補 `' '`；`prev === null` 時全部 `changed: false`；逐格比對（`prev` 同樣補齊）；`delayMs = baseDelayMs + i * 45`。
  - `etaLabel(depMin: number, nowMin: number): string`：規則見「已定案的決定」表格。
  - `isSoon(depMin: number, nowMin: number): boolean`：`depMin - nowMin <= 3`。
  - `visibleRows(entries: BoardEntry[], dir: 0 | 1, nowMin: number, n: number): BoardEntry[]`：該方向、`depMin >= nowMin`、依 `depMin` 排序、取前 `n` 筆。
  - `minutesSince(boardDate: string, today: string, nowMin: number): number`：`today === boardDate` 回 `nowMin`；`today` 是隔天回 `nowMin + 1440`；其他情況回 `Infinity`（看板已過期，呼叫端要重抓）。
  - `ROW_STAGGER_MS = 70`

- [ ] **Step 1: 寫失敗的測試** `test/flap.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { etaLabel, flapCells, isSoon, minutesSince, visibleRows } from '@/lib/flap';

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
});

describe('etaLabel / isSoon', () => {
  it('formats the countdown', () => {
    expect(etaLabel(600, 600)).toBe('現在');
    expect(etaLabel(599, 600)).toBe('現在');
    expect(etaLabel(608, 600)).toBe('8 分');
    expect(etaLabel(660, 600)).toBe('—');
    expect(isSoon(603, 600)).toBe(true);
    expect(isSoon(604, 600)).toBe(false);
  });
});

describe('visibleRows', () => {
  const e = (depMin: number, direction: 0 | 1) => ({ time: '', depMin, trainNo: String(depMin), type: 'qj', typeName: '區間', destName: '基隆', platform: '—', delayMin: 0, direction }) as const;
  it('keeps one direction, drops departed trains, sorts and limits', () => {
    const rows = visibleRows([e(605, 0), e(590, 0), e(601, 1), e(603, 0), e(620, 0)], 0, 600, 2);
    expect(rows.map((r) => r.depMin)).toEqual([603, 605]);
  });
});

describe('minutesSince', () => {
  it('minutesSince handles the day rollover', () => {
    expect(minutesSince('2026-12-04', '2026-12-04', 1438)).toBe(1438);
    expect(minutesSince('2026-12-04', '2026-12-05', 1)).toBe(1441);
    expect(minutesSince('2026-12-04', '2026-12-07', 1)).toBe(Infinity);
  });
});
```

- [ ] **Step 2: 執行測試確認失敗** — `npx vitest run test/flap.test.ts`，預期 FAIL（找不到 `@/lib/flap`）。
- [ ] **Step 3: 實作 `lib/flap.ts`**（純函式，不 import React；檔頭註解說明翻牌規則與倒數規則）。字串以 `Array.from` 切字，避免日後遇到 BMP 以外的字元被切半。
- [ ] **Step 4: 執行測試確認通過** — `npx vitest run test/flap.test.ts`，預期 PASS。
- [ ] **Step 5: Commit** — `git add lib/flap.ts test/flap.test.ts && git commit -m "Add split-flap and board row helpers"`

### Task 2: 看板資料 API `GET /api/board/[id]`

**Files:**
- Create: `app/api/board/[id]/route.ts`
- Test: `test/board-api.test.ts`
- Modify: `docs/architecture.md`（新增決定「看板每分鐘輪詢 API，不用 router.refresh 或 SSE（2026-12）」）、README 的「專案結構」與「安全性」段落

**Interfaces:**
- Consumes: `getBoard(id)`、`getStation(id)`（`lib/data`）、`todayTW()`、`nowMinTW()`（`lib/format`）。
- Produces: `GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response>`，回應 JSON `BoardPayload = { entries: BoardEntry[]; source: DataSource; date: string; nowMin: number }`（型別放在 `lib/types.ts`）。

- [ ] **Step 1: 寫失敗的測試** `test/board-api.test.ts`：以 `vi.mock('@/lib/data')` 換掉 `getBoard`、`getStation`。

```ts
it('rejects malformed station ids without touching the data layer', async () => {
  const res = await GET(new Request('http://x/api/board/abc'), { params: Promise.resolve({ id: '../x' }) });
  expect(res.status).toBe(400);
  expect(getBoard).not.toHaveBeenCalled();
});
it('returns 404 for an unknown station', async () => {
  vi.mocked(getStation).mockResolvedValue({ data: null, source: 'mock' });
  expect((await GET(req('9999'), ctx('9999'))).status).toBe(404);
});
it('returns the board with a short shared cache', async () => {
  vi.mocked(getStation).mockResolvedValue({ data: STATION_1000, source: 'tra' });
  vi.mocked(getBoard).mockResolvedValue({ data: [ENTRY], source: 'tra' });
  const res = await GET(req('1000'), ctx('1000'));
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('public, s-maxage=30, stale-while-revalidate=30');
  expect(await res.json()).toMatchObject({ entries: [ENTRY], source: 'tra', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
});
```

- [ ] **Step 2: 執行測試確認失敗** — `npx vitest run test/board-api.test.ts`。
- [ ] **Step 3: 實作 route**：`id` 不符 `^\d{4}$` → `400`；`getStation` 查無 → `404`；否則回傳 `BoardPayload`，加上上面的 `Cache-Control`。錯誤回應本文只放簡短訊息，不帶例外內容。
- [ ] **Step 4: 執行測試確認通過**，並 `npm run build` 確認路由出現在 build 輸出（`ƒ /api/board/[id]`）。
- [ ] **Step 5: 更新文件並 Commit** — architecture.md 新決定、README 結構樹與安全性段落；`git commit -m "Add board API for live departure boards"`

### Task 3: 輪詢 hook `lib/useLiveBoard.ts`

**Files:**
- Create: `lib/useLiveBoard.ts`（`'use client'`）
- Create: `lib/liveBoardCore.ts`（hook 的可測核心，不 import React）
- Test: `test/live-board.test.ts`

**Interfaces:**
- Consumes: `BoardPayload`（Task 2）、`minutesSince`（Task 1）、`todayTW`、`nowMinTW`。
- Produces:
  - `useLiveBoard(stationId: string, initial: BoardPayload, opts?: { intervalMs?: number }): { entries: BoardEntry[]; prevEntries: BoardEntry[] | null; nowMin: number; prevNowMin: number | null; tick: number; status: 'ok' | 'error'; paused: boolean; togglePause(): void }`
    - `tick` 每次資料或分鐘變動就加 1，元件用 `tick % 2` 決定 `fx-a`／`fx-b`。
    - `prevEntries`／`prevNowMin` 是上一次畫面用的值，給 `flapCells` 比對；初始為 `null`（不播放動畫）。
  - `createPoller(deps: { fetchBoard(): Promise<BoardPayload>; onData(p: BoardPayload): void; onError(): void; isHidden(): boolean; schedule(fn: () => void, ms: number): unknown; cancel(h: unknown): void; now(): number }, intervalMs: number): { start(): void; stop(): void; onVisible(): void }` —— 對齊下一個整分鐘排程；`isHidden()` 為真時跳過該次；`onVisible()` 立即抓一次並重新排程（不補發錯過的次數）。

- [ ] **Step 1: 寫失敗的測試** `test/live-board.test.ts`（用假的 `schedule`／`now`，不依賴真實計時器）：
  - `schedules the first poll at the next whole minute`：`now()` 為 `10:00:42.000` → 第一次排程延遲 `18000`。
  - `skips polls while hidden`：`isHidden()` 為真時觸發排程，`fetchBoard` 不被呼叫，但仍排下一次。
  - `refetches once when the page becomes visible again`：隱藏期間經過 5 個週期，`onVisible()` 後 `fetchBoard` 只被呼叫 1 次。
  - `keeps the last entries when a poll fails`：`fetchBoard` reject → 呼叫 `onError`，不呼叫 `onData`。
- [ ] **Step 2: 執行測試確認失敗。**
- [ ] **Step 3: 實作 `createPoller`**，再以它實作 `useLiveBoard`：`fetch(`/api/board/${stationId}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) })`；監聽 `visibilitychange`；暫停時停止 poller；每分鐘（即使抓取失敗）用 `minutesSince(payload.date, todayTW(), nowMinTW())` 更新 `nowMin`，結果是 `Infinity` 時立即重抓。卸載時 `stop()` 並中止進行中的請求。
- [ ] **Step 4: 執行測試確認通過。**
- [ ] **Step 5: Commit** — `git commit -m "Add live board polling hook"`

### Task 4: 翻牌看板元件與樣式

**Files:**
- Create: `components/FlapText.tsx`
- Modify: `components/DepartureBoard.tsx`（改寫，檔頭註解改寫成新行為）、`app/globals.css`
- Test: `e2e/board.spec.ts`（新增）、`e2e/site.spec.ts:51-56`（更新）

**Interfaces:**
- Consumes: Task 1 全部、`useLiveBoard`（Task 3）、`directionLabel`（`lib/board.ts`）、`TrainTypeBadge`。
- Produces:
  - `FlapText({ cells, fx, wide, srText, className }: { cells: FlapCell[]; fx: 'fx-a' | 'fx-b'; wide?: boolean; srText: string; className?: string })`
  - `DepartureBoard({ stationId, stationName, initial, rows = 8, fullHref, scheduled })`：`initial: BoardPayload`。移除舊的 `entries`／`updatedAt`／`date` props（呼叫端在 Task 5、6 一起改）。
  - CSS class：`.flap`、`.flap.w`（中文字寬 1.15em）、`.flap.sep`（冒號）、`.fx-a`／`.fx-b`（兩組相同 keyframes，0.46s，`cubic-bezier(.25,.8,.35,1)`）、`.board-split`（≥ 1024px 兩欄、之間 1px 分隔線）。數值照抄設計稿 `project/flip.css`。

- [ ] **Step 1: 寫失敗的 e2e** `e2e/board.spec.ts`（`USE_MOCK=true`；用 `page.clock.install({ time: '2026-12-04T10:00:30+08:00' })` 固定瀏覽器時間，用 `page.route('**/api/board/1000', …)` 依呼叫次數回傳受控的 `BoardPayload`，`date: '2026-12-04'`。伺服器渲染的初始資料不受控，所以比對的是第一次與第二次輪詢之間的差異）：
  - `flips only the changed cells after the next minute`：第一次輪詢回傳第一列 `10:05 / 101`、第二次回傳第一列 `10:12 / 103`；`page.clock.runFor(31_000)`（第一次）再 `runFor(60_000)`（第二次）後，第一列車次格子只有最後一格（`1` → `3`）帶 `fx-a` 或 `fx-b`，前兩格沒有。
  - `reduced motion disables the flip animation`：`page.emulateMedia({ reducedMotion: 'reduce' })`，同上觸發後，帶 `fx-*` 的格子 `getComputedStyle(cell).animationName` 為 `none`。
  - `pause stops polling`：按「暫停更新」後 `runFor(120_000)`，route 被呼叫次數不變；按鈕 `aria-pressed="true"`。
  - `empty direction shows the no-trains row`：route 回傳只有方向 0 的資料 → 方向 1 顯示「今日此方向已無班次」。
  - `screen readers get whole values`：第一列時間儲存格的可讀文字（`innerText` 排除 `aria-hidden`）為 `10:05`。
  - 更新 `site.spec.ts` 的「車站頁顯示兩個方向的發車看板」：桌面版改為斷言兩個 `table`，名稱分別符合 `/^(往|順行|逆行)/`；手機專案（`layout.mobile`）斷言兩個方向分頁按鈕。
- [ ] **Step 2: 執行確認失敗** — `npx playwright test e2e/board.spec.ts`。
- [ ] **Step 3: 實作 `FlapText`、改寫 `DepartureBoard`、加入 CSS**：
  - 標題列：站名＋「即將發車」、說明文字（表定：「表定時刻・臺鐵開放資料・每分鐘自動更新」；TDX：「即時動態・每分鐘自動更新」；`status === 'error'`：「更新失敗，將於下一分鐘重試」）、翻牌時鐘、方向分頁（`lg:hidden`）、暫停鈕、`fullHref` 時的「完整時刻表」連結。
  - 表格欄位與倒數規則見「已定案的決定」；每列 `baseDelayMs = rowIndex * ROW_STAGGER_MS`。
  - 每個方向是一個 `<table aria-label="往…">`；非作用中的方向在 `< 1024px` 時以 `hidden lg:block` 隱藏。
  - `@media (prefers-reduced-motion: reduce) { .fx-a, .fx-b { animation: none } }`。
- [ ] **Step 4: 執行確認通過** — `npx playwright test e2e/board.spec.ts e2e/site.spec.ts`。
- [ ] **Step 5: Commit** — `git commit -m "Split-flap departure board with live updates"`

### Task 5: 緊湊首頁

**Files:**
- Modify: `app/(site)/page.tsx`、`components/SearchForm.tsx`、`components/HomeWidgets.tsx`
- Test: `e2e/search.spec.ts`（選擇器若有變動才改）、`e2e/layout.mobile.spec.ts`（不需改，執行確認）

**Interfaces:**
- Consumes: `DepartureBoard`（Task 4）、`getBoard` 的結果組成 `BoardPayload`。
- Produces:
  - `SearchForm` 新增 `variant?: 'card' | 'bar'`（預設 `'card'`，`/search` 頁沿用）。`bar`：一列 grid `[依起訖站|依車次 分段鈕] [出發站] [⇄] [抵達站] [日期] [出發時間] [查詢班次]`，欄位高度 52px；< 1000px 時日期、時間、按鈕換到第二列。表單的 `aria-label="查詢班次"`、各按鈕名稱維持不變，讓既有 e2e 不必改。
  - `FavoriteChips({ date })`：取代首頁的 `Favorites` 卡片，渲染成 chips（`/search?...` 連結）。`Favorites` 元件若已無人使用就刪除。
  - `NextTrip` 新增 `compact?: boolean`：單列卡片（圖示、標題、一句說明、按鈕）。

- [ ] **Step 1: 改版面**：照設計稿 CompactHome —— 移除 hero 區塊與 `HERO_STOPS`、營運公告區塊；保留 `sr-only` 的 `<h1>今天要搭哪一班？</h1>`；查詢列 → 日期 chips ＋ 常用路線 chips 同一列 → 看板（`rows={8}`、`fullHref`）→ 兩欄小卡（`NextTrip compact`、看板資料說明卡連到 `/help`）。
- [ ] **Step 2: 驗證** — `npm run build`，然後 `npx playwright test e2e/search.spec.ts e2e/layout.mobile.spec.ts e2e/site.spec.ts`，預期全數 PASS；在預覽中以 1440×900 確認看板第一列在首屏內（看板頂端 y < 330px）。
- [ ] **Step 3: Commit** — `git commit -m "Compact home page with one-line search bar"`

### Task 6: 緊湊車站頁

**Files:**
- Create: `components/StationSwitcher.tsx`（`'use client'`，包 `StationPicker`，選擇後 `router.push('/stations/' + id)`）
- Modify: `app/(site)/stations/[id]/page.tsx`；`components/StationList.tsx` 若已無人使用就刪除
- Test: `e2e/site.spec.ts` 新增「切換車站」

**Interfaces:**
- Consumes: `StationPicker({ label, stations, value, onChange, className })`、`DepartureBoard`（Task 4）。
- Produces: `StationSwitcher({ stations, currentId }: { stations: Station[]; currentId: string })`。

- [ ] **Step 1: 寫失敗的 e2e**：`/stations/1000` → 點「切換車站：臺北」→ 對話框搜尋「花蓮」→ 點選 → 網址變成 `/stations/7000`，`<h1>` 為「花蓮」。
- [ ] **Step 2: 執行確認失敗。**
- [ ] **Step 3: 改版面**：照設計稿 CompactStation —— 一張標題卡（`<h1>` 站名、英文名、等級、地址、`StationSwitcher`、從／到此站按鈕）→ 看板（`rows={10}`，不給 `fullHref`）→ 兩欄：轉乘交通（清單兩欄）、站內設施（`<dl>` 三欄）＋ Google 地圖連結。原本的「車站資訊」頁面大標題移除（站名就是 `<h1>`）。
- [ ] **Step 4: 執行確認通過** — `npx playwright test e2e/site.spec.ts e2e/layout.mobile.spec.ts`。
- [ ] **Step 5: Commit** — `git commit -m "Compact station page with station switcher"`

### Task 7: 查詢結果改為一班一列

**Files:**
- Modify: `components/ResultsList.tsx`（改寫；檔頭註解更新）、`app/(site)/search/page.tsx`（只有版面容器需要時才改）
- Test: `e2e/search.spec.ts`

**Interfaces:**
- Consumes: 現有 `Trip`、`TrainNo`、`TrainTypeBadge`、`SeatBadge`、`formatPrice`。
- Produces: 無新介面。篩選與排序邏輯（`useMemo` 那段）保留原樣。

- [ ] **Step 1: 寫失敗的 e2e**（`search.spec.ts` 新增）：
  - `results render one row per train`：`/search?from=1000&to=4400` 的班次列表是 `table`，列數等於標題列的「共 N 班」。
  - `filters sit above the list`：「只看有座位」勾選後列數減少，且不會出現「篩選條件」側欄。
  - 既有的 `getByRole('link', { name: '停靠站與詳情' })` 繼續可用：車次連結的 `aria-label` 為 `${no} 次停靠站與詳情`。
- [ ] **Step 2: 執行確認失敗。**
- [ ] **Step 3: 實作**：照設計稿 CompactResults ——
  - 篩選列（一張卡、可換行）：車種 chips（含班次數）、時段分段鈕（全天＋原本 4 個時段）、只看有座位／無障礙座位／自行車車廂三個 checkbox、靠右的排序分段鈕。
  - 表格欄：車次、車種、出發、抵達、行車時間、停靠、起訖（該車次的起站 → 迄站）、全票（靠右）、座位、訂票。售完的列文字轉灰，按鈕為 disabled「已售完」。
  - < 768px 時每班改成兩行的緊湊列（第一行：車次＋車種＋出發→抵達＋票價；第二行：行車時間、停靠、座位、訂票），不出現水平捲動。
- [ ] **Step 4: 執行確認通過** — `npx playwright test e2e/search.spec.ts e2e/booking.spec.ts e2e/layout.mobile.spec.ts`（訂票流程依賴「訂票」連結，必須仍然通過）。
- [ ] **Step 5: Commit** — `git commit -m "One-row-per-train search results"`

### Task 8: 文件、截圖與收尾

**Files:**
- Modify: `README.md`（功能介紹、常見問題加「看板多久更新一次？為什麼是表定？」、截圖說明）、`CHANGELOG.md`（未發佈段落）、`docs/screenshots/*.png`、`app/opengraph-image.png`（`npm run screenshots` 產生）、`scripts/screenshots.mjs`（若選擇器變動）
- Test: `test/docs-freshness.test.ts`（既有，執行確認）

- [ ] **Step 1: 更新文件**：README 與 CHANGELOG 描述翻牌看板、每分鐘更新、緊湊版面；提到「減少動態」設定會關閉動畫。
- [ ] **Step 2: 重拍截圖** — `npm run screenshots`，預期結尾印出 `screenshots saved to docs/screenshots/`，沒有「fell back to mock data」錯誤；逐張檢查畫面上只有示範帳號。
- [ ] **Step 3: 全套驗證** — `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`，全部通過。
- [ ] **Step 4: Commit** — `git commit -m "Docs and screenshots for flip board and compact layout"`

---

## 不在這次範圍

- 即時誤點與月台：需要 TDX 金鑰；元件已保留 `scheduled === false` 時顯示月台與狀態的欄位。
- 翻牌音效、全螢幕「車站大螢幕模式」。
- 訂票、訂單、登入等其他頁面的緊湊化。
