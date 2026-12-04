/**
 * 首頁（緊湊版）：查詢列 → 日期與常用路線 chips → 臺北站翻牌看板（每方向 8 列）→ 下一趟行程與資料說明小卡。
 * 沒有大型 hero，讓 1440×900 的首屏就看得到看板第一列；營運公告在右上角通知鈴，會員統計在會員中心。
 */
import Link from 'next/link';
import { DepartureBoard } from '@/components/DepartureBoard';
import { FavoriteChips, NextTrip } from '@/components/HomeWidgets';
import { SearchForm } from '@/components/SearchForm';
import { DEFAULT_FROM, DEFAULT_TO } from '@/lib/constants';
import { getBoard, getStations } from '@/lib/data';
import { addDays, nowMinTW, todayTW } from '@/lib/format';
import { getSession } from '@/lib/session';
import type { DataSource } from '@/lib/types';

const DATA_NOTE: Record<DataSource, [string, string]> = {
  tra: ['看板是表定時刻', '沒有即時誤點與月台；實際以車站公告為準。'],
  tdx: ['看板是即時動態', '誤點與月台來自 TDX 運輸資料；實際以車站公告為準。'],
  mock: ['看板是示範資料', '目前使用內建的模擬時刻，僅供展示。'],
};

export default async function HomePage() {
  const today = todayTW();
  const now = nowMinTW();
  const tomorrow = addDays(today, 1);
  const [{ data: stations }, { data: board, source: boardSource }, session] = await Promise.all([getStations(), getBoard(DEFAULT_FROM), getSession()]);
  const member = !!session && !session.guest;
  const [noteTitle, noteBody] = DATA_NOTE[boardSource];

  return (
    <div className="wrap flex flex-col gap-3 pt-4">
      <h1 className="sr-only">今天要搭哪一班？</h1>
      <SearchForm
        variant="bar"
        stations={stations}
        initial={{ from: DEFAULT_FROM, to: DEFAULT_TO, date: tomorrow }}
        extra={<FavoriteChips date={tomorrow} />}
      />
      <DepartureBoard
        stationId={DEFAULT_FROM}
        stationName="臺北"
        initial={{ entries: board, source: boardSource, date: today, nowMin: now }}
        rows={8}
        fullHref={`/stations/${DEFAULT_FROM}`}
        scheduled={boardSource === 'tra'}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <NextTrip member={member} compact />
        <section className="card mini-card" aria-label="資料說明">
          <div className="min-w-[200px] flex-1">
            <h2 className="text-[15px] font-extrabold">{noteTitle}</h2>
            <p className="text-[13px] text-muted">{noteBody}</p>
          </div>
          <Link className="btn btn-text btn-sm" href="/help">了解更多</Link>
        </section>
      </div>
    </div>
  );
}
