/**
 * 每日檢查：對正式站的主要頁面各發一次請求，把結果寫進 docs/daily-check.md。
 *
 *   npm run daily-check                  # 檢查正式站
 *   npm run daily-check -- <網址>        # 檢查其他站，例如 http://localhost:3000
 *
 * - 每天一列，以臺灣日期為準；同一天重跑會覆蓋當天那一列，只保留最近 KEEP_DAYS 天。
 * - 只送一般的 GET 請求，不登入、不帶任何金鑰或個資。
 * - 任何頁面不是 200 或逾時，仍會寫入紀錄，但結束代碼為 1（workflow 據此標示失敗）。
 * 由 .github/workflows/daily-check.yml 每天執行。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = (process.argv[2] ?? 'https://trainstation-time-table-gr925.vercel.app').replace(/\/$/, '');
const FILE = 'docs/daily-check.md';
const KEEP_DAYS = 90;
const TIMEOUT_MS = 20_000;

const dateTW = (days = 0) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const PAGES = [
  ['首頁', '/'],
  ['查詢', `/search?from=1000&to=4400&date=${dateTW(1)}`],
  ['車站', '/stations/1000'],
  ['幫助', '/help'],
  ['登入', '/login'],
];

async function check(path) {
  const started = performance.now();
  try {
    const res = await fetch(SITE + path, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    await res.arrayBuffer();
    return { ok: res.status === 200, text: `${res.status} · ${Math.round(performance.now() - started)} ms` };
  } catch (err) {
    return { ok: false, text: err instanceof Error && err.name === 'TimeoutError' ? '逾時' : '連線失敗' };
  }
}

const results = [];
for (const [, path] of PAGES) results.push(await check(path));
const allOk = results.every((r) => r.ok);

const HEADER = [
  '# 每日檢查紀錄',
  '',
  `> 由 \`.github/workflows/daily-check.yml\` 每天自動更新：對正式站的主要頁面各送一次請求，記錄狀態碼與回應時間（臺灣日期，保留最近 ${KEEP_DAYS} 天）。`,
  '> 同一次執行也會用當天的日期跑完整的 CI（單元測試與端對端測試），抓只在特定日期才會出現的問題。',
  '',
  `| 日期 | 結果 | ${PAGES.map(([name]) => name).join(' | ')} |`,
  `|---|---|${PAGES.map(() => '---').join('|')}|`,
];

const today = dateTW();
const row = `| ${today} | ${allOk ? '✅' : '❌'} | ${results.map((r) => r.text).join(' | ')} |`;
const previous = existsSync(FILE)
  ? readFileSync(FILE, 'utf8').split('\n').filter((l) => /^\| \d{4}-\d{2}-\d{2} \|/.test(l) && !l.startsWith(`| ${today} |`))
  : [];
const rows = [row, ...previous].sort().reverse().slice(0, KEEP_DAYS);

writeFileSync(FILE, [...HEADER, ...rows, ''].join('\n'));
console.log(row);
process.exit(allOk ? 0 : 1);
