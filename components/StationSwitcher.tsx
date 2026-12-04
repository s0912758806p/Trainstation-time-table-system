'use client';
/**
 * 車站頁標題列的「切換車站」：沿用 StationPicker 的對話框（中英文搜尋、依地區分頁），
 * 選定後導向 /stations/[id]。取代原本左側 300px 的車站清單，讓看板可以用整個版面寬度。
 */
import { useRouter } from 'next/navigation';
import type { Station } from '@/lib/types';
import { StationPicker } from './StationPicker';

export function StationSwitcher({ stations, currentId }: { stations: Station[]; currentId: string }) {
  const router = useRouter();
  return (
    <StationPicker
      label="切換車站"
      stations={stations}
      value={currentId}
      onChange={(id) => { if (id !== currentId) router.push(`/stations/${id}`); }}
      className="field-sm sm:w-[180px]"
    />
  );
}
