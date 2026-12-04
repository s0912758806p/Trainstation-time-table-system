/**
 * GET /api/board/[id]：某車站的「即將發車」看板資料，給看板每分鐘輪詢用（components/DepartureBoard.tsx）。
 *
 * - id 必須是 4 位數字的車站代碼，否則回 400，不呼叫資料層（避免網址參數改寫外部 API 路徑）。
 * - 查無車站回 404。
 * - 資料來自 lib/data 的 getBoard()，與頁面伺服器渲染時相同；回應附上產生時的臺灣日期與分鐘數，
 *   讓瀏覽器端判斷跨日。CDN 快取 30 秒，同一站的大量訪客每 30 秒只觸發一次伺服器運算。
 */
import { getBoard, getStation } from '@/lib/data';
import { nowMinTW, todayTW } from '@/lib/format';
import type { BoardPayload } from '@/lib/types';

const STATION_ID = /^\d{4}$/;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!STATION_ID.test(id)) return Response.json({ error: 'invalid station id' }, { status: 400 });
  const { data: station } = await getStation(id);
  if (!station) return Response.json({ error: 'station not found' }, { status: 404 });
  const { data: entries, source } = await getBoard(id);
  const body: BoardPayload = { entries, source, date: todayTW(), nowMin: nowMinTW() };
  return Response.json(body, { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=30' } });
}
