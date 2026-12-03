/**
 * 資料存取的唯一入口（僅限伺服器端）。
 *
 * 資料來源依序選擇（dataProvider()）：
 * 1. USE_MOCK=true → 只用 lib/mock 的決定性模擬資料（端對端測試、本機開發）。
 * 2. 設定了 TDX_CLIENT_ID / TDX_CLIENT_SECRET → 交通部 TDX（含票價與即時看板）。
 * 3. 其餘（預設，正式站目前用這個）→ 臺鐵開放資料（lib/tra，不需要金鑰）：
 *    時刻表與車站是真實資料；票價依官方里程估算；看板是表定時間（沒有即時誤點與月台）。
 *
 * 原則是「拿不到的資料一律改用模擬資料」，頁面永遠不會因為外部服務而壞掉：
 * - 整筆拿不到（呼叫失敗、回應缺欄位、回傳空清單、查無該車次／車站）→ 整筆改用模擬資料，source = 'mock'。
 * - 單一欄位拿不到 → 只補該欄位，source 不變：
 *   票價查不到時依里程估算；座位餘額一律用模擬值（兩個來源都沒有可用的座位資料）。
 * 每個函式都回傳 { data, source }。
 */
import 'server-only';
import { unstable_cache } from 'next/cache';
import { nowMinTW, todayTW } from '../format';
import { STATIONS } from '../mock/network';
import { estimateFare, mockBoard, mockSearch, mockSeat, mockTrain, mockTrip } from '../mock/timetable';
import { TDX_PATHS, tdxConfigured, tdxGet } from '../tdx/client';
import {
  mapBoard, mapStation, mapTrain, pickFare,
  type TdxFare, type TdxLiveBoard, type TdxStation, type TdxTimetable,
} from '../tdx/mappers';
import { TRA_URLS, scheduleFileUrl, traEnabled, traJson, traText } from '../tra/client';
import { buildMileageGraph, shortestKm, traFareByKm, type MileageGraph } from '../tra/fare';
import {
  boardFromSchedule, compactSchedule, mapTraStation, toTrain,
  type CompactTrain, type TraMileage, type TraScheduleFile, type TraStation,
} from '../tra/mappers';
import type { BoardEntry, DataSource, Sourced, Station, Train, TrainTypeKey, Trip } from '../types';

const MOCK_STATIONS: Station[] = STATIONS.map((s) => ({
  id: s.id, name: s.name, en: s.en, city: s.city, address: s.address, grade: s.grade, region: s.region,
}));

export function dataProvider(): DataSource {
  if (tdxConfigured()) return 'tdx';
  return traEnabled() ? 'tra' : 'mock';
}

type Real<T> = Partial<Record<'tdx' | 'tra', () => Promise<T>>>;

/** 依 dataProvider() 呼叫對應的來源；丟出任何錯誤（包含「查無資料」）都改用 mock() */
async function withFallback<T>(label: string, real: Real<T>, mock: () => T): Promise<Sourced<T>> {
  const provider = dataProvider();
  const fn = provider === 'mock' ? undefined : real[provider];
  if (!fn) return { data: mock(), source: 'mock' };
  try {
    return { data: await fn(), source: provider };
  } catch (err) {
    console.warn(`[data] ${label} 改用模擬資料：`, err instanceof Error ? err.message : err);
    return { data: mock(), source: 'mock' };
  }
}

function nonEmpty<T>(list: T[], what: string): T[] {
  if (!list.length) throw new Error(`${what} empty`);
  return list;
}

// ── 臺鐵開放資料 ─────────────────────────────────────────────

const DAY = 86400;
const MOCK_GRADE = new Map(STATIONS.map((s) => [s.id, s.grade]));

async function traStations(): Promise<Station[]> {
  const rows = await traJson<TraStation[]>(TRA_URLS.stations, DAY);
  const list: Station[] = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    try { list.push(mapTraStation(r, (id) => MOCK_GRADE.get(id))); } catch { /* 略過缺欄位的車站 */ }
  }
  return nonEmpty(list, 'stations');
}

async function traNames(): Promise<Map<string, string>> {
  return new Map((await traStations()).map((s) => [s.id, s.name]));
}

/**
 * 一天的時刻表：原檔約 2MB，超過 Next.js 單筆快取上限，所以快取精簡後的結果（1 小時）。
 * 清單頁很小，直接用 fetch 快取。
 */
const traSchedule = unstable_cache(
  async (date: string): Promise<CompactTrain[]> => {
    const list = await traText(TRA_URLS.scheduleList, 3600);
    const file = await traJson<TraScheduleFile>(scheduleFileUrl(list, date), undefined, 30000);
    return compactSchedule(file);
  },
  ['tra-schedule-v1'],
  { revalidate: 3600 },
);

/** 里程資料只有約 300 筆（19KB），原始回應由 fetch 快取 7 天，每次重建圖的成本可以忽略 */
async function traMileage(): Promise<MileageGraph> {
  return buildMileageGraph(await traJson<TraMileage[]>(TRA_URLS.mileage, 7 * DAY));
}

/** 依臺鐵營業里程與分段費率估算票價（見 lib/tra/fare.ts）；里程拿不到時改用模擬路網估算 */
async function traFare(type: TrainTypeKey, fromId: string, toId: string): Promise<number | null> {
  try {
    const km = shortestKm(await traMileage(), fromId, toId);
    if (km) return traFareByKm(type, km);
  } catch (err) {
    console.warn('[data] 里程資料拿不到，票價改用模擬路網估算：', err instanceof Error ? err.message : err);
  }
  return estimateFare(type, fromId, toId);
}

// ── 對外函式 ─────────────────────────────────────────────

export function getStations(): Promise<Sourced<Station[]>> {
  return withFallback(
    'stations',
    {
      tdx: async () => {
        const res = await tdxGet<{ Stations?: TdxStation[] }>(TDX_PATHS.stations(), DAY);
        return nonEmpty((res.Stations ?? []).map(mapStation), 'stations');
      },
      tra: async () => {
        const all = await traStations();
        // 車站資料集也包含調車場、基地與「臺北-環島」這類沒有一般列車停靠的站；
        // 只列出今天時刻表裡有停靠的車站，時刻表拿不到時才列出全部
        const served = await traSchedule(todayTW())
          .then((trains) => new Set(trains.flatMap((c) => c.stops.map(([id]) => id))))
          .catch(() => null);
        return nonEmpty(served ? all.filter((s) => served.has(s.id)) : all, 'stations');
      },
    },
    () => MOCK_STATIONS,
  );
}

export async function getStation(id: string): Promise<Sourced<Station | null>> {
  const { data, source } = await getStations();
  const found = data.find((s) => s.id === id);
  if (found) return { data: found, source };
  return { data: MOCK_STATIONS.find((s) => s.id === id) ?? null, source: 'mock' };
}

function tripFrom(train: Train, date: string, fromId: string, toId: string, fare: number | null): Trip | null {
  const a = train.stops.findIndex((s) => s.stationId === fromId);
  const b = train.stops.findIndex((s) => s.stationId === toId);
  if (a < 0 || b < 0 || a >= b) return null;
  return {
    train, date, from: train.stops[a], to: train.stops[b],
    durationMin: train.stops[b].arrMin - train.stops[a].depMin,
    stopsBetween: b - a - 1,
    fare: fare ?? estimateFare(train.type, fromId, toId),
    seat: mockSeat(train, date, fromId),
  };
}

/** 停靠 fromId 之後還會停靠 toId 的車次 */
const servesOd = (c: CompactTrain, fromId: string, toId: string) => {
  const a = c.stops.findIndex(([id]) => id === fromId);
  return a >= 0 && c.stops.findIndex(([id], i) => i > a && id === toId) > a;
};

export function searchTrips(fromId: string, toId: string, date: string): Promise<Sourced<Trip[]>> {
  return withFallback(
    'search',
    {
      tdx: async () => {
        const [tt, fares] = await Promise.all([
          tdxGet<{ TrainTimetables?: TdxTimetable[] }>(TDX_PATHS.odTimetable(fromId, toId, date), 3600),
          tdxGet<{ ODFares?: TdxFare[] }>(TDX_PATHS.odFare(fromId, toId), DAY).catch(() => ({ ODFares: [] })),
        ]);
        const trips = (tt.TrainTimetables ?? [])
          .map(mapTrain)
          .map((train) => tripFrom(train, date, fromId, toId, pickFare(fares.ODFares ?? [], train.type)))
          .filter((t): t is Trip => t !== null)
          .sort((x, y) => x.from.depMin - y.from.depMin);
        return nonEmpty(trips, 'search');
      },
      tra: async () => {
        const [schedule, names] = await Promise.all([traSchedule(date), traNames()]);
        const trains = schedule.filter((c) => servesOd(c, fromId, toId)).map((c) => toTrain(c, names));
        // 同一對起訖站，各車種的票價只算一次
        const fares = new Map<TrainTypeKey, number | null>();
        for (const t of trains) if (!fares.has(t.type)) fares.set(t.type, await traFare(t.type, fromId, toId));
        const trips = trains
          .map((train) => tripFrom(train, date, fromId, toId, fares.get(train.type) ?? null))
          .filter((t): t is Trip => t !== null)
          .sort((x, y) => x.from.depMin - y.from.depMin);
        return nonEmpty(trips, 'search');
      },
    },
    () => mockSearch(fromId, toId, date),
  );
}

export function getTrain(no: string, date: string): Promise<Sourced<Train | null>> {
  return withFallback(
    'train',
    {
      tdx: async () => {
        const res = await tdxGet<{ TrainTimetables?: TdxTimetable[] }>(TDX_PATHS.trainTimetable(no, date), 3600);
        const first = res.TrainTimetables?.[0];
        if (!first) throw new Error(`train ${no} not found`);
        return mapTrain(first);
      },
      tra: async () => {
        const [schedule, names] = await Promise.all([traSchedule(date), traNames()]);
        const found = schedule.find((c) => c.no === no);
        if (!found) throw new Error(`train ${no} not found`);
        return toTrain(found, names);
      },
    },
    () => mockTrain(no),
  );
}

export async function getTrip(no: string, date: string, fromId: string, toId: string): Promise<Sourced<Trip | null>> {
  if (dataProvider() !== 'mock') {
    const { data, source } = await searchTrips(fromId, toId, date);
    const found = data.find((t) => t.train.no === no);
    if (found) return { data: found, source };
  }
  return { data: mockTrip(no, date, fromId, toId), source: 'mock' };
}

export function getBoard(stationId: string): Promise<Sourced<BoardEntry[]>> {
  return withFallback(
    'board',
    {
      tdx: async () => {
        const res = await tdxGet<{ StationLiveBoards?: TdxLiveBoard[] }>(TDX_PATHS.liveBoard(stationId), 30);
        return nonEmpty((res.StationLiveBoards ?? []).map(mapBoard), 'board').sort((a, b) => a.depMin - b.depMin);
      },
      tra: async () => {
        const [schedule, names] = await Promise.all([traSchedule(todayTW()), traNames()]);
        // 深夜沒有後續班次時看板本來就是空的；只有這個車站完全沒有列車停靠才算查無資料
        if (!schedule.some((c) => c.stops.some(([id]) => id === stationId))) throw new Error(`station ${stationId} not served`);
        return boardFromSchedule(schedule, stationId, nowMinTW(), names);
      },
    },
    () => mockBoard(stationId, todayTW(), nowMinTW()),
  );
}
