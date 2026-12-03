/**
 * 臺鐵開放資料原始格式 → 領域型別。
 * 欄位與代碼依臺鐵《鐵路時刻表資料集開發說明文件》V1.6（113.01.01）與 2026-12-03 實際下載的檔案。
 * 缺必要欄位的車次直接略過；整份檔案沒有可用車次時丟錯，讓上層改用模擬資料。
 */
import { cityFromAddress, norm, regionOfCity } from '../stationMeta';
import { toStopTimes } from '../stops';
import type { BoardEntry, Station, Train, TrainTypeKey } from '../types';

/** 鐵路時刻表 yyyyMMdd.json */
export interface TraScheduleFile {
  TrainInfos?: {
    Train?: string;
    /** 列車種類代碼，見 CAR_CLASS */
    CarClass?: string;
    /** 1 順行、2 逆行 */
    LineDir?: string;
    /** 0 不經山海線、1 山線、2 海線、3 成追、4 山海 */
    Line?: string;
    Cripple?: string;
    Bike?: string;
    BreastFeed?: string;
    TimeInfos?: { Station?: string; Order?: string; ARRTime?: string; DEPTime?: string }[];
  }[];
}

/** 車站基本資料 */
export interface TraStation {
  stationCode?: string;
  stationName?: string;
  stationEName?: string;
  stationAddrTw?: string;
}

/** 鐵路里程：各路線上每個車站的公里數 */
export interface TraMileage {
  lineName?: string;
  fkSta?: string;
  staMil?: string;
}

/**
 * 精簡後的一天時刻表（約為原檔的四分之一），用於伺服器端快取。
 * stops 為 [車站代碼, 到站 HH:MM, 開車 HH:MM]，已依停靠順序排好。
 */
export interface CompactTrain {
  no: string;
  car: string;
  dir: 0 | 1;
  line: string;
  /** w 輪椅座、b 自行車、n 哺乳室 */
  flags: string;
  stops: [string, string, string][];
}

/** CarClass 列車種類代碼 → 車種（開發說明文件「CarClass 列車種類代碼表」） */
export function carClassType(code: string): { type: TrainTypeKey; name: string } {
  if (code === '1101') return { type: 'tlg', name: '太魯閣' };
  if (code === '1107') return { type: 'pym', name: '普悠瑪' };
  if (code === '110G' || code === '110H') return { type: 'zq', name: '自強(3000)' };
  if (/^110/.test(code)) return { type: 'zq', name: '自強' };
  if (/^111/.test(code)) return { type: 'jg', name: '莒光' };
  if (/^112/.test(code)) return { type: 'jg', name: '復興' };
  if (code === '1132') return { type: 'qjk', name: '區間快' };
  if (/^114/.test(code)) return { type: 'qj', name: '普快車' };
  if (/^115/.test(code)) return { type: 'qj', name: '普通車' };
  return { type: 'qj', name: '區間車' };
}

const LINE_NAME: Record<string, string> = { '1': '山線', '2': '海線', '3': '成追線', '4': '山海線' };

const hhmm = (t?: string) => (t && /^\d{1,2}:\d{2}/.test(t) ? t.slice(0, 5).padStart(5, '0') : '');

export function compactSchedule(file: TraScheduleFile): CompactTrain[] {
  const trains: CompactTrain[] = [];
  for (const t of file.TrainInfos ?? []) {
    if (!t.Train || !t.TimeInfos?.length) continue;
    const stops = t.TimeInfos
      .filter((s) => s.Station && (hhmm(s.ARRTime) || hhmm(s.DEPTime)))
      .sort((a, b) => Number(a.Order) - Number(b.Order))
      .map((s): [string, string, string] => [s.Station as string, hhmm(s.ARRTime), hhmm(s.DEPTime)]);
    if (stops.length < 2) continue;
    trains.push({
      no: t.Train,
      car: t.CarClass ?? '',
      dir: t.LineDir === '2' ? 1 : 0,
      line: LINE_NAME[t.Line ?? ''] ?? '',
      flags: (t.Cripple === 'Y' ? 'w' : '') + (t.Bike === 'Y' ? 'b' : '') + (t.BreastFeed === 'Y' ? 'n' : ''),
      stops,
    });
  }
  if (!trains.length) throw new Error('TRA schedule empty');
  return trains;
}

/** names：車站代碼 → 中文站名；查不到時顯示代碼 */
export function toTrain(c: CompactTrain, names: ReadonlyMap<string, string>): Train {
  const { type, name } = carClassType(c.car);
  const stops = toStopTimes(c.stops.map(([id, arr, dep]) => ({ stationId: id, stationName: names.get(id) ?? id, arr, dep })));
  return {
    no: c.no,
    type,
    typeName: name,
    originName: stops[0].stationName,
    destName: stops[stops.length - 1].stationName,
    line: c.line,
    stops,
    services: { wheelchair: c.flags.includes('w'), bike: c.flags.includes('b'), nursing: c.flags.includes('n') },
  };
}

/**
 * 依表定時刻產生車站看板：今天在該站開出、開車時間不早於 nowMin 的班次（終點站不列）。
 * 開放資料沒有即時誤點與月台，所以誤點一律為 0、月台為「—」。
 */
export function boardFromSchedule(
  trains: CompactTrain[], stationId: string, nowMin: number, names: ReadonlyMap<string, string>,
): BoardEntry[] {
  const out: BoardEntry[] = [];
  for (const c of trains) {
    const i = c.stops.findIndex(([id]) => id === stationId);
    if (i < 0 || i === c.stops.length - 1) continue;
    const train = toTrain(c, names);
    const stop = train.stops[i];
    if (stop.depMin >= 1440 || stop.depMin < nowMin) continue;
    out.push({
      time: stop.dep,
      depMin: stop.depMin,
      trainNo: train.no,
      type: train.type,
      typeName: train.typeName,
      destName: train.destName,
      platform: '—',
      delayMin: 0,
      direction: c.dir,
    });
  }
  return out.sort((a, b) => a.depMin - b.depMin);
}

/** gradeOf：已知車站等級（開放資料沒有這個欄位） */
export function mapTraStation(s: TraStation, gradeOf: (id: string) => string | undefined = () => undefined): Station {
  if (!s.stationCode || !s.stationName) throw new Error('TRA station missing fields');
  const city = cityFromAddress(s.stationAddrTw);
  return {
    id: s.stationCode,
    name: norm(s.stationName),
    // 同名的兩站以底線加縣市區分（Zhongli_Taoyuan、Zhongli_Yilan），顯示成「Zhongli (Taoyuan)」
    en: (s.stationEName ?? '').replace(/_([A-Za-z]+)$/, ' ($1)'),
    city,
    address: norm(s.stationAddrTw),
    grade: gradeOf(s.stationCode) ?? '車站',
    region: regionOfCity(city),
  };
}
