/**
 * 重新產生 README 的截圖（docs/screenshots/*.png）。
 *
 *   npm run screenshots                  # 臺鐵開放資料的真實時刻（需要網路）
 *   npm run screenshots -- --mock        # 只用模擬資料（離線、結果每次相同）
 *   npm run screenshots -- --no-build    # 已經建置過時跳過 build
 *
 * 會先 build，再在 :3100 啟動正式建置，並把伺服器與瀏覽器的時間固定在「明天 08:30（臺灣時間）」，
 * 讓看板排滿當天的班次。預設讀取臺鐵開放資料（明天在開放資料的公布範圍內），所以車次與時刻是真實的；
 * 車次頁與訂票用的車次，從三天後臺北→高雄的查詢結果中挑第一班還有座位的列車（座位為模擬值）。
 * 登入使用「用示範帳號登入」（demo@example.com／示範旅客），畫面上不會出現真實個資。
 *
 * 最後用剛拍好的首頁截圖產生網站的分享預覽圖與 iOS 主畫面圖示：
 *   app/opengraph-image.png（1200×630，貼連結到 LINE、LinkedIn、Slack 時顯示）
 *   app/apple-icon.png（180×180，由 app/icon.svg 轉成）
 */
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

const PORT = 3100;
const BASE = `http://localhost:${PORT}`;
const OUT = 'docs/screenshots';

const tw = (days) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const DAY = tw(1);
const NOW = `${DAY}T08:30:00+08:00`;
const TRIP = `date=${tw(3)}&from=1000&to=4400`;
const MOCK = process.argv.includes('--mock');

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch { /* 還沒起來 */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('server did not start');
}

async function main() {
  if (!process.argv.includes('--no-build')) execSync('npm run build', { stdio: 'inherit' });
  mkdirSync(OUT, { recursive: true });

  const server = spawn('npx', ['next', 'start', '-p', String(PORT)], {
    env: {
      ...process.env,
      USE_MOCK: MOCK ? 'true' : 'false',
      // 截圖要呈現臺鐵開放資料，即使本機設了 TDX 金鑰也不使用
      TDX_CLIENT_ID: '',
      TDX_CLIENT_SECRET: '',
      FAKE_NOW: NOW,
      NODE_OPTIONS: '--import ./scripts/fake-clock.mjs',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  // lib/data 拿不到臺鐵資料時會記一行「改用模擬資料」；有的話截圖就不是真實資料，最後讓腳本失敗
  const fallbacks = [];
  const watch = (chunk) => {
    for (const line of String(chunk).split('\n')) if (line.includes('改用模擬資料')) fallbacks.push(line.trim());
  };
  server.stdout.on('data', watch);
  server.stderr.on('data', watch);
  try {
    await waitForServer();
    const train = await pickTrain();
    console.log(`using ${MOCK ? 'mock data' : 'TRA open data'}, train ${train}`);
    const browser = await chromium.launch();
    const context = async (opts, theme = 'light') => {
      const ctx = await browser.newContext({ locale: 'zh-TW', timezoneId: 'Asia/Taipei', ...opts });
      await ctx.addInitScript((t) => localStorage.setItem('ts.theme', t), theme);
      return ctx;
    };
    const open = async (ctx, path) => {
      const page = await ctx.newPage();
      await page.clock.setFixedTime(new Date(NOW));
      await page.goto(BASE + path);
      await page.waitForLoadState('networkidle');
      return page;
    };
    const shot = (page, name, fullPage = false) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage });

    // 桌面版（未登入）
    const desktop = await context({ viewport: { width: 1440, height: 900 } });
    await shot(await open(desktop, '/'), 'home');
    await shot(await open(desktop, `/search?from=1000&to=4400&date=${DAY}`), 'search');
    await shot(await open(desktop, `/trains/${train}?${TRIP}`), 'train');
    await shot(await open(desktop, '/stations/1000'), 'station');
    await shot(await open(desktop, '/help'), 'help');
    await shot(await open(desktop, '/about'), 'about');

    // 登入（模擬帳號）→ 訂票 → 完成 → 我的訂單
    const login = await open(desktop, `/login?next=${encodeURIComponent(`/booking?train=${train}&${TRIP}`)}`);
    await shot(login, 'login');
    await login.getByRole('button', { name: '用示範帳號登入' }).click();
    await login.getByRole('heading', { name: '填寫訂票資料' }).waitFor();
    await login.getByLabel('姓名').fill('示範旅客');
    await login.getByRole('button', { name: '增加全票' }).click();
    await login.getByRole('button', { name: '靠窗' }).click();
    await shot(login, 'booking');
    await login.getByRole('button', { name: '確認訂票' }).click();
    await login.getByRole('heading', { name: '訂位成功！' }).waitFor();
    await shot(login, 'booking-done');
    await login.getByRole('link', { name: '查看我的訂單' }).click();
    await login.getByRole('heading', { name: '我的訂單' }).waitFor();
    await shot(login, 'orders');

    // 深色模式
    const dark = await context({ viewport: { width: 1440, height: 900 } }, 'dark');
    await shot(await open(dark, `/search?from=1000&to=4400&date=${DAY}`), 'search-dark');

    // 手機版
    const mobile = await context({ ...devices['iPhone 13'] });
    await shot(await open(mobile, '/'), 'mobile-home');
    await shot(await open(mobile, `/search?from=1000&to=4400&date=${DAY}`), 'mobile-search');
    await shot(await open(mobile, `/trains/${train}?${TRIP}`), 'mobile-train');

    await brandAssets(browser);
    await browser.close();
    if (!MOCK && fallbacks.length) {
      throw new Error(`some pages fell back to mock data:\n${[...new Set(fallbacks)].join('\n')}`);
    }
    console.log(`screenshots saved to ${OUT}/; app/opengraph-image.png and app/apple-icon.png updated`);
  } finally {
    server.kill();
  }
}

/** 查詢結果裡第一班可以訂票（對號車、還有座位）的車次 */
async function pickTrain() {
  const html = await (await fetch(`${BASE}/search?${TRIP}`)).text();
  const no = html.match(/\/booking\?train=(\d+)/)?.[1];
  if (!no) throw new Error('no bookable train found in search results');
  return no;
}

/** 分享預覽圖與 iOS 主畫面圖示（只用本機檔案，不連外） */
async function brandAssets(browser) {
  const icon = readFileSync('app/icon.svg', 'utf8');
  const home = readFileSync(`${OUT}/home.png`).toString('base64');
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });

  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    * { margin: 0; box-sizing: border-box; }
    body { width: 1200px; height: 630px; overflow: hidden; background: #0b2545; color: #fff;
      font-family: 'PingFang TC', 'Noto Sans TC', 'Microsoft JhengHei', sans-serif; position: relative; }
    .stripe { position: absolute; left: 0; right: 0; bottom: 0; height: 10px; background: #c2410c; }
    .text { position: absolute; left: 72px; top: 76px; width: 520px; display: flex; flex-direction: column; gap: 22px; }
    .brand { display: flex; align-items: center; gap: 18px; }
    .brand svg { width: 72px; height: 72px; }
    .brand b { font-size: 60px; font-weight: 900; letter-spacing: .04em; }
    .brand small { display: block; font-size: 18px; color: #b9c8dc; letter-spacing: .2em; font-weight: 600; }
    h1 { font-size: 40px; font-weight: 800; line-height: 1.35; }
    .chips { display: flex; flex-wrap: wrap; gap: 10px; }
    .chips span { font-size: 20px; font-weight: 600; padding: 8px 16px; border-radius: 999px; background: rgb(255 255 255 / .1); color: #dbe6f3; }
    .foot { position: absolute; left: 72px; bottom: 44px; font-size: 20px; color: #b9c8dc; }
    .shot { position: absolute; left: 640px; top: 70px; width: 720px; border-radius: 16px; box-shadow: 0 30px 60px rgb(0 0 0 / .45);
      border: 1px solid rgb(255 255 255 / .15); }
  </style>
  <div class="text">
    <div class="brand">${icon}<div><b>台鐵時刻</b><small>TRAIN TIMETABLE</small></div></div>
    <h1>查時刻、比票價、<br>模擬線上訂票</h1>
    <div class="chips"><span>Next.js 16</span><span>React 19</span><span>TypeScript</span><span>Playwright E2E</span><span>CI/CD</span></div>
  </div>
  <div class="foot">個人作品集・非官方系統・${MOCK ? '使用模擬資料' : '時刻來自臺鐵開放資料'}</div>
  <img class="shot" src="data:image/png;base64,${home}">
  <div class="stripe"></div>`);
  await page.screenshot({ path: 'app/opengraph-image.png' });

  await page.setViewportSize({ width: 180, height: 180 });
  await page.setContent(`<!doctype html><style>*{margin:0}body{width:180px;height:180px;background:#c2410c}svg{width:180px;height:180px}</style>${icon.replace('rx="14"', 'rx="0"')}`);
  await page.screenshot({ path: 'app/apple-icon.png' });
  await page.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
