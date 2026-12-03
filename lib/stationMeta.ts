/** 車站共用的純函式：TDX 與臺鐵開放資料的車站都只有地址，縣市與區域由地址推導 */
import type { Region } from './types';

/** 統一用「臺」：TDX 與臺鐵資料都混用「台」「臺」 */
export const norm = (s = '') => s.replace(/台/g, '臺');

/** 地址開頭（可能帶郵遞區號）的縣市，例如「臺北市」「宜蘭縣」；取不到時為空字串 */
export function cityFromAddress(address = ''): string {
  return norm(address).replace(/^[\d\s]+/, '').match(/^.{2}[縣市]/)?.[0] ?? '';
}

const REGION_BY_CITY: [RegExp, Region][] = [
  [/宜蘭|花蓮|臺東/, 'east'],
  [/嘉義|臺南|高雄|屏東/, 'south'],
  [/苗栗|臺中|彰化|南投|雲林/, 'central'],
];

/** 縣市所在區域；其餘（含取不到縣市）歸為北部 */
export function regionOfCity(city: string): Region {
  return REGION_BY_CITY.find(([re]) => re.test(city))?.[1] ?? 'north';
}
