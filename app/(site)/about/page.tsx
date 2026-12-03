/**
 * 關於這個作品：給第一次來的訪客與面試官的導覽頁——怎麼快速體驗、技術亮點、原始碼連結。
 * 內容只描述 repo 中真實存在的功能；改動功能時記得同步這一頁。
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { AUTHOR_URL, REPO_URL } from '@/lib/constants';
import { addDays, todayTW } from '@/lib/format';

export const metadata: Metadata = { title: '關於這個作品' };

const HIGHLIGHTS: { title: string; body: string }[] = [
  { title: '真實時刻、不需金鑰', body: '伺服器端讀取臺鐵開放資料的每日時刻表；票價用官方里程算最短路徑，再套用從官方票價擬合的分段費率，誤差中位數約 0.3%。' },
  { title: '資料拿不到也不會壞', body: '開放資料（或設定金鑰時的交通部 TDX）下載失敗、回傳缺資料或日期未公布時，自動改用模擬資料，頁尾標示目前的資料來源。' },
  { title: '可重現的模擬時刻表', body: '依路網里程與車次產生班次、票價與座位，同一天同一車次的結果固定，方便測試與截圖。' },
  { title: 'Next.js App Router', body: 'Server Components 取資料、Server Actions 處理登入、proxy 保護訂票與訂單頁；瀏覽器端狀態用 useSyncExternalStore 管理。' },
  { title: '測試與文件同步', body: 'Vitest 單元測試、Playwright 端對端測試（桌機與手機）；另有測試檢查 README 寫的指令、環境變數與 workflow 是否和程式一致。' },
  { title: 'CI/CD 與每日檢查', body: '功能分支 → dev → release → main，CI 全部通過才自動合併；每天自動檢查正式站，並用當天日期重跑整套測試。' },
  { title: '資安', body: 'CSP 等安全標頭、防止登入後被導向外站、外部 API 參數格式檢查、GitHub Actions 鎖定版本、Dependabot 與私下回報漏洞。' },
  { title: '體驗細節', body: '桌機與手機版面、深色模式、鍵盤操作與螢幕閱讀器標籤；誤點與座位狀態同時用文字和顏色表示。' },
];

const STACK = ['Next.js 16', 'React 19', 'TypeScript', 'Tailwind CSS 4', 'Radix UI', 'Vitest', 'Playwright', 'GitHub Actions', 'Vercel'];

export default function AboutPage() {
  const trip = `date=${addDays(todayTW(), 1)}&from=1000&to=4400`;
  const steps: { label: string; href: string; note: string }[] = [
    { label: '查詢臺北 → 高雄', href: `/search?${trip}`, note: '篩選車種、比較時間與票價' },
    { label: '打開一班車次', href: `/trains/101?${trip}`, note: '看每一站的停靠時間' },
    { label: '用示範帳號登入', href: '/login', note: '一鍵登入，不用註冊' },
    { label: '訂票並管理訂單', href: '/orders', note: '付款、取消、退票都是模擬流程' },
  ];

  return (
    <div className="wrap flex max-w-[960px] flex-col gap-8 pt-7">
      <header className="flex flex-col gap-2">
        <h1 className="text-[26px] font-black">關於這個作品</h1>
        <p className="text-ink2">
          「台鐵時刻」是一個個人作品集網站：查詢火車時刻、比較車種與票價，並模擬線上訂票。
          這不是官方系統，不會產生車票也不會收費。時刻來自臺鐵開放資料，票價為估算、座位為模擬。
        </p>
        <div className="mt-1 flex flex-wrap gap-2.5">
          <a className="btn btn-primary" href={REPO_URL} target="_blank" rel="noopener noreferrer">在 GitHub 看原始碼</a>
          <a className="btn btn-ghost" href={`${REPO_URL}#readme`} target="_blank" rel="noopener noreferrer">閱讀 README</a>
        </div>
      </header>

      <section className="flex flex-col gap-3" aria-labelledby="try">
        <h2 id="try" className="text-xl font-extrabold">兩分鐘快速體驗</h2>
        <ol className="grid gap-3 sm:grid-cols-2">
          {steps.map((s, i) => (
            <li key={s.label}>
              <Link href={s.href} className="card flex h-full items-start gap-3 p-4 no-underline hover:border-primary">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-mono font-bold text-on-accent">{i + 1}</span>
                <span className="flex flex-col"><b className="text-ink">{s.label}</b><span className="text-sm text-muted">{s.note}</span></span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="hl">
        <h2 id="hl" className="text-xl font-extrabold">技術亮點</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {HIGHLIGHTS.map((h) => (
            <li key={h.title} className="card flex flex-col gap-1 p-4">
              <b>{h.title}</b>
              <span className="text-sm text-ink2">{h.body}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="stack">
        <h2 id="stack" className="text-xl font-extrabold">使用技術</h2>
        <ul className="flex flex-wrap gap-2">
          {STACK.map((t) => <li key={t} className="rounded-full border border-line px-3 py-1 text-sm font-semibold">{t}</li>)}
        </ul>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="more">
        <h2 id="more" className="text-xl font-extrabold">更多資訊</h2>
        <ul className="flex flex-col gap-1.5 text-ink2">
          <li><a className="font-semibold text-link" href={`${REPO_URL}/blob/release/docs/architecture.md`} target="_blank" rel="noopener noreferrer">架構與技術決策</a>：架構圖、資料流程，以及每個決定的取捨</li>
          <li><a className="font-semibold text-link" href={`${REPO_URL}/blob/release/docs/daily-check.md`} target="_blank" rel="noopener noreferrer">每日檢查紀錄</a>：正式站每天的回應狀態與時間</li>
          <li><a className="font-semibold text-link" href={`${REPO_URL}/issues`} target="_blank" rel="noopener noreferrer">回報問題或建議</a></li>
          <li>作者：<a className="font-semibold text-link" href={AUTHOR_URL} target="_blank" rel="noopener noreferrer">Gorman（GitHub）</a></li>
        </ul>
      </section>
    </div>
  );
}
