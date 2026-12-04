/**
 * GET /api/board/[id]：參數檢查、查無車站、回傳看板資料與快取標頭。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardEntry, Station } from '@/lib/types';

vi.mock('@/lib/data', () => ({ getBoard: vi.fn(), getStation: vi.fn() }));

const { getBoard, getStation } = await import('@/lib/data');
const { GET } = await import('@/app/api/board/[id]/route');

const STATION_1000: Station = { id: '1000', name: '臺北', en: 'Taipei', city: '臺北市', address: '', grade: '特等站', region: 'north' };
const ENTRY: BoardEntry = { time: '16:02', depMin: 962, trainNo: '434', type: 'zq', typeName: '自強(3000)', destName: '新左營', platform: '—', delayMin: 0, direction: 0 };

const req = (id: string) => new Request(`http://localhost/api/board/${id}`);
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe('GET /api/board/[id]', () => {
  beforeEach(() => {
    vi.mocked(getBoard).mockReset();
    vi.mocked(getStation).mockReset();
  });

  it('rejects malformed station ids without touching the data layer', async () => {
    for (const id of ['abc', '../x', '10000', '']) {
      const res = await GET(req(id), ctx(id));
      expect(res.status).toBe(400);
    }
    expect(getStation).not.toHaveBeenCalled();
    expect(getBoard).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown station', async () => {
    vi.mocked(getStation).mockResolvedValue({ data: null, source: 'mock' });
    const res = await GET(req('9999'), ctx('9999'));
    expect(res.status).toBe(404);
    expect(getBoard).not.toHaveBeenCalled();
  });

  it('returns the board with a short shared cache', async () => {
    vi.mocked(getStation).mockResolvedValue({ data: STATION_1000, source: 'tra' });
    vi.mocked(getBoard).mockResolvedValue({ data: [ENTRY], source: 'tra' });
    const res = await GET(req('1000'), ctx('1000'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, s-maxage=30, stale-while-revalidate=30');
    const body = await res.json();
    expect(body).toMatchObject({ entries: [ENTRY], source: 'tra', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(body.nowMin).toBeGreaterThanOrEqual(0);
    expect(body.nowMin).toBeLessThan(1440);
    expect(getBoard).toHaveBeenCalledWith('1000');
  });
});
