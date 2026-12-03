/** 停靠站時刻的共用轉換（TDX 與臺鐵開放資料共用） */
import { timeToMin } from './format';
import type { StopTime } from './types';

export interface RawStop {
  stationId: string;
  stationName: string;
  /** HH:MM 或 HH:MM:SS；缺一個時用另一個補 */
  arr?: string;
  dep?: string;
}

/**
 * 依停靠順序轉成 StopTime，並把跨日時間轉為遞增的絕對分鐘數
 * （例如 23:50 → 00:10 會變成 1430 → 1450）。呼叫端須先依停靠順序排好。
 */
export function toStopTimes(raw: RawStop[]): StopTime[] {
  let offset = 0;
  let prev = -1;
  return raw.map((st, i) => {
    const arrRaw = st.arr || st.dep || '00:00';
    const depRaw = st.dep || arrRaw;
    let arrMin = timeToMin(arrRaw) + offset;
    if (arrMin < prev) { offset += 1440; arrMin += 1440; }
    let depMin = timeToMin(depRaw) + offset;
    if (depMin < arrMin) { offset += 1440; depMin += 1440; }
    prev = depMin;
    return {
      seq: i + 1,
      stationId: st.stationId,
      stationName: st.stationName,
      arr: arrRaw.slice(0, 5),
      dep: depRaw.slice(0, 5),
      arrMin,
      depMin,
    };
  });
}
