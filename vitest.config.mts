import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('./', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@/': root,
      // server-only 在非 React Server 環境 import 會直接丟錯；測試裡換成空模組
      'server-only': fileURLToPath(new URL('./test/stubs/server-only.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    // npm run test:coverage：只統計單元測試負責的伺服器端與純邏輯（lib/ 與 proxy.ts）；
    // 畫面元件由 Playwright 端對端測試涵蓋，不列入這裡的覆蓋率。
    coverage: {
      provider: 'v8',
      include: ['lib/**/*.ts', 'proxy.ts'],
      exclude: ['lib/stores/**', 'lib/session.ts'],
      reporter: ['text-summary', 'html'],
    },
  },
});
