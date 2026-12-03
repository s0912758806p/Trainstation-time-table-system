/**
 * 票價估算：營業里程（「鐵路里程」資料集）× 分段費率。
 *
 * - 里程：資料集只有「每條路線上每個車站的公里數」。把同一路線上相鄰的車站連起來，
 *   轉乘站（同時出現在多條路線上）自然把路線接在一起，再用 Dijkstra 找最短里程。
 * - 費率：臺鐵票價遞遠遞減，不是單純的里程乘以固定費率。官方票價資料集約 170MB，
 *   不適合在查詢時下載，所以用它離線擬合出分段費率（2026-12-03，約 5.8 萬組起訖站、
 *   排除專用路線）：與官方成人票價的誤差中位數約 0.2～0.5%，九成在 3% 以內。
 *   臺北→高雄（371.4 公里）自強 994 元、臺北→花蓮（194.3 公里）自強 582 元（官方 583 元）。
 *   網站上仍標示為估算；官方調整票價後要重新擬合。
 */
import type { TrainTypeKey } from '../types';
import type { TraMileage } from './mappers';

/** 分段起點（公里）與每段的每公里費率；base 為基本費 */
const TIERS = [0, 50, 100, 200, 300, 500];
const RATES: Record<'express' | 'jg' | 'local', { base: number; perKm: number[] }> = {
  express: { base: 4.416, perKm: [3.22, 3.019, 2.818, 2.385, 2.2, 2.198] },
  jg: { base: 4.105, perKm: [2.494, 2.341, 2.172, 1.839, 1.701, 1.697] },
  local: { base: 4.07, perKm: [2.091, 1.962, 1.809, 1.536, 1.421, 1.414] },
};
/** 官方票價資料集裡的最低成人票價 */
const MIN_FARE = 22;

/** 依營業里程估算成人全票：太魯閣、普悠瑪、自強同價；區間快與區間同價 */
export function traFareByKm(type: TrainTypeKey, km: number): number {
  const { base, perKm } = RATES[type === 'jg' ? 'jg' : type === 'qj' || type === 'qjk' ? 'local' : 'express'];
  let fare = base;
  TIERS.forEach((lo, i) => {
    const hi = TIERS[i + 1] ?? Infinity;
    if (km > lo) fare += (Math.min(km, hi) - lo) * perKm[i];
  });
  return Math.max(MIN_FARE, Math.round(fare));
}

export type MileageGraph = Map<string, Map<string, number>>;

export function buildMileageGraph(rows: TraMileage[]): MileageGraph {
  const lines = new Map<string, { id: string; km: number }[]>();
  for (const r of rows) {
    const km = Number(r.staMil);
    if (!r.lineName || !r.fkSta || !Number.isFinite(km)) continue;
    const list = lines.get(r.lineName) ?? [];
    list.push({ id: r.fkSta, km });
    lines.set(r.lineName, list);
  }
  const graph: MileageGraph = new Map();
  const link = (a: string, b: string, w: number) => {
    const edges = graph.get(a) ?? new Map<string, number>();
    edges.set(b, Math.min(edges.get(b) ?? Infinity, w));
    graph.set(a, edges);
  };
  for (const list of lines.values()) {
    list.sort((x, y) => x.km - y.km);
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1], list[i]];
      if (a.id === b.id) continue;
      const w = Math.round((b.km - a.km) * 10) / 10;
      link(a.id, b.id, w);
      link(b.id, a.id, w);
    }
  }
  if (!graph.size) throw new Error('TRA mileage empty');
  return graph;
}

/** 兩站之間的最短營業里程（公里，取到小數一位）；不相連時回傳 null */
export function shortestKm(graph: MileageGraph, from: string, to: string): number | null {
  if (from === to) return 0;
  if (!graph.has(from) || !graph.has(to)) return null;
  const dist = new Map<string, number>([[from, 0]]);
  const done = new Set<string>();
  // 車站只有兩三百個，用線性掃描找最近的未處理節點就夠快
  for (;;) {
    let u: string | null = null;
    let best = Infinity;
    for (const [id, d] of dist) if (!done.has(id) && d < best) { u = id; best = d; }
    if (u === null) return null;
    if (u === to) return Math.round(best * 10) / 10;
    done.add(u);
    for (const [v, w] of graph.get(u) ?? []) {
      if (best + w < (dist.get(v) ?? Infinity)) dist.set(v, best + w);
    }
  }
}
