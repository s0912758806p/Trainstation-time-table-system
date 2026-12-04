import { expect, test, type Page } from '@playwright/test';

/**
 * 翻牌看板：每分鐘輪詢 /api/board/[id]，只翻變動的格子；減少動態時不播放動畫；可暫停；空方向顯示提示。
 * 瀏覽器時間用 page.clock 固定，API 用 page.route 依呼叫次數回傳受控資料
 * （伺服器渲染的初始資料不受控，所以比對的是第一次與第二次輪詢之間的差異）。
 * 快轉時鐘前一定先等看板的 data-live="on"：CI 機器較慢時，水合完成前就快轉，輪詢的計時器會排在快轉之後而永遠不觸發。
 * SLOW_CPU=6 npx playwright test e2e/board.spec.ts 可在本機以 CDP 降速重現這種情況。
 */

const DATE = '2026-12-04';
const entry = (time: string, trainNo: string, destName: string, direction: 0 | 1) => {
  const [h, m] = time.split(':').map(Number);
  return { time, depMin: h * 60 + m, trainNo, type: 'zq', typeName: '自強', destName, platform: '—', delayMin: 0, direction };
};
const payload = (entries: ReturnType<typeof entry>[]) => ({ entries, source: 'tra', date: DATE, nowMin: 600 });

const A = payload([entry('10:05', '101', '基隆', 0), entry('10:20', '105', '花蓮', 0), entry('10:08', '102', '潮州', 1)]);
const B = payload([entry('10:12', '103', '基隆', 0), entry('10:20', '105', '花蓮', 0), entry('10:08', '102', '潮州', 1)]);

async function setup(page: Page, responses: object[]) {
  let calls = 0;
  if (process.env.SLOW_CPU) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW_CPU) });
  }
  await page.clock.install({ time: new Date(`${DATE}T10:00:30+08:00`) });
  await page.route('**/api/board/1000', (route) => {
    const body = responses[Math.min(calls, responses.length - 1)];
    calls += 1;
    return route.fulfill({ json: body });
  });
  await page.goto('/stations/1000');
  await boardReady(page);
  return { calls: () => calls };
}

const board = (page: Page) => page.getByRole('region', { name: /即將發車/ });
/** 第一次輪詢（A）已經畫上去：101 次只出現在受控資料裡，伺服器渲染的模擬資料沒有 */
const boardReady = (page: Page) => expect(board(page)).toHaveAttribute('data-live', 'on');
const firstPoll = async (page: Page) => {
  await boardReady(page);
  await page.clock.runFor(31_000);
  await expect(board(page).getByRole('cell', { name: '101 次', exact: true })).toBeVisible();
};
const firstNoCells = (page: Page) => board(page).getByRole('table').first().locator('tbody tr').first().locator('td.c-no .flap');

test.describe('翻牌看板', () => {
  test('flips only the changed cells after the next minute', async ({ page }) => {
    await setup(page, [A, B]);
    await firstPoll(page);
    await page.clock.runFor(60_000);
    await expect(board(page).getByRole('cell', { name: '103 次', exact: true })).toBeVisible();
    const classes = await firstNoCells(page).evaluateAll((els) => els.map((e) => /\bfx-[ab]\b/.test(e.className)));
    expect(classes).toEqual([false, false, true, false]);
  });

  test('reduced motion disables the flip animation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setup(page, [A, B]);
    await firstPoll(page);
    await page.clock.runFor(60_000);
    await expect(board(page).getByRole('cell', { name: '103 次', exact: true })).toBeVisible();
    const names = await firstNoCells(page).evaluateAll((els) => els.filter((e) => /\bfx-[ab]\b/.test(e.className)).map((e) => getComputedStyle(e).animationName));
    expect(names).toEqual(['none']);
  });

  test('animates changed cells when motion is allowed', async ({ page }) => {
    await setup(page, [A, B]);
    await firstPoll(page);
    await page.clock.runFor(60_000);
    await expect(board(page).getByRole('cell', { name: '103 次', exact: true })).toBeVisible();
    const names = await firstNoCells(page).evaluateAll((els) => els.filter((e) => /\bfx-[ab]\b/.test(e.className)).map((e) => getComputedStyle(e).animationName));
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^flap[AB]$/);
  });

  test('pause stops polling', async ({ page }) => {
    const api = await setup(page, [A, B]);
    const pause = board(page).getByRole('button', { name: '暫停更新' });
    await pause.click();
    await expect(board(page).getByRole('button', { name: '繼續更新' })).toHaveAttribute('aria-pressed', 'true');
    await page.clock.runFor(120_000);
    expect(api.calls()).toBe(0);
  });

  test('empty direction shows the no-trains row', async ({ page }) => {
    await setup(page, [payload([entry('10:05', '101', '基隆', 0)])]);
    await firstPoll(page);
    await expect(board(page).getByText('今日此方向已無班次')).toBeVisible();
  });

  test('screen readers get whole values', async ({ page }) => {
    await setup(page, [A]);
    await firstPoll(page);
    await expect(board(page).getByRole('cell', { name: '10:05', exact: true })).toBeVisible();
    await expect(board(page).getByRole('cell', { name: '基隆', exact: true })).toBeVisible();
  });

  test('shows an error note and keeps the board when a poll fails', async ({ page }) => {
    let calls = 0;
    await page.clock.install({ time: new Date(`${DATE}T10:00:30+08:00`) });
    await page.route('**/api/board/1000', (route) => (calls++ === 0 ? route.fulfill({ json: A }) : route.fulfill({ status: 500, json: {} })));
    await page.goto('/stations/1000');
    await firstPoll(page);
    await page.clock.runFor(60_000);
    await expect(board(page).getByText('更新失敗，將於下一分鐘重試')).toBeVisible();
    await expect(board(page).getByRole('cell', { name: '101 次', exact: true })).toBeVisible();
  });

  test('a mock fallback mid-session keeps the real board and reports an error', async ({ page }) => {
    await setup(page, [A, { ...B, source: 'mock' }]);
    await firstPoll(page);
    await expect(board(page).getByText('表定時刻・臺鐵開放資料・每分鐘自動更新')).toBeVisible();
    await page.clock.runFor(60_000);
    await expect(board(page).getByText('更新失敗，將於下一分鐘重試')).toBeVisible();
    await expect(board(page).getByRole('cell', { name: '101 次', exact: true })).toBeVisible();
  });

  test('the header says demo data when the server rendered mock data', async ({ page }) => {
    await page.goto('/stations/1000');
    await expect(board(page).getByText('示範資料・每分鐘自動更新')).toBeVisible();
  });

  test('train links use the date of the polled board', async ({ page }) => {
    let calls = 0;
    await page.clock.install({ time: new Date('2026-12-05T10:00:30+08:00') });
    await page.route('**/api/board/1000', (route) => { calls += 1; return route.fulfill({ json: { ...A, date: '2026-12-05' } }); });
    await page.goto('/stations/1000');
    await firstPoll(page);
    expect(calls).toBeGreaterThan(0);
    await expect(board(page).getByRole('link', { name: '101 次' })).toHaveAttribute('href', '/trains/101?date=2026-12-05');
  });

  test('a five-character destination is not clipped on a 360px phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await setup(page, [payload([entry('10:05', '101', '臺北-環島', 0), entry('10:08', '102', '潮州', 1)])]);
    await firstPoll(page);
    const overflow = await board(page).getByRole('cell', { name: '臺北-環島', exact: true }).evaluate((td) => {
      const flaps = td.querySelector('.flaps')!.getBoundingClientRect();
      const box = td.getBoundingClientRect();
      return flaps.right - (box.right - parseFloat(getComputedStyle(td).paddingRight));
    });
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
