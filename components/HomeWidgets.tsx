'use client';
/**
 * 首頁小元件：下一趟行程、常用路線 chips、會員統計（資料來自瀏覽器端訂單與偏好）。
 * NextTrip compact：首頁看板下方的單列小卡（標題、一句說明、按鈕）；未加 compact 為完整卡片。
 * FavoriteChips：放在首頁查詢列下方，點選即查詢；移除收藏在查詢結果頁的「加入常用」按鈕。
 * MemberStats 只用在會員中心。
 */
import Link from 'next/link';
import { useEffect } from 'react';
import { addDays, formatDateLabel, formatPrice, todayTW } from '@/lib/format';
import { useHydrated } from '@/lib/stores/local';
import { ensureSeeded, paxSummary, STATUS_META, useOrders } from '@/lib/stores/orders';
import { useFavorites } from '@/lib/stores/prefs';
import { Journey, TrainNo, TrainTypeBadge } from './train';

export function NextTrip({ member, compact = false }: { member: boolean; compact?: boolean }) {
  const hydrated = useHydrated();
  const orders = useOrders();
  useEffect(() => { if (member) ensureSeeded(); }, [member]);
  const today = todayTW();
  const next = orders
    .filter((o) => (o.status === 'pending' || o.status === 'paid') && o.date >= today)
    .sort((a, b) => (a.date + a.dep).localeCompare(b.date + b.dep))[0];

  // 未登入時伺服器就知道要顯示什麼，直接輸出，不用等讀取 localStorage（避免版面跳動）
  if (member && !hydrated) return <section className={`card animate-pulse ${compact ? 'h-[76px]' : 'h-[280px]'}`} aria-busy="true" aria-label="下一趟行程載入中" />;

  if (compact) {
    const meta = next ? STATUS_META[next.status] : null;
    const text = !member
      ? '登入後在這裡顯示即將出發的車票。'
      : next
        ? `${formatDateLabel(next.date)} ${next.dep} ${next.fromName} → ${next.toName}・${next.trainNo} 次`
        : '目前沒有即將出發的車票。';
    const [href, label] = !member
      ? ['/login', '登入 / 註冊']
      : next
        ? [`/orders?id=${next.id}`, next.status === 'pending' ? '前往付款' : '查看車票']
        : [`/search?from=1000&to=4400&date=${addDays(today, 1)}`, '查詢班次'];
    return (
      <section className="card mini-card" aria-label="下一趟行程">
        <div className="min-w-[200px] flex-1">
          <h2 className="flex items-center gap-2 text-[15px] font-extrabold">下一趟行程{meta && <span className={`pill ${meta.pill}`}>{meta.label}</span>}</h2>
          <p className="num text-[13px] text-muted">{text}</p>
        </div>
        <Link className={`btn btn-sm ${next?.status === 'pending' ? 'btn-accent' : 'btn-ghost'}`} href={href}>{label}</Link>
      </section>
    );
  }

  if (!member || !next) {
    return (
      <section className="card flex flex-col gap-3 p-5 sm:px-6">
        <h2 className="h-sec">下一趟行程</h2>
        <p className="text-muted">{member ? '目前沒有即將出發的車票。' : '登入會員後，這裡會顯示您即將出發的車票。'}</p>
        <Link className="btn btn-ghost" href={member ? `/search?from=1000&to=4400&date=${addDays(today, 1)}` : '/login'}>
          {member ? '查詢班次' : '登入 / 註冊'}
        </Link>
      </section>
    );
  }

  const meta = STATUS_META[next.status];
  return (
    <section className="card flex flex-col gap-3.5 p-5 sm:px-6">
      <div className="sec-head"><h2 className="h-sec">下一趟行程</h2><span className={`pill ${meta.pill}`}>{meta.label}</span></div>
      <div className="flex flex-wrap items-center gap-2">
        <TrainNo no={next.trainNo} /><TrainTypeBadge type={next.trainType} />
        <span className="num text-sm font-semibold text-muted">{formatDateLabel(next.date)}</span>
      </div>
      <Journey dep={next.dep} arr={next.arr} fromName={next.fromName} toName={next.toName} durationMin={next.durationMin} />
      <div className="flex flex-wrap gap-2"><span className="tag">{next.seats}</span><span className="tag">{paxSummary(next.pax)}</span><span className="tag num">{formatPrice(next.amount)}</span></div>
      {next.status === 'pending' && <p className="text-[13px] font-semibold" style={{ color: 'var(--warn)' }}>請於 30 分鐘內完成付款，逾時將自動取消。</p>}
      <div className="flex flex-wrap gap-2">
        <Link className={`btn flex-1 ${next.status === 'pending' ? 'btn-accent' : 'btn-ghost'}`} href={`/orders?id=${next.id}`}>
          {next.status === 'pending' ? '前往付款' : '查看車票'}
        </Link>
      </div>
    </section>
  );
}

export function FavoriteChips({ date }: { date: string }) {
  const favs = useFavorites();
  return (
    <>
      <span className="mx-1 h-6 w-px shrink-0 bg-line" aria-hidden="true" />
      <span className="label shrink-0">常用</span>
      {favs.length === 0 && <span className="shrink-0 text-[13px] text-muted">在查詢結果頁按「加入常用」收藏路線</span>}
      {favs.map((f) => (
        <Link key={`${f.fromId}-${f.toId}`} className="chip shrink-0" href={`/search?from=${f.fromId}&to=${f.toId}&date=${date}`}>
          {f.fromName} → {f.toName}
        </Link>
      ))}
    </>
  );
}

export function MemberStats() {
  const orders = useOrders();
  const thisMonth = todayTW().slice(0, 7);
  const trips = orders.filter((o) => (o.status === 'paid' || o.status === 'done') && o.date.startsWith(thisMonth)).length;
  const spent = orders.filter((o) => o.status === 'paid' || o.status === 'done').reduce((a, o) => a + o.amount, 0);
  return (
    <section className="card grid grid-cols-2 gap-3 px-5 py-5 sm:px-6">
      <div><p className="label">本月搭乘</p><p className="num text-[26px] font-extrabold">{trips} <span className="text-sm font-semibold text-muted">趟</span></p></div>
      <div><p className="label">累積消費</p><p className="num text-[26px] font-extrabold">{formatPrice(spent)}</p></div>
    </section>
  );
}
