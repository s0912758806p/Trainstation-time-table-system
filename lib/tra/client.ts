/**
 * 臺鐵開放資料（國營臺灣鐵路股份有限公司 ODS，https://ods.railway.gov.tw/tra-ods-web/ods）伺服器端用戶端。
 *
 * - 不需要金鑰，依「政府網站資料開放宣告」免費使用，使用時須註明出處（頁尾已標示）。
 * - 用到三個資料集（欄位見 lib/tra/mappers.ts）：
 *   鐵路時刻表（每天一個 yyyyMMdd.json，約 2MB，涵蓋今天起約兩個月）、車站基本資料、鐵路里程。
 * - 時刻表檔案的下載網址是隨機代碼，必須先讀清單頁，用檔名找出網址；
 *   清單頁格式改變或找不到該日期時丟錯，lib/data 會改用模擬資料。
 * - 只會連到 ods.railway.gov.tw：清單頁裡的連結必須是本站的下載路徑才會使用。
 * - 2026-12-03 實際下載確認：車站代碼與 TDX 相同（臺北 1000、高雄 4400）。
 */
import 'server-only';

export const TRA_ORIGIN = 'https://ods.railway.gov.tw';
const DOWNLOAD = '/tra-ods-web/ods/download/dataResource/';

export const TRA_URLS = {
  scheduleList: `${TRA_ORIGIN}${DOWNLOAD}railway_schedule/JSON/list`,
  stations: `${TRA_ORIGIN}${DOWNLOAD}0518b833e8964d53bfea3f7691aea0ee`,
  mileage: `${TRA_ORIGIN}${DOWNLOAD}f0906cb8dcee4dfd9eb5f8a9a2bd0f5a`,
} as const;

/** USE_MOCK=true 時停用（端對端測試與本機開發用） */
export function traEnabled(): boolean {
  return process.env.USE_MOCK !== 'true';
}

/**
 * 下載文字內容。revalidate 為伺服器端快取秒數；省略時不快取（時刻表檔案超過 Next.js 單筆 2MB 的快取上限，
 * 改由 lib/data 快取精簡後的結果）。
 */
export async function traText(url: string, revalidate?: number, timeoutMs = 15000): Promise<string> {
  const res = await fetch(url, {
    ...(revalidate ? { next: { revalidate } } : { cache: 'no-store' as const }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`TRA ${res.status} ${url.slice(TRA_ORIGIN.length)}`);
  return res.text();
}

/** 下載 JSON（臺鐵的檔案開頭可能有 BOM） */
export async function traJson<T>(url: string, revalidate?: number, timeoutMs?: number): Promise<T> {
  return JSON.parse((await traText(url, revalidate, timeoutMs)).replace(/^﻿/, '')) as T;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_HREF = /^\/tra-ods-web\/ods\/download\/dataResource\/[\w/-]+$/;

/**
 * 從時刻表清單頁找出某一天（YYYY-MM-DD）的 JSON 檔下載網址。
 * 清單每列是 `<a href="/tra-ods-web/.../exceptionDataResource/<代碼>">20261204.json</a>`。
 */
export function scheduleFileUrl(listHtml: string, date: string): string {
  if (!DATE.test(date)) throw new Error(`invalid TRA date: ${JSON.stringify(date).slice(0, 40)}`);
  const file = `${date.replace(/-/g, '')}.json`;
  for (const m of listHtml.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>\s*([^<\s]+)\s*<\/a>/g)) {
    if (m[2] !== file) continue;
    if (!SAFE_HREF.test(m[1])) throw new Error(`unexpected TRA link for ${file}`);
    return TRA_ORIGIN + m[1];
  }
  throw new Error(`TRA schedule ${file} not listed`);
}
