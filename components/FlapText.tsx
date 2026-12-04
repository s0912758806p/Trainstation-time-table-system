/**
 * 一串翻牌格子（components/DepartureBoard.tsx 使用）。
 *
 * 每個字一格，只有 changed 的格子帶上 fx（fx-a／fx-b 兩組相同的動畫，由看板依更新次數的奇偶切換，
 * 讓同一格連續變動時也會重新播放），並依 delayMs 錯開開始時間。冒號用較窄的 .sep 格；
 * wide 用於中文字（站名）。格子本身 aria-hidden，螢幕閱讀器讀 srText 的完整文字，不會一格一格念。
 * 減少動態（prefers-reduced-motion）由 app/globals.css 關掉動畫，這裡不用判斷。
 */
import type { FlapCell } from '@/lib/flap';

export function FlapText({ cells, fx, wide = false, srText, className = '' }: {
  cells: FlapCell[];
  fx: 'fx-a' | 'fx-b';
  wide?: boolean;
  srText: string;
  className?: string;
}) {
  return (
    <>
      <span className={`flaps ${className}`} aria-hidden="true">
        {cells.map((c, i) => {
          const cls = ['flap', wide ? 'w' : c.ch === ':' ? 'sep' : '', c.changed ? fx : ''].filter(Boolean).join(' ');
          return (
            <span key={i} className={cls} style={c.changed ? { animationDelay: `${c.delayMs}ms` } : undefined}>
              {c.ch === ' ' ? ' ' : c.ch}
            </span>
          );
        })}
      </span>
      <span className="sr-only">{srText}</span>
    </>
  );
}
