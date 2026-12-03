/**
 * 臺鐵開放資料：清單頁連結解析、時刻表與車站轉換、表定看板、里程最短路徑。
 * 範例資料的欄位與格式取自 2026-12-03 實際下載的檔案。
 */
import { describe, expect, it, vi } from 'vitest';
import { TRA_ORIGIN, scheduleFileUrl, traEnabled, traJson } from '@/lib/tra/client';
import { buildMileageGraph, shortestKm, traFareByKm } from '@/lib/tra/fare';
import {
  boardFromSchedule, carClassType, compactSchedule, mapTraStation, toTrain, type TraScheduleFile,
} from '@/lib/tra/mappers';

const LIST = `
<table>
  <tr><td>1</td><td>2026-12-03 03:40:08</td>
    <td><a href="/tra-ods-web/ods/download/dataResource/exceptionDataResource/8ae4c984a20bc71001a238458078414e">20261205.json</a></td></tr>
  <tr><td>2</td><td>2026-12-03 03:40:08</td>
    <td><a href="/tra-ods-web/ods/download/dataResource/exceptionDataResource/8ae4c984a20bc71001a238458046414d">20261204.json</a></td></tr>
  <tr><td>3</td><td>2026-12-03 03:40:08</td>
    <td><a href="https://evil.example/x">20261206.json</a></td></tr>
</table>`;

const NAMES = new Map([['1000', '臺北'], ['3300', '臺中'], ['4400', '高雄']]);

const FILE: TraScheduleFile = {
  TrainInfos: [
    {
      Train: '123', CarClass: '110G', LineDir: '2', Line: '2', Cripple: 'Y', Bike: 'N', BreastFeed: 'Y',
      TimeInfos: [
        { Station: '3300', Order: '2', ARRTime: '09:00:00', DEPTime: '09:02:00' },
        { Station: '1000', Order: '1', ARRTime: '08:00:00', DEPTime: '08:00:00' },
        { Station: '4400', Order: '3', ARRTime: '11:30:00', DEPTime: '11:30:00' },
      ],
    },
    {
      Train: '9001', CarClass: '1131', LineDir: '1', Line: '0',
      TimeInfos: [
        { Station: '4400', Order: '1', DEPTime: '23:40:00', ARRTime: '23:40:00' },
        { Station: '1000', Order: '2', ARRTime: '00:20:00', DEPTime: '00:20:00' },
      ],
    },
    { Train: '', TimeInfos: [] },
    { Train: '55', CarClass: '1131', TimeInfos: [{ Station: '1000', Order: '1', DEPTime: '10:00:00' }] },
  ],
};

describe('TRA client', () => {
  it('is enabled unless USE_MOCK=true', () => {
    vi.stubEnv('USE_MOCK', 'false');
    expect(traEnabled()).toBe(true);
    vi.stubEnv('USE_MOCK', 'true');
    expect(traEnabled()).toBe(false);
  });

  it('finds the download link for a date in the list page', () => {
    expect(scheduleFileUrl(LIST, '2026-12-04')).toBe(
      `${TRA_ORIGIN}/tra-ods-web/ods/download/dataResource/exceptionDataResource/8ae4c984a20bc71001a238458046414d`);
  });

  it('rejects unlisted dates, malformed dates and links to other sites', () => {
    expect(() => scheduleFileUrl(LIST, '2026-12-31')).toThrow('not listed');
    expect(() => scheduleFileUrl(LIST, '2026-12-04/../x')).toThrow('invalid TRA date');
    expect(() => scheduleFileUrl(LIST, '2026-12-06')).toThrow('unexpected TRA link');
  });

  it('strips the BOM, caches with revalidate and reports HTTP errors', async () => {
    const fetchMock = vi.fn(async () => new Response('﻿[{"a":1}]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await traJson('https://ods.railway.gov.tw/x', 60)).toEqual([{ a: 1 }]);
    expect(fetchMock).toHaveBeenCalledWith('https://ods.railway.gov.tw/x', expect.objectContaining({ next: { revalidate: 60 } }));

    await traJson('https://ods.railway.gov.tw/big');
    expect(fetchMock).toHaveBeenLastCalledWith('https://ods.railway.gov.tw/big', expect.objectContaining({ cache: 'no-store' }));

    fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(traJson('https://ods.railway.gov.tw/x')).rejects.toThrow('TRA 503');
  });
});

describe('TRA mappers', () => {
  it('maps CarClass codes from the developer manual to train types', () => {
    expect(carClassType('1101')).toEqual({ type: 'tlg', name: '太魯閣' });
    expect(carClassType('1107')).toEqual({ type: 'pym', name: '普悠瑪' });
    expect(carClassType('110H')).toEqual({ type: 'zq', name: '自強(3000)' });
    expect(carClassType('1100').type).toBe('zq');
    expect(carClassType('1115').type).toBe('jg');
    expect(carClassType('1120')).toEqual({ type: 'jg', name: '復興' });
    expect(carClassType('1132')).toEqual({ type: 'qjk', name: '區間快' });
    expect(carClassType('1135')).toEqual({ type: 'qj', name: '區間車' });
    expect(carClassType('1140').name).toBe('普快車');
  });

  it('compacts the schedule, sorts stops by order and skips unusable trains', () => {
    const trains = compactSchedule(FILE);
    expect(trains.map((t) => t.no)).toEqual(['123', '9001']);
    expect(trains[0]).toEqual({
      no: '123', car: '110G', dir: 1, line: '海線', flags: 'wn',
      stops: [['1000', '08:00', '08:00'], ['3300', '09:00', '09:02'], ['4400', '11:30', '11:30']],
    });
    expect(() => compactSchedule({ TrainInfos: [] })).toThrow('empty');
  });

  it('builds a domain train with station names, services and cross-midnight minutes', () => {
    const [express, night] = compactSchedule(FILE);
    expect(toTrain(express, NAMES)).toMatchObject({
      no: '123', type: 'zq', typeName: '自強(3000)', originName: '臺北', destName: '高雄', line: '海線',
      services: { wheelchair: true, bike: false, nursing: true },
    });
    const n = toTrain(night, NAMES);
    expect(n.stops.map((s) => [s.dep, s.depMin])).toEqual([['23:40', 1420], ['00:20', 1460]]);
    expect(toTrain({ ...express, stops: [['9999', '08:00', '08:00'], ['1000', '09:00', '09:00']] }, NAMES).originName).toBe('9999');
  });

  it('builds a scheduled board: upcoming departures only, no terminus, no delay data', () => {
    const trains = compactSchedule(FILE);
    expect(boardFromSchedule(trains, '3300', 8 * 60, NAMES)).toEqual([{
      time: '09:02', depMin: 542, trainNo: '123', type: 'zq', typeName: '自強(3000)',
      destName: '高雄', platform: '—', delayMin: 0, direction: 1,
    }]);
    expect(boardFromSchedule(trains, '3300', 10 * 60, NAMES)).toEqual([]);
    expect(boardFromSchedule(trains, '4400', 0, NAMES).map((e) => e.trainNo)).toEqual(['9001']);
    // 過午夜才開出的停靠站屬於明天，不列入今天的看板
    expect(boardFromSchedule(trains, '1000', 0, NAMES).map((e) => e.trainNo)).toEqual(['123']);
  });

  it('maps stations with city, region and an optional known grade', () => {
    expect(mapTraStation(
      { stationCode: '7000', stationName: '花蓮', stationEName: 'Hualien', stationAddrTw: '970 花蓮縣花蓮市國聯一路 100 號' },
      (id) => (id === '7000' ? '一等站' : undefined),
    )).toEqual({ id: '7000', name: '花蓮', en: 'Hualien', city: '花蓮縣', address: '970 花蓮縣花蓮市國聯一路 100 號', grade: '一等站', region: 'east' });
    expect(mapTraStation({ stationCode: '1000', stationName: '台北' }).name).toBe('臺北');
    expect(mapTraStation({ stationCode: '1100', stationName: '中壢', stationEName: 'Zhongli_Taoyuan' }).en).toBe('Zhongli (Taoyuan)');
    expect(mapTraStation({ stationCode: '1000', stationName: '臺北' }).grade).toBe('車站');
    expect(() => mapTraStation({ stationCode: '1000' })).toThrow('missing fields');
  });
});

describe('TRA mileage', () => {
  // 西部幹線 基隆(0900) 0 → 八堵(0940) 3.8 → 臺北(1000) 28.5；東部幹線 八堵 0 → 瑞芳(7330) 10.4
  const graph = buildMileageGraph([
    { lineName: '西部幹線', fkSta: '1000', staMil: '28.5' },
    { lineName: '西部幹線', fkSta: '0900', staMil: '0' },
    { lineName: '西部幹線', fkSta: '0940', staMil: '3.8' },
    { lineName: '東部幹線', fkSta: '0940', staMil: '0' },
    { lineName: '東部幹線', fkSta: '7330', staMil: '10.4' },
    { lineName: '壞資料', fkSta: '1', staMil: 'x' },
  ]);

  it('finds the shortest distance across lines through junction stations', () => {
    expect(shortestKm(graph, '1000', '0900')).toBe(28.5);
    expect(shortestKm(graph, '1000', '7330')).toBe(35.1);
    expect(shortestKm(graph, '7330', '1000')).toBe(35.1);
    expect(shortestKm(graph, '1000', '1000')).toBe(0);
  });

  it('returns null for unknown stations and rejects empty data', () => {
    expect(shortestKm(graph, '1000', '9999')).toBeNull();
    expect(() => buildMileageGraph([])).toThrow('empty');
  });
});

describe('TRA fare estimate', () => {
  // 官方票價（2026-12-03 官方票價資料集）：括號內為官方成人票價
  it('matches official adult fares closely across distances and train classes', () => {
    expect(traFareByKm('zq', 371.4)).toBe(994); // 臺北→高雄 994
    expect(traFareByKm('pym', 194.3)).toBe(582); // 臺北→花蓮 583
    expect(traFareByKm('jg', 371.4)).toBe(768); // 臺北→高雄 767
    expect(traFareByKm('qj', 371.4)).toBe(643); // 臺北→高雄 640
    expect(traFareByKm('qjk', 17.8)).toBe(traFareByKm('qj', 17.8)); // 臺中→彰化 39
    expect(traFareByKm('tlg', 164.6)).toBe(traFareByKm('zq', 164.6));
  });

  it('never goes below the minimum fare', () => {
    expect(traFareByKm('qj', 0.4)).toBe(22);
  });
});
