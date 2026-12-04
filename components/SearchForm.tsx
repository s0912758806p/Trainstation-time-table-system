'use client';
/**
 * 查詢表單：依起訖站（→ /search）或依車次（→ /trains/[no]）。
 * 送出時記錄到「最近查詢」。
 *
 * variant：
 * - 'card'（預設，/search 頁）：查詢方式與日期 chips 一列、欄位一列（高 68px）、下方「最近查詢」。
 * - 'bar'（首頁）：查詢方式、出發站、⇄、抵達站、日期、時間、查詢鈕排成一列（高 52px），
 *   窄於 1000px 時日期、時間、按鈕換到第二列；日期 chips 放在表單下方一列，chips 後面接 extra
 *   （首頁放常用路線 chips），手機上這一列橫向捲動。不顯示「最近查詢」，讓首屏留給看板。
 * 兩種外觀的表單名稱（aria-label「查詢班次」）與各按鈕名稱相同，e2e 不分外觀。
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { addDays, formatDateLabel, nextSaturday, todayTW } from '@/lib/format';
import { pushRecent, useRecent } from '@/lib/stores/prefs';
import type { Station } from '@/lib/types';
import { SearchIcon, SwapIcon } from './icons';
import { StationPicker } from './StationPicker';

const TIMES = ['00:00', '06:00', '09:00', '12:00', '15:00', '18:00'];

export function SearchForm({
  stations, initial, variant = 'card', extra,
}: {
  stations: Station[];
  initial: { from: string; to: string; date: string; after?: string };
  variant?: 'card' | 'bar';
  extra?: React.ReactNode;
}) {
  const router = useRouter();
  const recent = useRecent();
  const today = todayTW();
  const [mode, setMode] = useState<'station' | 'train'>('station');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [date, setDate] = useState(initial.date);
  const [after, setAfter] = useState(initial.after ?? '00:00');
  const [trainNo, setTrainNo] = useState('');
  const [error, setError] = useState('');

  const quick = [
    { label: '今天', date: today },
    { label: '明天', date: addDays(today, 1) },
    { label: '週六', date: nextSaturday(today) },
  ];
  const name = (id: string) => stations.find((s) => s.id === id)?.name ?? id;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'train') {
      const no = trainNo.trim();
      if (!/^\d{1,4}$/.test(no)) return setError('請輸入 1–4 位數的車次號碼');
      router.push(`/trains/${no}?date=${date}`);
      return;
    }
    if (from === to) return setError('出發站與抵達站不能相同');
    pushRecent({ fromId: from, fromName: name(from), toId: to, toName: name(to) });
    const q = new URLSearchParams({ from, to, date });
    if (after !== '00:00') q.set('after', after);
    router.push(`/search?${q}`);
  };

  const bar = variant === 'bar';
  const fieldCls = bar ? 'field field-sm' : 'field';
  const valueSize = { fontSize: bar ? 16 : 18 };

  const modeSeg = (
    <div className="seg" role="group" aria-label="查詢方式">
      <button type="button" aria-pressed={mode === 'station'} onClick={() => setMode('station')}>依起訖站</button>
      <button type="button" aria-pressed={mode === 'train'} onClick={() => setMode('train')}>依車次</button>
    </div>
  );
  const quickDates = (
    <div className={`flex gap-2 ${bar ? 'shrink-0 sm:flex-wrap' : 'flex-wrap'}`} role="group" aria-label="快速選擇日期">
      {quick.map((d) => (
        <button key={d.label} type="button" className="chip" aria-pressed={date === d.date} onClick={() => setDate(d.date)}>
          {d.label} <span className="num font-medium">{formatDateLabel(d.date)}</span>
        </button>
      ))}
    </div>
  );
  const dateField = (cls: string) => (
    <label className={`${fieldCls} ${cls}`}>
      <span className="k">乘車日期</span>
      <input type="date" className="v num w-full bg-transparent outline-none" style={valueSize} value={date} min={today} max={addDays(today, 27)} onChange={(e) => e.target.value && setDate(e.target.value)} />
    </label>
  );
  const timeField = (cls: string) => (
    <label className={`${fieldCls} ${cls}`}>
      <span className="k">出發時間</span>
      <select className="v num w-full bg-transparent outline-none" style={valueSize} value={after} onChange={(e) => setAfter(e.target.value)}>
        {TIMES.map((t) => <option key={t} value={t}>{t === '00:00' ? '不限時間' : `${t} 之後`}</option>)}
      </select>
    </label>
  );
  const submitBtn = (cls: string) => (
    <button type="submit" className={`${submitCls} ${cls}`}>
      <SearchIcon /> 查詢班次
    </button>
  );
  const submitCls = bar ? 'btn btn-accent min-h-[52px] px-6' : 'btn btn-accent btn-lg min-h-[68px] px-7';

  const fields = mode === 'station' ? (
    <div className={bar
      ? 'grid grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)] items-center gap-2 min-[1000px]:grid-cols-[auto_minmax(0,1.2fr)_44px_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,.9fr)_auto]'
      : 'grid grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)] items-center gap-3 lg:grid-cols-[minmax(0,1.2fr)_44px_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]'}>
      {bar && <div className="col-span-3 min-[1000px]:col-span-1">{modeSeg}</div>}
      <StationPicker label="出發站" stations={stations} value={from} onChange={setFrom} className={bar ? 'field-sm' : ''} />
      <button type="button" className="swap" aria-label="交換出發站與抵達站" onClick={() => { setFrom(to); setTo(from); }}><SwapIcon size={18} /></button>
      <StationPicker label="抵達站" stations={stations} value={to} onChange={setTo} className={bar ? 'field-sm' : ''} />
      {bar ? (
        // 窄於 1000px：日期、時間、按鈕合成第二列；1000px 以上 contents 讓三者回到同一列 grid
        <div className="col-span-3 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] min-[1000px]:contents">
          {dateField('')}
          {timeField('')}
          {submitBtn('col-span-2 sm:col-span-1')}
        </div>
      ) : (
        <>
          {dateField('col-span-3 lg:col-span-1')}
          {timeField('col-span-3 lg:col-span-1')}
          {submitBtn('col-span-3 lg:col-span-1')}
        </>
      )}
    </div>
  ) : (
    <div className={bar
      ? 'grid items-end gap-2 sm:grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_auto]'
      : 'grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]'}>
      {bar && <div className="self-center">{modeSeg}</div>}
      <div>
        <label className={bar ? 'sr-only' : 'flabel'} htmlFor="train-no">車次號碼</label>
        <input id="train-no" className={`input num font-bold ${bar ? 'h-[52px] text-lg' : 'h-[68px] text-xl'}`} inputMode="numeric" placeholder={bar ? '車次號碼，例如 105' : '例如 105、431'} value={trainNo} onChange={(e) => setTrainNo(e.target.value)} />
      </div>
      {dateField('')}
      <button type="submit" className={submitCls}>查詢車次</button>
    </div>
  );

  const errorNote = error && <p role="alert" className="text-sm font-bold" style={{ color: 'var(--bad)' }}>{error}</p>;

  if (bar) {
    return (
      <form onSubmit={submit} aria-label="查詢班次" className="flex flex-col gap-3">
        <div className="card p-2" style={{ boxShadow: 'var(--shadow-lg)' }}>{fields}</div>
        {errorNote}
        {/* 手機上 chips 排成一列可橫向捲動，不把看板往下推；sm 以上自動換行 */}
        <div className="chip-row flex items-center gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible">
          <span className="label shrink-0">日期</span>
          {quickDates}
          {extra}
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={submit} aria-label="查詢班次" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {modeSeg}
        {quickDates}
      </div>

      {fields}

      {errorNote}

      {recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="label">最近查詢</span>
          {recent.map((r) => (
            <Link key={`${r.fromId}-${r.toId}`} className="chip" href={`/search?from=${r.fromId}&to=${r.toId}&date=${date}`}>
              {r.fromName} → {r.toName}
            </Link>
          ))}
        </div>
      )}
    </form>
  );
}
