/**
 * lib/data 的來源選擇（TDX → 臺鐵開放資料 → 模擬）與「拿不到就用模擬資料」行為：
 * 整筆失敗→整筆 mock；單一欄位缺→只補該欄位。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { estimateFare, mockSearch, mockTrain } from '@/lib/mock/timetable';
import { tdxConfigured, tdxGet } from '@/lib/tdx/client';
import type { TdxTimetable } from '@/lib/tdx/mappers';
import { traEnabled, traJson, traText } from '@/lib/tra/client';
import type { TraScheduleFile } from '@/lib/tra/mappers';

vi.mock('@/lib/tdx/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/tdx/client')>()),
  tdxConfigured: vi.fn(),
  tdxGet: vi.fn(),
}));

vi.mock('@/lib/tra/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/tra/client')>()),
  traEnabled: vi.fn(),
  traJson: vi.fn(),
  traText: vi.fn(),
}));

// unstable_cache 需要 Next.js 執行環境；測試裡直接呼叫原函式
vi.mock('next/cache', () => ({ unstable_cache: <F>(fn: F) => fn }));

const { dataProvider, getBoard, getStation, getStations, getTrain, getTrip, searchTrips } = await import('@/lib/data');

const DATE = '2026-11-24';
const configured = vi.mocked(tdxConfigured);
const get = vi.mocked(tdxGet);
const traOn = vi.mocked(traEnabled);
const traGet = vi.mocked(traJson);
const traPage = vi.mocked(traText);

const timetable = (no: string, typeName = '自強(3000)'): TdxTimetable => ({
  TrainInfo: { TrainNo: no, TrainTypeName: { Zh_tw: typeName }, StartingStationName: { Zh_tw: '臺北' }, EndingStationName: { Zh_tw: '高雄' } },
  StopTimes: [
    { StopSequence: 1, StationID: '1000', StationName: { Zh_tw: '臺北' }, DepartureTime: '08:00' },
    { StopSequence: 2, StationID: '4400', StationName: { Zh_tw: '高雄' }, ArrivalTime: '11:30' },
  ],
});

/** 依路徑回傳假資料；未列出的路徑視為呼叫失敗 */
function respond(routes: Record<string, unknown>) {
  get.mockImplementation(async (path: string) => {
    const key = Object.keys(routes).find((k) => path.includes(k));
    if (!key) throw new Error(`TDX 500 ${path}`);
    return routes[key] as never;
  });
}

describe('data facade', () => {
  beforeEach(() => {
    get.mockReset();
    configured.mockReturnValue(true);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('uses only mock data when USE_MOCK=true (neither TDX nor TRA configured)', async () => {
    configured.mockReturnValue(false);
    traOn.mockReturnValue(false);
    expect(dataProvider()).toBe('mock');
    const res = await searchTrips('1000', '4400', DATE);
    expect(res.source).toBe('mock');
    expect(res.data).toEqual(mockSearch('1000', '4400', DATE));
    expect(get).not.toHaveBeenCalled();
    expect(traGet).not.toHaveBeenCalled();
  });

  it('prefers TDX over TRA open data when TDX keys are configured', () => {
    traOn.mockReturnValue(true);
    expect(dataProvider()).toBe('tdx');
    configured.mockReturnValue(false);
    expect(dataProvider()).toBe('tra');
  });

  it('falls back to mock data and logs when TDX fails', async () => {
    respond({});
    const res = await searchTrips('1000', '4400', DATE);
    expect(res.source).toBe('mock');
    expect(res.data.length).toBeGreaterThan(0);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('search 改用模擬資料'), expect.anything());
  });

  it('falls back when TDX returns an empty list', async () => {
    respond({ '/OD/': { TrainTimetables: [] }, ODFare: { ODFares: [] } });
    expect((await searchTrips('1000', '4400', DATE)).source).toBe('mock');
  });

  it('falls back when TDX returns malformed records', async () => {
    respond({ '/OD/': { TrainTimetables: [{ TrainInfo: {} }] }, ODFare: { ODFares: [] } });
    expect((await searchTrips('1000', '4400', DATE)).source).toBe('mock');
  });

  it('keeps TDX trips and uses the TDX fare when available', async () => {
    respond({
      '/OD/': { TrainTimetables: [timetable('123')] },
      ODFare: { ODFares: [{ Fares: [{ TicketType: 1, FareClass: 1, Price: 843 }] }] },
    });
    const res = await searchTrips('1000', '4400', DATE);
    expect(res.source).toBe('tdx');
    expect(res.data).toHaveLength(1);
    expect(res.data[0]).toMatchObject({ fare: 843, durationMin: 210 });
    expect(['ok', 'few', 'none']).toContain(res.data[0].seat);
  });

  it('fills only the missing fare with an estimate when the fare call fails', async () => {
    respond({ '/OD/': { TrainTimetables: [timetable('123')] } });
    const res = await searchTrips('1000', '4400', DATE);
    expect(res.source).toBe('tdx');
    expect(res.data[0].fare).toBe(estimateFare('zq', '1000', '4400'));
  });

  it('getTrain falls back to the mock train when TDX has no such train', async () => {
    respond({ TrainNo: { TrainTimetables: [] } });
    const res = await getTrain('101', DATE);
    expect(res).toEqual({ data: mockTrain('101'), source: 'mock' });
  });

  it('getTrip falls back to the mock trip when the TDX search lacks the train', async () => {
    respond({ '/OD/': { TrainTimetables: [timetable('123')] }, ODFare: { ODFares: [] } });
    const res = await getTrip('101', DATE, '1000', '4400');
    expect(res.source).toBe('mock');
    expect(res.data?.train.no).toBe('101');
  });

  it('getStation falls back to mock station info for unknown ids', async () => {
    respond({ Station: { Stations: [{ StationID: '9999', StationName: { Zh_tw: '測試' } }] } });
    expect(await getStation('9999')).toMatchObject({ source: 'tdx', data: { name: '測試' } });
    expect(await getStation('4400')).toMatchObject({ source: 'mock', data: { name: '高雄' } });
  });

  it('never calls TDX with malformed path parameters (e.g. ../) and uses mock data instead', async () => {
    respond({ OD: { TrainTimetables: [timetable('101')] }, TrainNo: { TrainTimetables: [timetable('101')] } });
    const results = await Promise.all([
      searchTrips('../../x', '4400', DATE),
      getTrip('101', DATE, '1000', '..%2F'),
      getTrain('1/../2', DATE),
      getBoard('1000/../../v2'),
    ]);
    for (const r of results) expect(r.source).toBe('mock');
    expect(get).not.toHaveBeenCalled();
  });

  it('getBoard falls back when the live board is empty', async () => {
    respond({ StationLiveBoard: { StationLiveBoards: [] } });
    expect((await getBoard('1000')).source).toBe('mock');
  });
});

describe('TRA open data (default, no key)', () => {
  const LIST = '<td><a href="/tra-ods-web/ods/download/dataResource/exceptionDataResource/abc123">20261124.json</a></td>';
  const FILE: TraScheduleFile = {
    TrainInfos: [
      {
        Train: '123', CarClass: '1100', LineDir: '2', Line: '0',
        TimeInfos: [
          { Station: '1000', Order: '1', ARRTime: '08:00:00', DEPTime: '08:00:00' },
          { Station: '4400', Order: '2', ARRTime: '11:30:00', DEPTime: '11:30:00' },
        ],
      },
      {
        Train: '456', CarClass: '1131', LineDir: '1', Line: '0',
        TimeInfos: [
          { Station: '4400', Order: '1', ARRTime: '09:00:00', DEPTime: '09:00:00' },
          { Station: '1000', Order: '2', ARRTime: '14:00:00', DEPTime: '14:00:00' },
        ],
      },
    ],
  };
  const STATIONS = [
    { stationCode: '1000', stationName: '臺北', stationEName: 'Taipei', stationAddrTw: '臺北市中正區' },
    { stationCode: '4400', stationName: '高雄', stationEName: 'Kaohsiung', stationAddrTw: '高雄市三民區' },
    { stationCode: '1001', stationName: '萬華', stationEName: 'Wanhua', stationAddrTw: '臺北市萬華區' },
  ];
  const MILEAGE = [
    { lineName: '西部幹線', fkSta: '1000', staMil: '28.5' },
    { lineName: '西部幹線', fkSta: '4400', staMil: '399.9' },
  ];

  /** 依網址回傳假資料；fail 列出的資料集視為下載失敗 */
  function serve(fail: string[] = []) {
    traPage.mockImplementation(async () => {
      if (fail.includes('list')) throw new Error('TRA 503 list');
      return LIST;
    });
    traGet.mockImplementation(async (url: string) => {
      if (url.endsWith('abc123')) { if (fail.includes('schedule')) throw new Error('TRA 503'); return FILE as never; }
      if (url.includes('0518b833')) { if (fail.includes('stations')) throw new Error('TRA 503'); return STATIONS as never; }
      if (url.includes('f0906cb8')) { if (fail.includes('mileage')) throw new Error('TRA 503'); return MILEAGE as never; }
      throw new Error(`unexpected ${url}`);
    });
  }

  beforeEach(() => {
    get.mockReset();
    traGet.mockReset();
    traPage.mockReset();
    configured.mockReturnValue(false);
    traOn.mockReturnValue(true);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('searches the real timetable in the right direction with a mileage-based fare', async () => {
    serve();
    const res = await searchTrips('1000', '4400', DATE);
    expect(res.source).toBe('tra');
    expect(res.data.map((t) => t.train.no)).toEqual(['123']);
    expect(res.data[0]).toMatchObject({
      durationMin: 210,
      fare: 994, // 371.4 公里的自強號，與官方票價相同
      train: { originName: '臺北', destName: '高雄', typeName: '自強' },
    });
    expect(get).not.toHaveBeenCalled();
  });

  it('falls back to the simulated-network fare when the mileage data is unavailable', async () => {
    serve(['mileage']);
    const res = await searchTrips('1000', '4400', DATE);
    expect(res.source).toBe('tra');
    expect(res.data[0].fare).toBe(estimateFare('zq', '1000', '4400'));
  });

  it('falls back to mock data when the date is not published or the download fails', async () => {
    serve();
    expect((await searchTrips('1000', '4400', '2027-06-01')).source).toBe('mock');
    serve(['schedule']);
    expect((await searchTrips('1000', '4400', DATE)).source).toBe('mock');
    serve(['list']);
    expect((await getTrain('123', DATE)).source).toBe('mock');
  });

  it('getTrain and getTrip use the TRA timetable', async () => {
    serve();
    expect(await getTrain('456', DATE)).toMatchObject({ source: 'tra', data: { no: '456', type: 'qj', destName: '臺北' } });
    expect((await getTrain('999', DATE)).source).toBe('mock');
    expect(await getTrip('123', DATE, '1000', '4400')).toMatchObject({ source: 'tra', data: { train: { no: '123' } } });
  });

  it('lists TRA stations served today and keeps known grades from the simulated network', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-24T07:00:00+08:00'));
    try {
      serve();
      const res = await getStations();
      expect(res.source).toBe('tra');
      // 1001 萬華在這份假時刻表裡沒有列車停靠
      expect(res.data.map((s) => s.id)).toEqual(['1000', '4400']);
      expect(res.data[0]).toMatchObject({ grade: '特等站', city: '臺北市', region: 'north' });

      serve(['schedule']);
      const all = await getStations();
      expect(all.data.map((s) => s.id)).toEqual(['1000', '4400', '1001']);
      expect(all.data[2]).toMatchObject({ name: '萬華', grade: '車站' });

      serve(['stations']);
      expect((await getStations()).source).toBe('mock');
    } finally {
      vi.useRealTimers();
    }
  });

  it('builds a scheduled board and falls back only for stations no train serves', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-24T07:00:00+08:00')); // 看板用「今天」的時刻表
    try {
      serve();
      const res = await getBoard('1000');
      expect(res).toMatchObject({ source: 'tra', data: [{ trainNo: '123', time: '08:00', platform: '—', delayMin: 0, direction: 1 }] });
      expect((await getBoard('9999')).source).toBe('mock');
    } finally {
      vi.useRealTimers();
    }
  });
});
