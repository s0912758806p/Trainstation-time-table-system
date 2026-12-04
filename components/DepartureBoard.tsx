'use client';
/**
 * 車站「即將發車」翻牌看板。
 *
 * - 資料：伺服器渲染時傳入 initial（BoardPayload），之後由 lib/useLiveBoard.ts 每分鐘（對齊整分鐘）
 *   輪詢 GET /api/board/[id]；分頁在背景時不抓，回到前景立刻抓一次；抓取失敗保留上一次的看板，
 *   說明文字改成「更新失敗，將於下一分鐘重試」。標題列有「暫停更新／繼續更新」按鈕（aria-pressed）。
 *   說明文字依目前資料來源（live.source）：臺鐵開放資料「表定時刻」、TDX「即時動態」、模擬資料「示範資料」；
 *   畫面是真實資料時，伺服器改回傳模擬資料會被當成更新失敗（見 lib/useLiveBoard.ts）。
 * - 翻牌：每列和上一次畫面同一位置的列逐字比對（lib/flap.ts 的 flapCells），只有變動的格子翻；
 *   時間、車次、開往逐字翻，車種與倒數整格翻，頂部時鐘逐字翻。第一個畫面（伺服器渲染）不翻。
 *   每列錯開 ROW_STAGGER_MS。減少動態時 app/globals.css 關掉動畫，只換字。
 * - 輪詢開始後 <section> 帶 data-live="on"（暫停時為 "paused"）：e2e 用它確認看板已經接手，
 *   再快轉時鐘；直接寫 DOM 屬性、不觸發重新渲染。
 * - 無障礙：翻牌格子 aria-hidden，每格另有 sr-only 完整文字；不用 aria-live（每分鐘朗讀整張看板太吵）。
 * - 版面：看板本身（container query，不看視窗寬度）寬 ≥ 50rem 時兩個方向並排（各一張 <table aria-label="往…">），
 *   較窄時用方向分頁切換，非作用中的方向以 hidden @min-[50rem]:block 隱藏。同一個元件放在首頁或車站頁、
 *   有沒有側欄都能自己判斷。方向名稱由該方向最常見的終點站產生（lib/board.ts）。
 * - 欄位：時間、車次、車種、開往、倒數（≤ 0「現在」、1–59「N 分」、≥ 60「—」、3 分內綠色），
 *   倒數與「是否已開出」都以預計開車時間（表定 + 誤點）計算。
 *   非臺鐵開放資料（TDX 即時資料、模擬資料）時：誤點列的倒數欄改顯示「晚 N 分」（文字與顏色同時標示），
 *   看板寬 ≥ 72rem 才多一欄月台——兩個方向並排時每欄只有約 450px，放不下第六欄。
 */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { directionLabel } from '@/lib/board';
import { etaLabel, flapCells, isSoon, ROW_STAGGER_MS, visibleRows } from '@/lib/flap';
import { minToTime } from '@/lib/format';
import type { BoardEntry, BoardPayload, DataSource } from '@/lib/types';
import { useLiveBoard } from '@/lib/useLiveBoard';
import { FlapText } from './FlapText';
import { TrainTypeBadge } from './train';

const clockText = (nowMin: number) => (Number.isFinite(nowMin) ? minToTime(((nowMin % 1440) + 1440) % 1440) : '--:--');

const META: Record<DataSource, string> = {
  tra: '表定時刻・臺鐵開放資料・每分鐘自動更新',
  tdx: '即時動態・每分鐘自動更新',
  mock: '示範資料・每分鐘自動更新',
};

export function DepartureBoard({
  stationId, stationName, initial, rows = 8, fullHref,
}: {
  stationId: string;
  stationName: string;
  initial: BoardPayload;
  rows?: number;
  fullHref?: string;
}) {
  const live = useLiveBoard(stationId, initial);
  const sectionRef = useRef<HTMLElement>(null);
  // 排在 useLiveBoard 的 effect 之後執行，所以設定時輪詢已經排好下一次
  useEffect(() => { sectionRef.current?.setAttribute('data-live', live.paused ? 'paused' : 'on'); }, [live.paused]);
  // 臺鐵開放資料只有表定時間：不顯示月台與誤點
  const scheduled = live.source === 'tra';
  const [dir, setDir] = useState<0 | 1>(0);
  const fx = live.tick % 2 === 1 ? 'fx-a' : 'fx-b';
  const labels = [directionLabel(live.entries, 0), directionLabel(live.entries, 1)] as const;
  const clock = clockText(live.nowMin);
  const prevClock = live.prevNowMin === null ? null : clockText(live.prevNowMin);

  const meta = live.status === 'error' ? '更新失敗，將於下一分鐘重試' : META[live.source];

  return (
    <section ref={sectionRef} className="board @container" aria-label={`${stationName}站即將發車`}>
      <div className="board-head">
        <div className="min-w-0 flex-1">
          <h2 className="board-title">{stationName}站・即將發車</h2>
          <p className={`board-meta ${live.status === 'error' ? 'board-meta-err' : ''}`}>{meta}</p>
        </div>
        <span className="board-clock">
          <FlapText cells={flapCells(clock, prevClock, { min: 5 })} fx={fx} srText={`看板時間 ${clock}`} />
        </span>
        <div className="flex w-full flex-wrap items-center gap-2 @min-[50rem]:w-auto">
          <div className="seg w-full *:flex-1 @min-[50rem]:hidden" role="group" aria-label="行駛方向">
            {labels.map((l, i) => (
              <button key={i} type="button" aria-pressed={dir === i} onClick={() => setDir(i as 0 | 1)}>{l}</button>
            ))}
          </div>
          <button type="button" className="board-btn" aria-pressed={live.paused} onClick={live.togglePause}>
            {live.paused ? '繼續更新' : '暫停更新'}
          </button>
          {fullHref && <Link href={fullHref} className="board-btn">完整時刻表</Link>}
        </div>
      </div>
      <div className="board-split">
        {([0, 1] as const).map((d) => (
          <div key={d} className={`board-panel ${dir === d ? '' : 'hidden @min-[50rem]:block'}`}>
            <p className="board-dir hidden @min-[50rem]:flex" aria-hidden="true">{labels[d]}</p>
            <DirectionTable
              label={labels[d]}
              rows={visibleRows(live.entries, d, live.nowMin, rows)}
              prevRows={live.prevEntries === null || live.prevNowMin === null ? null : visibleRows(live.prevEntries, d, live.prevNowMin, rows)}
              nowMin={live.nowMin}
              prevNowMin={live.prevNowMin}
              fx={fx}
              date={live.date}
              scheduled={scheduled}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

function DirectionTable({ label, rows, prevRows, nowMin, prevNowMin, fx, date, scheduled }: {
  label: string;
  rows: BoardEntry[];
  prevRows: BoardEntry[] | null;
  nowMin: number;
  prevNowMin: number | null;
  fx: 'fx-a' | 'fx-b';
  date: string;
  scheduled: boolean;
}) {
  const cols = scheduled ? 5 : 6;
  return (
    <table aria-label={label}>
      <thead>
        <tr>
          <th scope="col" className="c-time">時間</th>
          <th scope="col" className="c-no">車次</th>
          <th scope="col" className="c-type">車種</th>
          <th scope="col">開往</th>
          {!scheduled && <th scope="col" className="c-plat hidden @6xl:table-cell">月台</th>}
          <th scope="col" className="c-eta">倒數</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((e, i) => {
          // 和上一次畫面「同一個位置」的列比較：前面的車開走後，下面的列往上遞補，整列都會翻
          const p = prevRows === null ? null : (prevRows[i] ?? null);
          const base = i * ROW_STAGGER_MS;
          const cell = (cur: string, prev: string | undefined, min: number) =>
            flapCells(cur, prevRows === null ? null : (prev ?? ''), { min, baseDelayMs: base });
          const eta = etaLabel(e.depMin + e.delayMin, nowMin);
          const prevEta = p && prevNowMin !== null ? etaLabel(p.depMin + p.delayMin, prevNowMin) : null;
          const late = !scheduled && e.delayMin > 0;
          const etaChanged = prevRows !== null && (prevEta !== eta || p?.delayMin !== e.delayMin);
          const typeChanged = prevRows !== null && p?.typeName !== e.typeName;
          return (
            <tr key={i}>
              <td className="c-time amber"><FlapText cells={cell(e.time, p?.time, 5)} fx={fx} srText={e.time} /></td>
              <td className="c-no">
                <Link href={`/trains/${e.trainNo}?date=${date}`} className="board-link">
                  <FlapText cells={cell(e.trainNo, p?.trainNo, 4)} fx={fx} srText={`${e.trainNo} 次`} />
                </Link>
              </td>
              <td className="c-type">
                <span className={`inline-block ${typeChanged ? fx : ''}`} style={typeChanged ? { animationDelay: `${base}ms` } : undefined}>
                  <TrainTypeBadge type={e.type} />
                </span>
              </td>
              <td><FlapText cells={cell(e.destName, p?.destName, 4)} fx={fx} wide srText={e.destName} /></td>
              {!scheduled && <td className="c-plat hidden @6xl:table-cell">{e.platform}</td>}
              <td className="c-eta">
                <span className={`inline-block ${etaChanged ? fx : ''}`} style={etaChanged ? { animationDelay: `${base + 180}ms` } : undefined}>
                  {late
                    ? <span className="late">晚 {e.delayMin} 分</span>
                    : <span className={isSoon(e.depMin + e.delayMin, nowMin) ? 'soon' : 'dim'}>{eta}</span>}
                </span>
              </td>
            </tr>
          );
        })}
        {rows.length === 0 && (
          <tr><td colSpan={cols} className="dim">今日此方向已無班次</td></tr>
        )}
      </tbody>
    </table>
  );
}
