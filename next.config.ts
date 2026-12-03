import type { NextConfig } from 'next';

/**
 * 所有回應都加上的安全標頭（HSTS 由 Vercel 提供，這裡不重複設定）。
 *
 * CSP 說明：
 * - 網站不載入任何外部資源（字型由 next/font 自行託管），所以 default-src 只允許本站。
 * - script-src 需要 'unsafe-inline'：Next.js App Router 會輸出 inline script 傳遞頁面資料，
 *   深色主題切換也是 inline script；改用 nonce 會讓所有頁面變成動態渲染，對展示站不划算。
 *   開發模式另外需要 'unsafe-eval'（React Fast Refresh）。
 * - frame-ancestors 'none' 防止被別的網站嵌入（點擊劫持）；form-action 'self' 限制表單
 *   （含 Server Actions）只能送回本站。
 * - Vercel 預覽部署的意見回饋工具列會被擋下，不影響網站本身。
 */
const isDev = process.env.NODE_ENV === 'development';

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
