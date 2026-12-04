import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DepartureBoard } from '@/components/DepartureBoard';
import { PinIcon } from '@/components/icons';
import { StationSwitcher } from '@/components/StationSwitcher';
import { getBoard, getStation, getStations } from '@/lib/data';
import { addDays, nowMinTW, todayTW } from '@/lib/format';
import { DEFAULT_FACILITIES, DEFAULT_TRANSFERS, FACILITIES_BY_GRADE, TRANSFERS } from '@/lib/stationInfo';

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const { data } = await getStation(id);
  return { title: data ? `${data.name}車站資訊與時刻` : '車站資訊' };
}

/**
 * 車站頁（緊湊版）：標題卡（站名 <h1>、英文名、等級、地址、切換車站、從／到此站查詢）
 * → 翻牌看板（每方向 10 列）→ 轉乘交通與站內設施兩欄。
 */
export default async function StationPage({ params }: { params: Params }) {
  const { id } = await params;
  const [{ data: stations }, { data: station }] = await Promise.all([getStations(), getStation(id)]);
  if (!station) notFound();
  const { data: board, source: boardSource } = await getBoard(station.id);
  const today = todayTW();
  const facilities = FACILITIES_BY_GRADE[station.grade] ?? DEFAULT_FACILITIES;
  const transfers = TRANSFERS[station.id] ?? DEFAULT_TRANSFERS;
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${station.name}車站`)}`;
  const tomorrow = addDays(today, 1);

  return (
    <div className="wrap flex flex-col gap-3 pt-4">
      <section className="card flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3" aria-label="目前車站">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h1 className="text-[26px] font-black">{station.name}</h1>
          <span className="text-[15px] font-semibold text-muted">{station.en}</span>
          <span className="pill pill-info">{station.grade}</span>
        </div>
        {station.address && <p className="flex flex-[1_1_220px] items-center gap-1 text-[13px] text-muted"><PinIcon size={15} />{station.address}</p>}
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="min-w-0 flex-1 sm:flex-none"><StationSwitcher stations={stations} currentId={station.id} /></div>
          <Link className="btn btn-accent btn-sm min-h-[44px]" href={`/search?from=${station.id}&to=${station.id === '1000' ? '4400' : '1000'}&date=${tomorrow}`}>從{station.name}出發</Link>
          <Link className="btn btn-ghost btn-sm min-h-[44px]" href={`/search?from=${station.id === '1000' ? '4400' : '1000'}&to=${station.id}&date=${tomorrow}`}>到{station.name}</Link>
        </div>
      </section>

      <DepartureBoard stationId={station.id} stationName={station.name} initial={{ entries: board, source: boardSource, date: today, nowMin: nowMinTW() }} rows={10} scheduled={boardSource === 'tra'} />

      <div className="grid items-start gap-4 min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className="card px-[18px] py-3.5" aria-labelledby="transfers-h">
          <h2 id="transfers-h" className="h-sec mb-1.5 text-base">轉乘交通</h2>
          <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {transfers.map((t) => (
              <li key={t.name} className="flex min-h-10 items-center gap-2.5 border-t border-line py-1.5">
                <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-[3px]" style={{ background: t.color }} />
                <div><p className="text-sm font-bold">{t.name}</p><p className="text-xs text-muted">{t.note}</p></div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card flex flex-col gap-2 px-[18px] py-3.5" aria-labelledby="facilities-h">
          <div className="sec-head"><h2 id="facilities-h" className="h-sec text-base">站內設施</h2><span className="text-xs text-muted">設施位置以現場公告為準</span></div>
          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
            {facilities.map(([k, v]) => (
              <div key={k} className="flex min-h-10 items-center justify-between gap-2 border-t border-line py-1.5 text-sm">
                <dt className="font-bold">{k}</dt>
                <dd className="text-right text-[13px] text-muted">{v}</dd>
              </div>
            ))}
          </dl>
          <a className="btn btn-ghost btn-sm min-h-[44px] self-start" href={mapUrl} target="_blank" rel="noopener noreferrer">在 Google 地圖開啟</a>
        </section>
      </div>
    </div>
  );
}
