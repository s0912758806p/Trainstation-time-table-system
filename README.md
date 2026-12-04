# 台鐵時刻（Trainstation Time Table System）

[![CI](https://img.shields.io/github/actions/workflow/status/s0912758806p/Trainstation-time-table-system/dev-to-release.yml?branch=dev&label=CI)](https://github.com/s0912758806p/Trainstation-time-table-system/actions/workflows/dev-to-release.yml)
[![每日檢查](https://img.shields.io/github/actions/workflow/status/s0912758806p/Trainstation-time-table-system/daily-check.yml?label=%E6%AF%8F%E6%97%A5%E6%AA%A2%E6%9F%A5)](docs/daily-check.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

這是一個查詢火車時刻、模擬線上訂票的網站。你可以查班次、比較車種和票價、看每一站的停靠時間，也可以體驗訂票、付款、退票的流程。電腦和手機都能用，也有深色模式。

**網站入口：** [https://trainstation-time-table-gr925.vercel.app](https://trainstation-time-table-gr925.vercel.app)

> [!IMPORTANT]
> **使用前請先閱讀**
> - 這是個人作品集專案，**不是官方訂票系統**，與臺灣鐵路公司（臺鐵）及交通部沒有任何關係，也未獲其授權或背書。
> - **不會產生真的車票，也不會真的收費。** 訂票、付款、退票都是模擬流程。
> - **時刻表來自臺鐵開放資料，但不保證即時正確**：開放資料拿不到時會改用模擬資料，看板沒有即時誤點，票價是估算。請不要拿來安排真實行程，要搭車請以臺鐵官方網站或車站公告為準。
> - **請不要輸入真實密碼或個人資料。** 登入是模擬的，任何電子郵件和密碼都能登入，建議用 `name@example.com` 這類範例信箱。

## 30 秒看懂這個專案

> 給第一次來的訪客、面試官與開發者。網站上的 **[關於這個作品](https://trainstation-time-table-gr925.vercel.app/about)** 頁有一樣的導覽。

- **兩分鐘體驗**：[查詢臺北 → 高雄](https://trainstation-time-table-gr925.vercel.app/search?from=1000&to=4400) → 打開一班車次 → 在登入頁按「**用示範帳號登入**」→ 訂票、付款、退票（全部是模擬流程）。
- **真實時刻、不需金鑰**：伺服器端讀取臺鐵開放資料的每日時刻表與車站資料，票價依官方里程與擬合的分段費率估算（與官方票價誤差中位數約 0.3%）；也支援交通部 TDX。外部資料拿不到時自動改用可重現的模擬資料。
- **Next.js 16 App Router**：Server Components 取資料、Server Actions 處理登入、proxy 保護訂票與訂單頁。
- **測試與 CI/CD**：Vitest 單元測試、Playwright 端對端測試（桌機與手機）、README 同步測試；CI 全部通過才自動合併，每天自動檢查正式站。
- **資安**：CSP 等安全標頭、防止登入後被導向外站、外部 API 參數檢查、Actions 鎖定版本、Dependabot。
- **品質**：Lighthouse 手機效能 95 以上、桌機 100，無障礙、最佳做法、SEO 都是 100（2026-12-03 量測，見「[品質指標](#品質指標)」）。

技術細節請看下方的「[給開發者](#給開發者)」，架構圖與技術決策（為什麼這樣做、放棄了什麼）在 [docs/architecture.md](docs/architecture.md)。

## 網站畫面

以下畫面的車次、時刻與停靠站都是臺鐵開放資料的真實資料（2026-12-03 截圖，時間固定在當天的隔天 08:30）；票價依里程估算，座位與訂單是模擬的。登入使用示範帳號，沒有任何真實個人資料。

| 首頁：查詢班次與即將發車 | 查詢結果 |
|---|---|
| ![首頁，一列查詢表單下方是臺北站的翻牌發車看板](docs/screenshots/home.png) | ![臺北到高雄的查詢結果，一班一列，篩選列在上方](docs/screenshots/search.png) |

| 車次詳情：停靠站與票價 | 車站資訊：發車看板、轉乘、設施 |
|---|---|
| ![臺北到高雄一班自強號的停靠站時間軸與各票種票價](docs/screenshots/train.png) | ![臺北站頁面，兩個方向並排的翻牌看板與轉乘資訊](docs/screenshots/station.png) |

| 填寫訂票資料 | 訂位成功 |
|---|---|
| ![訂票頁，選擇乘客票種、座位偏好與聯絡人](docs/screenshots/booking.png) | ![訂位成功頁，顯示訂單編號與應付金額](docs/screenshots/booking-done.png) |

| 我的訂單 | 會員登入 |
|---|---|
| ![訂單列表依狀態分頁，右側為訂單詳情](docs/screenshots/orders.png) | ![登入頁，可用示範帳號一鍵登入、登入、註冊或以訪客身分瀏覽](docs/screenshots/login.png) |

| 關於這個作品：快速體驗與技術亮點 | 分享預覽圖（貼連結到 LINE、LinkedIn 時顯示） |
|---|---|
| ![關於這個作品頁，有快速體驗步驟與技術亮點](docs/screenshots/about.png) | ![分享預覽圖：台鐵時刻標誌、標語與首頁畫面](app/opengraph-image.png) |

| 深色模式 | 幫助中心 |
|---|---|
| ![深色模式下的查詢結果](docs/screenshots/search-dark.png) | ![幫助中心，常見問題分類與搜尋](docs/screenshots/help.png) |

| 手機版首頁 | 手機版查詢結果 | 手機版車次詳情 |
|---|---|---|
| <img src="docs/screenshots/mobile-home.png" alt="手機版首頁，下方有分頁列" width="260"> | <img src="docs/screenshots/mobile-search.png" alt="手機版查詢結果" width="260"> | <img src="docs/screenshots/mobile-train.png" alt="手機版車次詳情" width="260"> |

## 你可以做什麼

- **查時刻**
  - 輸入出發站和抵達站查詢；也可以直接輸入車次號碼。
  - 可選日期（今天起 28 天內）和出發時間。
  - 結果一班一列（車次、出發、抵達、行車時間、票價、座位一眼看完），可依車種、出發時段、服務篩選，也可依出發時間、行車時間或票價排序。
- **看車次詳情**：每一站的到站和開車時間，你搭乘的區間會特別標示，並列出全票、孩童票、敬老票、愛心票的票價。
- **訂票（模擬）**：選擇乘客人數與票種（每筆最多 6 位）、座位偏好（不指定、靠窗、靠走道）和取票聯絡人。
- **管理訂單（模擬）**：付款、取消、退票、列印車票，也可以用訂單編號、車次或車站搜尋訂單。
- **翻牌發車看板**：首頁與車站頁的「即將發車」看板像機場一樣，每分鐘自動更新，只有變動的字會翻牌；顯示倒數分鐘，3 分鐘內的班次以綠色標示。可以按「暫停更新」，系統設定「減少動態效果」時不播放翻牌動畫、只換字。
- **車站資訊**：用「切換車站」搜尋或依北部、中部、南部、東部挑選車站，查看兩個方向的即將發車班次、轉乘交通和站內設施。
- **常用路線與最近查詢**：在查詢結果按「加入常用」收藏路線，首頁查詢列下方的常用路線可一鍵再次查詢；查詢結果頁的表單下方列出最近查詢。
- **幫助中心**：常見問題分類，並可用關鍵字搜尋問題和答案。
- **深色模式與手機版**：右上角的月亮／太陽圖示可切換深色模式；手機上會出現底部分頁列。

## 怎麼使用

### 1. 查詢班次
1. 在首頁點「出發站」和「抵達站」，可以輸入中文或英文站名搜尋，例如「台中」或「Hualien」。
2. 選擇日期（可點「今天」、「明天」、「週六」快速選擇）和出發時間。
3. 按「查詢班次」。
4. 想查特定車次，切換到「依車次」，輸入車次號碼即可。

### 2. 查看停靠站
在查詢結果點車次號碼（停靠站與詳情），就能看到這班車每一站的時間和票價。

### 3. 訂票
1. 在查詢結果點「訂票」，或在車次詳情點「訂這班」。
2. 如果還沒登入，網站會先帶你到登入頁。按「**用示範帳號登入**」最快，不用想帳密；登入後會自動回到原本的訂票頁。
3. 用「＋」「－」選擇各票種人數，選擇座位偏好，確認聯絡人資料後按「確認訂票」。
4. 訂位成功後，請在 **30 分鐘內**按「立即付款（模擬）」，超過時間訂單會自動取消。

> 區間車、區間快車是自由座，不需要訂位，所以不會出現「訂票」按鈕。

### 4. 管理訂單
到「我的訂單」可以依狀態查看訂單：

| 狀態 | 意思 | 可以做的事 |
|---|---|---|
| 待付款 | 已訂位，還沒付款 | 付款、取消訂單 |
| 已付款 | 已完成付款 | 列印車票、退票 |
| 已完成 | 乘車日期已過 | 查看 |
| 已退款 | 已退票 | 查看 |
| 已取消 | 已取消或超過付款期限 | 查看 |

## 常見問題

**這個網站的時刻表是真的嗎？**
是臺鐵開放資料的每日時刻表（今天起約兩個月），車次、停靠站與時間都是真實的。但有幾點和官方不同：票價是依里程估算（通常和官方差幾元以內）、座位是模擬的、看板只有表定時間沒有即時誤點；開放資料暫時拿不到或查詢的日期還沒公布時，會改用模擬資料。網頁最下方會標示資料來源。

**訂票會扣款嗎？會拿到車票嗎？**
不會。付款和車票都是模擬的，不會產生任何真實交易或車票。

**為什麼訂票要登入？訪客可以做什麼？**
訂票和查看訂單需要登入會員；訪客可以查時刻、看車站資訊和幫助中心。登入是模擬的，任何電子郵件和密碼都能登入。

**我的訂單存在哪裡？**
只存在你目前使用的瀏覽器裡。換一台裝置、換瀏覽器、使用無痕視窗或清除瀏覽資料後，訂單就不會出現。第一次使用時，「我的訂單」會先放幾筆示範訂單。

**看板多久更新一次？為什麼寫「表定」？**
看板每分鐘自動更新一次（對齊整分鐘），只有變動的字會翻牌；分頁切到背景時暫停，回到畫面時立刻更新。沒有設定 TDX 金鑰時，資料來自臺鐵開放資料的每日時刻表，只有表定時間，沒有即時誤點與月台，所以標示「表定」；設定 TDX 金鑰後會顯示誤點。想讓畫面停住可以按「暫停更新」；系統開啟「減少動態效果」時不播放翻牌動畫。

**網站顯示的是哪裡的時間？**
一律是臺灣時間。

**網站目前正常嗎？**
每天早上會自動檢查一次主要頁面，結果記錄在[每日檢查紀錄](docs/daily-check.md)。

## 隱私與安全

- **伺服器不會儲存你輸入的資料。** 訂單、常用路線、最近查詢都只存在你的瀏覽器。
- **密碼不會被傳送或保存。** 登入時輸入的密碼只用來檢查長度，不會離開你的瀏覽器。即便如此，仍請不要輸入你在其他網站使用的密碼。
- **登入狀態**只保存姓名和電子郵件，放在只有本網站能讀取的 cookie 中，並不是真正的帳號。
- **登入後只會回到本網站的頁面**，不會被帶到其他網站。
- **網站不會被其他網站嵌入**，也不會載入任何外部的程式或追蹤工具，不會要求使用相機、麥克風或定位。

## 回報問題

- **一般問題或建議**：請到 [GitHub Issues](https://github.com/s0912758806p/Trainstation-time-table-system/issues) 留言。
- **安全漏洞**：請不要公開發表。請使用 [私下回報漏洞](https://github.com/s0912758806p/Trainstation-time-table-system/security/advisories/new)，只有你和專案維護者看得到內容。

## 給開發者

以下內容給想在自己電腦上執行或修改這個專案的人。
架構圖、資料流程與技術決策（含取捨）請看 [docs/architecture.md](docs/architecture.md)。

### 技術架構

- **網站框架**：Next.js 16（App Router、Server Components、Server Actions、`proxy.ts` 路由保護）、React 19、TypeScript（strict）
- **樣式**：Tailwind CSS 4，設計 token 以 CSS 變數定義在 `app/globals.css`
- **元件**：Radix UI（Dialog、Popover）
- **資料**：臺鐵開放資料（預設，不需金鑰）或交通部 TDX API（設定金鑰時），只在伺服器端讀取；拿不到時使用模擬資料
- **測試**：Vitest（單元測試）、Playwright（端對端測試）
- **部署**：Vercel

### 在自己電腦上執行

需要 Node.js 20.9+。

```bash
npm install
cp .env.example .env.local   # 選用：填入 TDX 金鑰，或設 USE_MOCK=true 離線開發
npm run dev                  # 開啟 http://localhost:3000
```

其他指令：`npm run build`、`npm start`、`npm run lint`、`npm run typecheck`、`npm test`、`npm run test:watch`、`npm run test:coverage`、`npm run test:e2e`、`npm run screenshots`、`npm run daily-check`（檢查正式站並更新 `docs/daily-check.md`）。

### 環境變數

| 變數 | 使用位置 | 用途 |
|---|---|---|
| `TDX_CLIENT_ID` / `TDX_CLIENT_SECRET` | 僅伺服器端 | 選用。TDX OAuth 金鑰；設定後改用 TDX（含官方票價與即時看板），留空時使用臺鐵開放資料。**不可加上 `NEXT_PUBLIC_` 前綴**，否則金鑰會被打包進前端。 |
| `USE_MOCK` | 僅伺服器端 | 設為 `true` 時不連任何外部服務，只用模擬資料（端對端測試、離線截圖與離線開發用）。 |

- **不設定任何變數也能用**：預設讀取臺鐵開放資料，不需要申請金鑰（正式站目前就是這樣）。
- **TDX 金鑰**：基礎會員免費，但每月額度很小（見 [TDX 收費說明](https://tdx.transportdata.tw/pricing)）；部署到 Vercel 時，在專案設定的 Environment Variables 填入。
- **不要提交金鑰**：除了 `.env.example`，所有 `.env*` 檔都已被 git 忽略。
- **標示來源**：頁尾依目前的資料來源標示「國營臺灣鐵路股份有限公司開放資料」或「交通部 TDX 運輸資料流通服務」，以符合各自的使用規範（臺鐵開放資料要求註明出處）。
- **`vercel.json`**：固定使用 Next.js 框架，避免 Vercel 後台舊的 Vite 設定影響建置。

### 資料來源與備援

```
Server Components / Server Actions
        │
   lib/data/index.ts（dataProvider()）
        ├─ USE_MOCK=true ─────────────▶ lib/mock（決定性的模擬時刻表）
        ├─ 有設定 TDX 金鑰 ───────────▶ lib/tdx（token 快取＋查詢，快取 30 秒～1 天）─┐
        └─ 其餘（預設）───────────────▶ lib/tra（臺鐵開放資料，快取 1 小時～7 天）──┤ 失敗或缺資料
                                                                                  ▼
                                                                              lib/mock
```

- **拿不到的資料一律改用模擬資料**，頁面不會因為外部服務而壞掉。每個資料函式都回傳 `{ data, source }`（`'tra'`、`'tdx'` 或 `'mock'`）。
  - **整筆改用模擬**（`source: 'mock'`，並記錄 `[data] … 改用模擬資料`）：下載失敗、回傳錯誤、空清單或格式不符，或查無該車次、行程、車站（例如查詢的日期臺鐵還沒公布）。
  - **只補缺的欄位**（`source` 不變）：票價查不到時依模擬路網里程估算；座位狀態一律用模擬值（兩個來源都沒有可用的座位資料；TDX v3 雖有 `AvailableSeatStatus` 端點，本專案目前沒有呼叫）。
- **臺鐵開放資料**（`lib/tra`，不需金鑰）：
  - **時刻表**：每天一個約 2MB 的 JSON，涵蓋今天起約兩個月。下載網址是隨機代碼，先讀[清單頁](https://ods.railway.gov.tw/tra-ods-web/ods/download/dataResource/railway_schedule/JSON/list)用檔名（`yyyyMMdd.json`）找出網址，且只接受 `ods.railway.gov.tw` 本站的下載路徑。原檔超過 Next.js 單筆 2MB 的快取上限，所以用 `unstable_cache` 快取精簡後的結果（1 小時）。車種依《鐵路時刻表資料集開發說明文件》V1.6 的 CarClass 代碼表對應。
  - **車站**：車站基本資料集，只列出今天有列車停靠的車站（排除調車場、基地與「臺北-環島」這類站）。資料集沒有車站等級，已知的站沿用模擬路網的等級。
  - **票價**：官方票價資料集約 170MB，不適合在查詢時下載。改用「鐵路里程」資料集算出兩站間的最短營業里程（Dijkstra），再套用從官方票價離線擬合的分段費率（`lib/tra/fare.ts`）。2026-12-03 對全部 57,841 組起訖站驗證：與官方成人票價的誤差中位數 0.2～0.4%，九成在 2.5% 以內；網站上仍標示為估算，官方調整票價後要重新擬合。
  - **看板**：開放資料沒有即時動態，看板依今天的時刻表列出表定時間，標示「表定時刻」，只顯示時間、車次、車種、開往與倒數，不顯示月台與誤點（TDX 或模擬資料時，誤點列的倒數欄改顯示「晚 N 分」，看板夠寬時多一欄月台）。
- **TDX 端點**（設定金鑰時才使用）集中在 `lib/tdx/client.ts`（`TDX_PATHS`）。路徑與回應欄位已對照 TDX 官方 Swagger（基礎服務「公共運輸-軌道 v3」，2026-12-03 查核）；v3 沒有「指定日期＋車次」的路徑，所以查單一車次是用當日時刻表加 OData `$filter`。票價依 ODFare 的車種代碼（`TrainType`）取成人一般票，查不到該車種時才用推估。**尚未用正式金鑰實際呼叫過**，取得金鑰後請先在本機確認頁尾顯示 TDX 來源。
- **模擬時刻表是決定性的**：同一個車次永遠是同樣的車種與停靠站；座位狀態與誤點依「車次＋日期」產生。
- **瀏覽器儲存**：訂單、最近查詢、常用路線、已讀公告存在 `localStorage`（`lib/stores`）。
- **登入狀態**：`ts_session` cookie，由 `app/actions/session.ts` 的 Server Actions 設定。

### 安全設計

- **金鑰只在伺服器端**：`lib/tdx/client.ts` 與 `lib/tra/client.ts` 匯入 `server-only`，金鑰與外部資料請求都不會出現在瀏覽器。CI 不需要任何 secret：單元測試以替身取代網路，端對端測試使用 `USE_MOCK=true`。
- **安全標頭**（`next.config.ts`）：所有回應都帶 Content-Security-Policy（只允許本站資源、`frame-ancestors 'none'`、`form-action 'self'`、`object-src 'none'`）、`X-Frame-Options: DENY`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`、`Permissions-Policy`（關閉相機、麥克風、定位等）與 `Cross-Origin-Opener-Policy`；HSTS 由 Vercel 提供。CSP 的 `script-src` 保留 `'unsafe-inline'`，因為 Next.js 會輸出 inline script，改用 nonce 會讓所有頁面變成動態渲染。端對端測試會檢查這些標頭。
- **外部 API 參數檢查**：TDX 的車站（4 位數字）、車次（1–4 位數字）、日期（YYYY-MM-DD）格式不符時不會呼叫 TDX，直接改用模擬資料，避免網址參數（例如 `../`）改寫 API 路徑。臺鐵開放資料只用格式檢查過的日期組檔名，且只跟隨 `ods.railway.gov.tw` 本站的下載連結，清單頁被竄改也不會連到其他網站。看板 API `/api/board/[id]` 只接受 4 位數字的車站代碼，其他一律回 400，不會呼叫資料層。
- **Session cookie**：`ts_session` 設定 `HttpOnly`、`SameSite=Lax`，正式環境加上 `Secure`；內容只有顯示名稱、電子郵件與訪客旗標，不是憑證。
- **路由保護**：`proxy.ts` 會把沒有會員身分的訪客，從 `/booking`、`/orders`、`/account` 導向登入頁。
- **防止開放式重新導向**：登入後的 `?next=` 只接受本站路徑（`lib/safeNext.ts`），會擋下外部網址、`//host`、`/\host` 與控制字元；單元測試與端對端測試都有涵蓋。
- **CI 權限**：workflow 只用內建的 `GITHUB_TOKEN`，每個 job 只給需要的最小權限，沒有個人存取權杖；repo 的 workflow 預設權限為唯讀。第三方 action 一律鎖定到 commit SHA（後面註明版本），避免標籤被移動時執行到被竄改的程式碼。
- **套件更新**：`.github/dependabot.yml` 每週一檢查 npm 套件與 GitHub Actions 的新版本並開 PR 到 `dev`；repo 已開啟 Dependabot 弱點警示、secret scanning、push protection 與私下回報漏洞（說明見 `SECURITY.md`）。

### 測試

```bash
npm test             # 單元測試（Vitest），跑一次
npm run test:watch   # 檔案變更時自動重跑
npm run test:coverage  # 單元測試覆蓋率（lib/ 與 proxy.ts），HTML 報告在 coverage/
```

單元測試放在 `test/`，不需要金鑰、網路或瀏覽器：

- **資料來源與備援**（`test/data-fallback.test.ts`）：來源選擇（模擬 → TDX → 臺鐵開放資料）；TDX 或臺鐵資料失敗、空清單、格式錯誤、查無車次、日期未公布時改用模擬資料；缺票價時以里程估算；表定看板與車站清單。
- **臺鐵開放資料**（`test/tra.test.ts`）：清單頁連結解析（拒絕外站連結與不合格日期）、CarClass 車種對應、跨午夜時刻、表定看板、轉乘站最短里程、票價估算對照官方票價。
- **TDX 用戶端與轉換**：token 快取、`USE_MOCK`、HTTP 錯誤、路徑參數檢查、OData `$filter`、跨午夜時刻表、依車種代碼挑票價。
- **模擬時刻表**：結果固定、查詢排序、票價、看板方向（PR #5 的回歸測試）。
- **翻牌看板**（`test/flap.test.ts`、`test/live-board.test.ts`、`test/board-api.test.ts`）：逐字比對只標記變動的格子、倒數文字、誤點的車在預計開車前不會消失、跨午夜的分鐘數；輪詢對齊整分鐘、背景時跳過、回到前景只補抓一次、失敗保留舊資料；看板 API 拒絕不合格的車站代碼、查無車站回 404、回傳快取標頭。
- **日期工具**：例如快速日期「週六」不會和「明天」重複。
- **訂單**：訂單編號順序、30 分鐘付款期限、逾時取消、退票與取消、瀏覽器無法儲存時的處理。
- **登入**：`proxy.ts` 路由保護、session 解析、登入後重新導向的安全檢查。
- **文件同步**（`test/docs-freshness.test.ts`）：本 README 寫到的指令、環境變數、Node 版本、workflow 清單，必須和 `package.json`、`.env.example`、程式碼及 `.github/workflows/` 一致；幫助中心「看板多久更新」的答案必須寫每分鐘更新。沒同步更新，測試就會失敗。

#### 端對端測試（Playwright）

```bash
npx playwright install chromium   # 第一次執行前安裝瀏覽器
npm run test:e2e                  # 先建置，再以 USE_MOCK=true 在 :3100 啟動並用 Chromium 測試
```

測試放在 `e2e/`，以臺灣時區對正式建置操作真實瀏覽器：

- **查詢**（`e2e/search.spec.ts`）：車站選擇（「台」可找到「臺」）、交換起訖站、起訖站相同的錯誤、快速日期、依車次查詢、查詢結果一班一列（列數等於「共 N 班」）、上方篩選列、查詢結果 → 車次詳情。
- **翻牌看板**（`e2e/board.spec.ts`）：固定瀏覽器時間並攔截 `/api/board/[id]`，確認只翻變動的格子、減少動態時沒有動畫、暫停後不再輪詢、某方向沒有班次時的提示、螢幕閱讀器讀到完整的時間與站名、更新失敗時保留舊看板並顯示提示、伺服器改回模擬資料時不換上模擬班次、標題依資料來源標示、跨日後車次連結用新的日期、360px 手機上五個字的站名不被裁切。
- **訂票**（`e2e/booking.spec.ts`）：未登入 → 登入 → 回到訂票頁 → 加一位乘客 → 訂票 → 付款 → 我的訂單（重新整理後仍在）→ 退票；另測表單驗證與取消待付款訂單。
- **其他頁面**（`e2e/site.spec.ts`）：路由保護、訪客不會被來回導向、登入後不會被導向外部網站、登入表單驗證、深色模式重新整理後保留、車站看板（桌面兩個方向並排）、切換車站、幫助中心搜尋、404 頁面。
- **手機版**（`e2e/layout.mobile.spec.ts`，Pixel 7）：主要頁面沒有水平捲動，車站看板用分頁切換方向，底部分頁列可切換頁面。

**無效車次頁的狀態碼是 200**：`/trains/<無效車次>` 會顯示 404 畫面並加上 `noindex`，但因為 `(site)/loading.tsx` 會先開始串流，狀態碼已送出 200。這是 Next.js 的既定行為，測試會檢查畫面與 `noindex`。

**CI 失敗時**：到該次執行下載 `playwright-report` 報告查看。

#### 重新產生截圖

```bash
npm run screenshots              # 先建置，再輸出 docs/screenshots/*.png、分享預覽圖與 iOS 主畫面圖示（需要網路）
npm run screenshots -- --mock    # 只用模擬資料：離線也能跑，每次結果相同
npm run screenshots -- --no-build
```

`scripts/screenshots.mjs` 會：

- 啟動正式建置，預設讀取臺鐵開放資料（即使本機設了 TDX 金鑰也不使用）；加 `--mock` 時改用 `USE_MOCK=true`。
- 用 `scripts/fake-clock.mjs`（只在截圖時載入）把時間固定在隔天 08:30（臺灣時間），讓看板排滿班次。
- 車次頁與訂票流程用的車次，取三天後臺北→高雄查詢結果中第一班可以訂票的列車；真實資料每天不同，所以每次截圖的車次可能不一樣。
- 伺服器只要有任何頁面記錄「改用模擬資料」（例如臺鐵開放資料暫時拿不到），腳本就以失敗結束，避免把模擬資料當成真實資料截圖。
- 擷取桌面版、深色模式與手機版畫面。
- 按「用示範帳號登入」（`demo@example.com`／示範旅客），截圖中不會出現真實個資。
- 最後用剛拍好的首頁截圖產生 `app/opengraph-image.png`（1200×630 分享預覽圖，頁尾標示資料來源），並把 `app/icon.svg` 轉成 `app/apple-icon.png`；這一步只讀本機檔案。分享預覽圖更新後，GitHub 儲存庫設定裡手動上傳的 Social preview 也要重新上傳。

### 品質指標

> 量測快照（2026-12-03，本機正式建置、`USE_MOCK=true`、Lighthouse 12 預設的手機模擬節流）。數字會隨程式變動，請以重新量測為準。

| 頁面 | 手機：效能／無障礙／最佳做法／SEO | 桌機：效能／無障礙／最佳做法／SEO |
|---|---|---|
| 首頁 `/` | 96／100／100／100 | 100／100／100／100 |
| 查詢結果 `/search` | 95／100／100／100 | 100／100／100／100 |
| 車次詳情 `/trains/101` | 96／100／100／100 | 100／100／100／100 |
| 關於這個作品 `/about` | 96／100／100／100 | 100／100／100／100 |

單元測試覆蓋率（`npm run test:coverage`，同日快照，範圍是 `lib/` 與 `proxy.ts`）：陳述式 94%、分支 87%、函式 96%、行 94%。畫面元件由端對端測試涵蓋，不列入這個數字。

重新量測 Lighthouse：

```bash
npm run build && USE_MOCK=true npx next start -p 3200
npx lighthouse http://localhost:3200/ --view                    # 手機
npx lighthouse http://localhost:3200/ --preset=desktop --view   # 桌機
```

版本紀錄見 [CHANGELOG.md](CHANGELOG.md)。

### 分支與部署

```
功能分支 ──(Auto Pull Request)──▶ PR 到 dev ──(手動合併)──▶ dev
dev ──(Dev to Release：先跑 CI，通過才自動開 PR 並合併)──▶ release   → Vercel 預覽
release ──(手動開 PR 並合併)──▶ main                                  → Vercel 正式站
```

`.github/workflows/` 裡的 workflow：

| 檔案 | 何時執行 | 做什麼 |
|---|---|---|
| `ci.yml` | 推送到 `dev` 以外的任何分支、手動 | lint、型別檢查、`npm test`、`npm run build`、`npm run test:e2e`（使用模擬資料，不需要金鑰） |
| `auto-pull-request.yml` | 推送到功能分支 | 還沒有 PR 時，自動開 PR 到 `dev` |
| `dev-to-release.yml` | 推送到 `dev`、手動 | 先執行 `ci.yml`；通過後才開 `dev` → `release` 的 PR 並合併 |
| `daily-check.yml` | 每天臺灣時間 09:17（排程）、手動 | 檢查正式站主要頁面，把結果 commit 到 `dev` 的 `docs/daily-check.md`，再啟動 `dev-to-release.yml`（用當天日期跑完整 CI，通過才合併到 `release`） |

- **權杖**：所有 workflow 都用內建的 `GITHUB_TOKEN`。需要在 repo 的 Settings → Actions → General 開啟「Allow GitHub Actions to create and approve pull requests」。
- **release 不會重跑 CI**：用 `GITHUB_TOKEN` 完成的合併不會觸發 `push`，所以自動合併到 `release` 時不會再跑一次 CI。Vercel 透過自己的 GitHub app 部署，不受影響。
- **`ci.yml` 沒有 `pull_request` 觸發**：同一個 repo 的分支在推送時就已檢查，結果會顯示在 PR 上；機器人開的 PR 觸發的執行只會卡在等待核准。代價是 fork 來的 PR 不會自動跑 CI。
- **每日檢查**：commit 作者是 repo 擁有者的 GitHub noreply 信箱，合併到 `release`（預設分支）後會算進擁有者的貢獻紀錄。用 `GITHUB_TOKEN` 推送不會觸發 `dev-to-release.yml`，所以改用 workflow_dispatch 啟動它。正式站有頁面不是 200 時，紀錄照寫，但 workflow 會標示失敗。每天會多兩次 Vercel 預覽部署（`dev` 和 `release`），不會動到正式站（`main`）。
- **修改 `daily-check.yml` 要由人合併到 `release`**：實際觀察到，這個檔案只經由機器人（`GITHUB_TOKEN`）合併進 `release` 時，排程一次都沒有觸發；GitHub 只在有人推送到預設分支時重新註冊排程。修改這個檔案（包含 Dependabot 更新 action 版本）時，請讓合併到 `dev` 的 PR 標題帶上 `[skip-release]`，再自己合併 `dev` → `release` 的 PR。若哪天 `docs/daily-check.md` 停止更新，先檢查這一點。
- **跳過自動合併到 release**：在 `dev` 的 commit 訊息加上 `[skip-release]`。也可以手動執行 Actions → Dev to Release → Run workflow。

### 專案結構

```
app/
  (site)/            有頂部選單與手機分頁列的頁面
    page.tsx         首頁：一列查詢表單、常用路線、翻牌看板、下一趟行程
    search/          查詢結果（?from&to&date&after）
    trains/[no]/     車次詳情（?date&from&to）
    booking/         訂票表單；booking/done/[id] 訂位成功
    orders/          我的訂單
    stations/[id]/   車站資訊（切換車站、翻牌看板、轉乘、設施）
    help/            幫助中心
    about/           關於這個作品：快速體驗、技術亮點、原始碼連結
    account/         會員中心
  login/             登入／註冊／訪客
  actions/session.ts 模擬登入與登出（Server Actions）
  api/board/[id]/    車站看板資料（看板每分鐘輪詢）
  globals.css        設計 token（亮色／深色）與元件樣式
  icon.svg           網站圖示；apple-icon.png、opengraph-image.png 由 npm run screenshots 產生
components/          TopBar、SiteChrome、SearchForm、StationPicker、StationSwitcher、ResultsList、DepartureBoard、FlapText、BookingForm、OrdersView…
lib/
  data/              資料存取入口（臺鐵開放資料／TDX → 模擬資料備援）
  tra/               臺鐵開放資料用戶端、資料轉換、里程與票價估算
  tdx/               TDX 用戶端與資料轉換（設定金鑰時使用）
  mock/              模擬路網（車站、路線、班次樣板）與時刻表產生器
  stores/            以 localStorage 保存的瀏覽器端資料（訂單、偏好）
  safeNext.ts        登入後重新導向的本站路徑檢查
  board.ts           發車看板工具（方向標籤）
  flap.ts            翻牌看板的純函式（逐字比對、倒數、跨日）
  liveBoardCore.ts、useLiveBoard.ts  看板每分鐘輪詢（核心邏輯與 React hook）
  format.ts、trainTypes.ts、types.ts、faq.ts、notices.ts、stationInfo.ts、stationMeta.ts、stops.ts
proxy.ts             保護 /booking、/orders、/account
test/                Vitest 單元測試
e2e/                 Playwright 端對端測試
scripts/             截圖產生器、每日檢查
docs/screenshots/    本 README 使用的截圖
docs/architecture.md 架構圖與技術決策
docs/daily-check.md  每日檢查紀錄（由 workflow 自動更新）
SECURITY.md          安全政策與漏洞回報方式
CHANGELOG.md         版本紀錄
```

## 授權與聲明

- 本專案原始碼以 MIT 授權釋出，詳見 [LICENSE](./LICENSE)。
- MIT 授權只涵蓋本專案的原始碼。鐵路、車站名稱及任何官方標誌，皆屬於各自的權利人。
- 時刻與車站資料來自[國營臺灣鐵路股份有限公司開放資料](https://ods.railway.gov.tw/tra-ods-web/ods)，依其「政府網站資料開放宣告」免費使用並註明出處；本網站不代表臺鐵建議、認可或贊同。
- 使用 TDX 資料時，須遵守 TDX 的資料使用規範。

## 作者

Gorman
