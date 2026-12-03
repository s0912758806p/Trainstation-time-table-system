import Link from 'next/link';
import { AUTHOR_URL, REPO_URL } from '@/lib/constants';
import { getSession } from '@/lib/session';
import { tdxConfigured } from '@/lib/tdx/client';
import { TrainIcon } from './icons';
import { NavLinks, Notifications, UserMenu } from './SiteChrome';
import { ThemeToggle } from './ThemeToggle';

export async function TopBar() {
  const session = await getSession();
  return (
    <header className="topbar sticky top-0 z-40">
      <div className="wrap flex min-h-16 items-center gap-6">
        <Link className="brand" href="/">
          <span className="brand-mark"><TrainIcon /></span>
          <span><b>台鐵時刻</b><small>TRAIN TIMETABLE</small><span className="sr-only">（回首頁）</span></span>
        </Link>
        <NavLinks />
        <div className="ml-auto flex items-center gap-0.5">
          <ThemeToggle />
          <Notifications member={!!session && !session.guest} />
          <UserMenu session={session ? { name: session.name, guest: session.guest } : null} />
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  const source = tdxConfigured() ? 'tdx' : 'mock';
  return (
    <footer className="wrap flex flex-col gap-2 pt-7 pb-28 md:pb-9 text-[13px] text-muted">
      <nav aria-label="關於本站" className="flex flex-wrap gap-x-4 gap-y-1 font-semibold">
        <Link className="text-link" href="/about">關於這個作品</Link>
        <a className="text-link" href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub 原始碼</a>
        <a className="text-link" href={AUTHOR_URL} target="_blank" rel="noopener noreferrer">作者</a>
      </nav>
      <p>
        {source === 'tdx'
          ? '時刻資料來源：交通部 TDX 運輸資料流通服務。訂票與訂單為展示用模擬流程。'
          : '本系統使用模擬資料，僅供展示，非官方訂票系統。'}
        {' · '}© {new Date().getFullYear()} 台鐵時刻
      </p>
    </footer>
  );
}
