'use client';
/**
 * 查詢結果：一班一列的表格，篩選與排序在列表上方的一列。
 *
 * - 篩選列：車種 chips（含班次數，可複選）、出發時段分段鈕（全天或單一時段）、只看有座位／無障礙座位／
 *   自行車車廂、靠右的排序。窄於 1024px 時篩選項目收進「篩選」按鈕，排序一直顯示。
 *   篩選後無結果時提供清除。
 * - 表格（≥ 1024px）：車次、車種、出發、抵達、行車時間、停靠、起訖（≥ 1280px）、全票、座位、訂票。
 *   窄於 1024px 時改成三欄緊湊列：車次與車種、兩行行程摘要（出發 → 抵達／行車時間・停靠・座位）、
 *   全票與訂票；多出來的欄位以 display: none 隱藏（不改表格的 display，保留表格語意），不會水平捲動。
 * - 車次連結的名稱是「N 次停靠站與詳情」；售完的列文字轉灰，訂票鈕為 disabled「已售完」；
 *   區間車顯示「免訂位」。
 */
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { formatDuration, formatPrice } from '@/lib/format';
import { TRAIN_ORDER_LABEL } from '@/lib/labels';
import { TRAIN_TYPES, TRAIN_TYPE_ORDER } from '@/lib/trainTypes';
import type { Trip, TrainTypeKey } from '@/lib/types';
import { FilterIcon } from './icons';
import { SeatBadge, TrainNo, TrainTypeBadge } from './train';

type Sort = 'dep' | 'dur' | 'price';
const PERIODS = [
  { key: 'early', label: '清晨 05–09', from: 300, to: 540 },
  { key: 'am', label: '上午 09–12', from: 540, to: 720 },
  { key: 'pm', label: '下午 12–18', from: 720, to: 1080 },
  { key: 'eve', label: '晚上 18 之後', from: 1080, to: 1740 },
] as const;

export function ResultsList({ trips }: { trips: Trip[] }) {
  const [sort, setSort] = useState<Sort>('dep');
  const [types, setTypes] = useState<Set<TrainTypeKey>>(new Set());
  const [periods, setPeriods] = useState<Set<string>>(new Set());
  const [onlySeats, setOnlySeats] = useState(false);
  const [wheelchair, setWheelchair] = useState(false);
  const [bike, setBike] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const present = TRAIN_TYPE_ORDER.filter((t) => trips.some((x) => x.train.type === t));
  const toggle = <T,>(set: Set<T>, v: T, fn: (s: Set<T>) => void) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v); else n.add(v);
    fn(n);
  };
  const reset = () => { setTypes(new Set()); setPeriods(new Set()); setOnlySeats(false); setWheelchair(false); setBike(false); };

  const list = useMemo(() => {
    const filtered = trips.filter((t) => {
      if (types.size && !types.has(t.train.type)) return false;
      if (periods.size) {
        const m = t.from.depMin % 1440;
        if (!PERIODS.some((p) => periods.has(p.key) && m >= p.from && m < p.to)) return false;
      }
      if (onlySeats && t.seat === 'none') return false;
      if (wheelchair && !t.train.services.wheelchair) return false;
      if (bike && !t.train.services.bike) return false;
      return true;
    });
    if (sort === 'dur') return [...filtered].sort((a, b) => a.durationMin - b.durationMin);
    if (sort === 'price') return [...filtered].sort((a, b) => (a.fare ?? 1e9) - (b.fare ?? 1e9) || a.durationMin - b.durationMin);
    return filtered;
  }, [trips, types, periods, onlySeats, wheelchair, bike, sort]);

  const count = (fn: (t: Trip) => boolean) => trips.filter(fn).length;
  const filtered = types.size > 0 || periods.size > 0 || onlySeats || wheelchair || bike;
  const check = (label: string, checked: boolean, onChange: () => void) => (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
      <input type="checkbox" className="h-[18px] w-[18px] accent-[var(--primary)]" checked={checked} onChange={onChange} />
      {label}
    </label>
  );

  return (
    <section aria-label="班次列表" className="flex min-w-0 flex-col gap-3">
      <div className="card flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2">
        <p className="font-bold" aria-live="polite">共 <span className="num">{list.length}</span> 班列車</p>
        <button type="button" className="chip lg:hidden" aria-expanded={showFilters} aria-controls="result-filters" onClick={() => setShowFilters(!showFilters)}><FilterIcon size={16} />篩選</button>
        <div className="seg ml-auto lg:order-last" role="group" aria-label="排序方式">
          {(['dep', 'dur', 'price'] as Sort[]).map((s) => (
            <button key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)}>{TRAIN_ORDER_LABEL[s]}</button>
          ))}
        </div>
        <div id="result-filters" className={`w-full flex-wrap items-center gap-x-4 gap-y-2 lg:flex lg:w-auto lg:flex-1 ${showFilters ? 'flex' : 'hidden'}`}>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="車種">
            {present.map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={types.has(t)} onClick={() => toggle(types, t, setTypes)}>
                {TRAIN_TYPES[t].label} <span className="num text-[12px] opacity-75">{count((x) => x.train.type === t)}</span>
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="出發時段">
            <button type="button" aria-pressed={periods.size === 0} onClick={() => setPeriods(new Set())}>全天</button>
            {PERIODS.map((p) => (
              <button key={p.key} type="button" aria-pressed={periods.has(p.key)} onClick={() => setPeriods(periods.has(p.key) ? new Set() : new Set([p.key]))}>{p.label}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4">
            {check('只看有座位', onlySeats, () => setOnlySeats(!onlySeats))}
            {check('無障礙座位', wheelchair, () => setWheelchair(!wheelchair))}
            {check('自行車車廂', bike, () => setBike(!bike))}
          </div>
          {filtered && <button type="button" className="btn btn-text btn-sm" onClick={reset}>清除篩選</button>}
        </div>
      </div>

      {list.length > 0 && (
        <div className="card overflow-hidden">
          <table className="rt">
            <thead>
              <tr>
                <th scope="col">車次</th>
                <th scope="col" className="hidden lg:table-cell">車種</th>
                <th scope="col" className="lg:hidden">行程</th>
                <th scope="col" className="hidden lg:table-cell">出發</th>
                <th scope="col" className="hidden lg:table-cell">抵達</th>
                <th scope="col" className="hidden lg:table-cell">行車時間</th>
                <th scope="col" className="hidden lg:table-cell">停靠</th>
                <th scope="col" className="hidden xl:table-cell">起訖</th>
                <th scope="col" className="r hidden lg:table-cell">全票</th>
                <th scope="col" className="hidden lg:table-cell">座位</th>
                <th scope="col" className="r"><span className="lg:hidden">全票</span><span className="sr-only">・訂票</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((t) => <TripRow key={t.train.no} trip={t} />)}
            </tbody>
          </table>
        </div>
      )}

      {list.length === 0 && (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          <p className="text-lg font-extrabold">沒有符合條件的班次</p>
          <p className="text-muted">試著放寬車種或出發時段，或改查其他日期。</p>
          <button type="button" className="btn btn-ghost mt-2" onClick={reset}>清除篩選</button>
        </div>
      )}
    </section>
  );
}

function TripRow({ trip }: { trip: Trip }) {
  const { train, from, to, date } = trip;
  const reservable = TRAIN_TYPES[train.type].reservable;
  const sold = trip.seat === 'none';
  const q = `date=${date}&from=${from.stationId}&to=${to.stationId}`;
  const stops = trip.stopsBetween === 0 ? '直達' : `${trip.stopsBetween} 站`;

  return (
    <tr className={sold ? 'sold' : ''}>
      <td>
        <div className="flex flex-col items-start gap-1">
          <Link href={`/trains/${train.no}?${q}`} className="no" aria-label={`${train.no} 次停靠站與詳情`}><TrainNo no={train.no} /></Link>
          <span className="lg:hidden"><TrainTypeBadge type={train.type} /></span>
        </div>
      </td>
      <td className="hidden lg:table-cell"><TrainTypeBadge type={train.type} /></td>
      <td className="w-full whitespace-normal lg:hidden">
        <p className="t num whitespace-nowrap">{from.dep} <span className="text-muted" aria-label="到">→</span> {to.arr}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
          <span className="num">{formatDuration(trip.durationMin)}</span><span>停靠 {stops}</span><SeatBadge seat={trip.seat} />
        </p>
      </td>
      <td className="t num hidden lg:table-cell">{from.dep}</td>
      <td className="t num hidden lg:table-cell">{to.arr}</td>
      <td className="num hidden lg:table-cell">{formatDuration(trip.durationMin)}</td>
      <td className="hidden lg:table-cell">{stops}</td>
      <td className="hidden text-muted xl:table-cell">{train.originName} → {train.destName}</td>
      <td className="r hidden lg:table-cell"><span className="price text-[17px]">{formatPrice(trip.fare)}</span></td>
      <td className="hidden lg:table-cell"><SeatBadge seat={trip.seat} /></td>
      <td className="r">
        {/* 窄螢幕沒有全票欄，票價放在訂票鈕上方 */}
        <span className="price mb-1 block text-[15px] lg:hidden">{formatPrice(trip.fare)}</span>
        {reservable ? (
          sold ? <button type="button" className="btn btn-sm" disabled>已售完</button>
            : <Link className="btn btn-accent btn-sm" href={`/booking?train=${train.no}&${q}`}>訂票</Link>
        ) : (
          <span className="btn btn-ghost btn-sm cursor-default" aria-disabled="true" title="區間車為自由座，持票或電子票證即可搭乘">免訂位</span>
        )}
      </td>
    </tr>
  );
}
