import { expect, test } from '@playwright/test';

test.describe('登入保護', () => {
  test('未登入開啟我的訂單會導向登入頁並帶 next', async ({ page }) => {
    await page.goto('/orders');
    await expect(page).toHaveURL('/login?next=%2Forders');
    await expect(page.getByText('訂票與查看訂單需要先登入會員。')).toBeVisible();
  });

  test('訪客不會在受保護頁與登入頁之間循環', async ({ page }) => {
    await page.goto('/login?next=%2Forders');
    await page.getByRole('button', { name: '以訪客身分瀏覽' }).click();
    await expect(page).toHaveURL('/');
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/login\?next=%2Forders/);
  });

  test('登入後不會被導向外部網站（open redirect）', async ({ page }) => {
    await page.goto('/login?next=' + encodeURIComponent('/\\evil.example'));
    await page.getByLabel('電子郵件').fill('rider@example.com');
    await page.getByLabel('密碼').fill('password123');
    await page.getByRole('button', { name: '登入', exact: true }).click();
    await expect(page).toHaveURL('/');
  });

  test('登入表單驗證', async ({ page }) => {
    await page.goto('/login');
    const form = page.locator('form'); // Next 的 route announcer 也是 role=alert，需限定在表單內
    await page.getByLabel('電子郵件').fill('not-an-email');
    await page.getByRole('button', { name: '登入', exact: true }).click();
    await expect(form.getByRole('alert')).toHaveText('請輸入有效的電子郵件');
    await page.getByLabel('電子郵件').fill('a@b.co');
    await page.getByLabel('密碼').fill('short');
    await page.getByRole('button', { name: '登入', exact: true }).click();
    await expect(form.getByRole('alert')).toHaveText('密碼至少需要 8 個字元');
  });
});

test.describe('其他頁面', () => {
  test('深色模式切換後重新整理仍保留', async ({ page }) => {
    await page.goto('/');
    const html = page.locator('html');
    await expect(html).not.toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: '切換為深色模式' }).first().click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('button', { name: '切換為亮色模式' }).first()).toBeVisible();
  });

  test('車站頁顯示兩個方向的發車看板', async ({ page }) => {
    await page.goto('/stations/1000');
    await expect(page.getByRole('heading', { name: /臺北/ }).first()).toBeVisible();
    // 桌面版兩個方向並排，各是一張表格；方向分頁只在窄螢幕出現
    const board = page.getByRole('region', { name: /即將發車/ });
    await expect(board.getByRole('table', { name: /^(往|順行|逆行)/ })).toHaveCount(2);
    await expect(board.getByRole('button', { name: /^(往|順行|逆行)/ })).toHaveCount(0);
  });

  test('車站頁可以切換車站', async ({ page }) => {
    await page.goto('/stations/1000');
    await expect(page.getByRole('heading', { level: 1, name: '臺北' })).toBeVisible();
    await page.getByRole('button', { name: '切換車站：臺北' }).click();
    const dialog = page.getByRole('dialog', { name: '選擇切換車站' });
    await dialog.getByLabel('搜尋車站').fill('花蓮');
    await dialog.getByRole('button', { name: /^花蓮/ }).click();
    await expect(page).toHaveURL('/stations/7000');
    await expect(page.getByRole('heading', { level: 1, name: '花蓮' })).toBeVisible();
  });

  test('幫助中心全文搜尋', async ({ page }) => {
    await page.goto('/help');
    await page.getByRole('searchbox').fill('退票');
    await expect(page.getByRole('heading', { name: '「退票」的搜尋結果' })).toBeVisible();
    await expect(page.getByRole('region', { name: '常見問題' }).locator('summary').first()).toBeVisible();
  });

  test('網址不存在時回傳 404', async ({ page }) => {
    const res = await page.goto('/no-such-page');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: '這個月台沒有列車' })).toBeVisible();
  });

  test('無效車次顯示找不到頁面且不被搜尋引擎收錄', async ({ page }) => {
    // (site)/loading.tsx 讓頁面先串流，notFound() 時狀態碼已送出 200（Next.js 的既定行為），
    // Next 會改加 noindex；這裡驗證畫面與 noindex，而不是狀態碼。
    await page.goto('/trains/abc');
    await expect(page.getByRole('heading', { name: '這個月台沒有列車' })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  });
});

test.describe('安全標頭', () => {
  test('回應帶有 CSP 等安全標頭', async ({ request }) => {
    const res = await request.get('/');
    const h = res.headers();
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(h['content-security-policy']).toContain("default-src 'self'");
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(h['permissions-policy']).toContain('camera=()');
    expect(h['x-powered-by']).toBeUndefined();
  });

  test('主要頁面沒有被 CSP 擋下的資源', async ({ page }) => {
    const violations: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text())) violations.push(msg.text());
    });
    for (const path of ['/', '/search?from=1000&to=4400', '/stations/1000', '/help', '/login']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
    }
    expect(violations).toEqual([]);
  });
});

test.describe('第一次來的訪客', () => {
  test('用示範帳號一鍵登入後回到原本要去的頁面', async ({ page }) => {
    await page.goto('/orders');
    await page.getByRole('button', { name: '用示範帳號登入' }).click();
    await expect(page).toHaveURL('/orders');
    await expect(page.getByRole('heading', { name: '我的訂單' })).toBeVisible();
  });

  test('頁尾可以到「關於這個作品」並找到原始碼連結', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('link', { name: '關於這個作品' }).click();
    await expect(page).toHaveURL('/about');
    await expect(page.getByRole('heading', { level: 1, name: '關於這個作品' })).toBeVisible();
    await expect(page.getByRole('link', { name: '在 GitHub 看原始碼' })).toHaveAttribute('href', /github\.com\/s0912758806p\/Trainstation-time-table-system$/);
  });

  test('有網站圖示與分享預覽圖', async ({ page, request }) => {
    await page.goto('/');
    const og = await page.locator('meta[property="og:image"]').first().getAttribute('content');
    expect(og).toMatch(/\/opengraph-image\.png/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    const icon = await page.locator('link[rel="icon"]').first().getAttribute('href');
    expect(icon).toBeTruthy();
    for (const path of [new URL(og!).pathname, icon!]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
    }
  });
});
