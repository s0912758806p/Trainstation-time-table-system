# 架構與技術決策

這份文件說明「台鐵時刻」怎麼組成、資料怎麼流動，以及幾個關鍵決定**為什麼這樣做、放棄了什麼**。
想先看功能與畫面，請回到 [README](../README.md)；想直接體驗，請到網站的 [關於這個作品](https://trainstation-time-table-gr925.vercel.app/about)。

> 這是活文件：改了架構或推翻某個決定時，請同步更新這裡（推翻的決定保留原文，在該段開頭註明被哪個 PR 推翻、日期）。

## 系統架構

```mermaid
flowchart LR
  subgraph Browser["瀏覽器"]
    UI["Client Components<br/>查詢表單、訂票表單、訂單"]
    LS[("localStorage<br/>訂單、偏好、主題")]
    UI <--> LS
  end

  subgraph Vercel["Vercel（Next.js 16）"]
    Proxy["proxy.ts<br/>保護 /booking /orders /account"]
    RSC["Server Components<br/>頁面與資料讀取"]
    SA["Server Actions<br/>模擬登入／登出"]
    Data["lib/data<br/>dataProvider＋withFallback"]
    TRAc["lib/tra<br/>開放資料下載＋精簡快取<br/>里程最短路徑＋票價估算"]
    TDXc["lib/tdx<br/>token 快取＋參數檢查"]
    Mock["lib/mock<br/>可重現的模擬時刻表"]
    RSC --> Data
    Data -->|預設| TRAc
    Data -->|有 TDX 金鑰| TDXc
    Data -->|USE_MOCK／失敗／缺資料| Mock
  end

  TRA[("臺鐵開放資料<br/>ods.railway.gov.tw")]
  TDX[("交通部 TDX API")]
  UI -- 頁面請求 --> Proxy --> RSC
  UI -- 登入 --> SA -- ts_session cookie --> UI
  TRAc -- 時刻表清單→當日 JSON、車站、里程 --> TRA
  TDXc -- OAuth2 client_credentials --> TDX
```

- **伺服器只做讀取**：時刻、車站、票價、看板都在伺服器端取得並渲染；伺服器不寫入任何使用者資料。
- **使用者資料只在瀏覽器**：訂單與偏好存在 localStorage，透過 `useSyncExternalStore` 讓多個元件與分頁同步。
- **登入狀態**是一個 `HttpOnly` cookie，`proxy.ts` 依它決定能不能進入訂票與訂單頁。

### 一次查詢的流程

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant P as Next.js 頁面（Server Component）
  participant D as lib/data
  participant R as 臺鐵開放資料
  participant M as lib/mock

  B->>P: GET /search?from=1000&to=4400&date=…
  P->>P: 起訖站比對車站清單、日期格式檢查
  P->>D: searchTrips(from, to, date)
  alt 預設（沒有 TDX 金鑰、沒有 USE_MOCK）
    D->>R: 清單頁找出 yyyyMMdd.json → 下載當日時刻表（精簡後快取 1 小時）
    D->>R: 車站（快取 1 天）、里程（快取 7 天）
    alt 成功且有停靠這對起訖站的班次
      R-->>D: TrainInfos / 車站 / 里程
      D-->>P: { data, source: 'tra' }（票價＝最短營業里程 × 分段費率）
    else 下載失敗、日期未公布、格式不符、查無班次
      D->>M: mockSearch(...)
      D-->>P: { data, source: 'mock' }，並記錄警告
    end
  else 有 TDX 金鑰
    Note over D: 改呼叫 TDX 的 OD 時刻表與票價，失敗時一樣改用模擬資料
  else USE_MOCK=true
    D->>M: mockSearch(...)
    D-->>P: { data, source: 'mock' }
  end
  P-->>B: HTML（頁尾標示資料來源）
```

## 技術決策

每一項都寫「背景 → 決定 → 取捨」，這也是面試時最常被問的部分。

### 1. 從 Vite SPA 改成 Next.js App Router（2026-11）

- **背景**：舊版是 Vite 單頁應用。TDX 金鑰如果放在前端（`VITE_*` 變數）會被打包給所有人看到；開發時用的 API proxy 部署到 Vercel 後也不存在。
- **決定**：改用 Next.js 16 App Router。TDX 只在 Server Components 裡呼叫（`lib/tdx` 匯入 `server-only`，被前端引用會直接建置失敗），每個時刻表與車站都有真正的網址。
- **取捨**：多了伺服器端執行的成本與心智負擔（哪些是 Server／Client Component）；換來金鑰安全、伺服器端快取、可分享的網址，以及單一部署單位。

### 2. 「拿不到就用模擬資料」的資料層

- **背景**：外部資料（TDX 或臺鐵開放資料）可能限流、出錯、還沒公布該日期或回傳缺欄位的資料。展示網站不能因為外部服務而壞掉。
- **決定**：所有資料都經過 `lib/data` 的 `withFallback`。整筆拿不到（錯誤、空清單、格式不符、查無資料）就整筆改用模擬資料；只缺單一欄位（例如票價）就只補那個欄位。每個函式回傳 `{ data, source }`，頁尾依此標示資料來源。
- **取捨**：使用者可能看到模擬資料而不自知，所以頁尾一定標示來源；轉換函式要對每個欄位做防禦性檢查（`lib/tdx/mappers.ts`、`lib/tra/mappers.ts`）。

### 3. 可重現的模擬資料

> ⚠ 已被 README 截圖改用真實資料推翻：README 截圖預設改拍臺鐵開放資料，不再每次一致；`npm run screenshots -- --mock` 仍可拍出一致的模擬資料畫面。單元測試與 E2E 不受影響（2026-12-03）

- **背景**：模擬資料如果每次重新整理都不同，測試會不穩定、截圖也無法重現。
- **決定**：`lib/mock` 依真實路網里程與班次樣板產生時刻表；誤點、座位狀態用「車次＋日期」的雜湊值決定，不用 `Math.random`。
- **取捨**：資料看起來合理但不真實；換來單元測試、E2E 與 README 截圖每次都一致。

### 4. 訂單存在瀏覽器，不用資料庫

- **背景**：曾評估過接 Supabase。但登入是模擬的，如果把訂單存到雲端並以 email 區分，任何人輸入同一個 email 就能看到、取消別人的訂單。
- **決定**：訂單、常用路線、最近查詢都只存在 localStorage（`lib/stores`）。要接真正後端時，只需替換這個模組的實作。
- **取捨**：換裝置或清除瀏覽資料，訂單就不見了（README 的常見問題有說明）；換來伺服器不保存任何個資，也不需要管理資料庫的金鑰與費用。

### 5. 模擬登入：cookie 不簽章

- **背景**：展示網站需要「登入後才能訂票」的流程，但不該收集真實帳密。
- **決定**：任何 email 與 8 碼以上密碼都能登入；密碼只在瀏覽器檢查長度，不會送到伺服器。cookie 只記顯示名稱與 email，設定 `HttpOnly`、`SameSite=Lax`、正式環境 `Secure`。另外提供「用示範帳號登入」，讓第一次來的人不用想帳密。
- **取捨**：cookie 可以被偽造；但伺服器沒有任何資料，偽造了也拿不到別人的東西（`SECURITY.md` 把它列為不在範圍內）。

### 6. 不用 UI 元件庫與狀態管理庫：Tailwind CSS 4 ＋ Radix

- **背景**：舊版用 antd 與 Redux，樣式難以貼近設計稿，打包也大；狀態其實只有訂單與偏好幾項。
- **決定**：設計 token 寫成 CSS 變數（亮色／深色），用 Tailwind 組版；只有對話框、彈出層這類無障礙細節難做的元件才用 Radix。
- **取捨**：元件要自己寫；換來完全貼近設計、深色模式只換變數，也更容易控制鍵盤操作與螢幕閱讀器標籤。

### 7. CSP 保留 `'unsafe-inline'`

- **背景**：Next.js App Router 會輸出 inline script 傳遞頁面資料，深色模式也需要在第一次繪製前執行 inline script。
- **決定**：CSP 只允許本站資源、禁止被嵌入（`frame-ancestors 'none'`）、限制表單只能送回本站，但 `script-src` 保留 `'unsafe-inline'`。
- **取捨**：對 inline XSS 的防護有限；改用 nonce 會讓每一頁都變成動態渲染、失去靜態快取，對展示站不划算。React 本身會跳脫輸出，網站也沒有把使用者輸入放進 HTML 的地方。

### 8. 中文用各平台內建字型（2026-12）

- **背景**：原本用 `next/font` 載入 Noto Sans TC。中文字型被切成十幾個檔案，手機上要多下載約 1MB，Lighthouse 手機效能只有 57～70 分（本機與正式站量測）。
- **決定**：中文改用各平台內建字型（蘋果的蘋方、Windows 的微軟正黑體、Android 的 Noto Sans CJK），英文與數字仍用 Inter 與 JetBrains Mono。
- **取捨**：不同平台的中文字形略有差異，最粗只到各系統字型的粗細；換來手機效能 95 分以上、首次繪製更快。

### 9. 測試策略

- **單元測試（Vitest）**：放在 `lib` 的純邏輯——日期、票價估算、臺鐵開放資料與 TDX 轉換、資料備援、登入導向檢查。`server-only`、`unstable_cache` 與網路都用替身，不需要金鑰、網路或瀏覽器。
- **端對端測試（Playwright）**：對**正式建置**跑，固定 `USE_MOCK=true` 與臺灣時區；桌機與手機兩種裝置，涵蓋查詢、訂票、訂單、登入保護、安全標頭與 CSP。
- **文件同步測試**：`test/docs-freshness.test.ts` 檢查 README 寫到的指令、環境變數、workflow 是否和程式一致，README 沒同步就失敗。
- **每日檢查**：日期相關的錯誤（例如「明天剛好是星期六」）只在特定日子出現，所以每天用當天日期重跑整套測試。

### 10. 分支流程與 CI/CD

- **流程**：功能分支 → `dev`（手動合併）→ `release`（CI 通過才自動合併）→ `main`（手動合併，Vercel 正式站）。
- **只用 `GITHUB_TOKEN`**：沒有會過期、外洩風險高的個人存取權杖；每個 job 只給需要的最小權限，第三方 action 鎖定 commit SHA。
- **代價**：`GITHUB_TOKEN` 的推送不會觸發其他 workflow，所以 `dev-to-release.yml` 直接呼叫 `ci.yml`，每日檢查則用 workflow_dispatch 啟動它；修改 `daily-check.yml` 後要由人合併到 `release`，排程才會註冊（見 README）。

### 11. 預設用臺鐵開放資料，不用 TDX 金鑰（2026-12）

- **背景**：TDX 基礎會員免費，但每月只有 3 點虛擬點數、每把金鑰每分鐘 5 次，公開網站很容易用完（用到 105% 就停止服務）；付費方案每月 200 元起。臺鐵自己的開放資料平台（ODS）不需要金鑰，提供每日時刻表（今天起約兩個月）、車站與里程，車站代碼也和 TDX 相同。
- **決定**：沒有 TDX 金鑰時預設讀取臺鐵開放資料（`lib/tra`），保留 TDX 作為選項（有金鑰就優先用 TDX，因為它有官方票價與即時看板）。
  - **時刻表**：每天的 JSON 約 2MB，超過 Next.js 單筆 2MB 的快取上限，所以用 `unstable_cache` 快取精簡後的結果；下載網址是隨機代碼，要先讀清單頁，且只跟隨 `ods.railway.gov.tw` 本站的下載連結。
  - **票價**：官方票價資料集約 170MB，不能在查詢時下載。用 19KB 的「鐵路里程」資料集建出路網圖，以 Dijkstra 算最短營業里程，再套用從官方票價離線擬合的分段費率（遞遠遞減）。對全部 57,841 組起訖站驗證，誤差中位數 0.2～0.4%、九成在 2.5% 以內。
- **取捨**：沒有即時誤點與月台，看板只能顯示表定時間（標示「表定」，不假裝「準點」）；票價是估算，官方調價後要重新擬合；座位仍是模擬。換來免金鑰、沒有額度上限、真實的班次與停靠站；資料拿不到時一樣退回模擬資料。

### 12. 看板每分鐘輪詢 API，不用 router.refresh 或 SSE（2026-12）

- **背景**：客戶希望車站看板像機場一樣，更新時有翻牌效果。原本看板只在載入頁面時產生一次，不會自己更新。
- **決定**：新增 `GET /api/board/[id]`（4 位數字車站代碼，其他回 400；CDN 快取 30 秒），看板以 `useLiveBoard` 對齊整分鐘輪詢；分頁在背景時暫停，回到前景立刻抓一次；抓取失敗保留上一次的畫面。新舊資料以 `lib/flap.ts` 逐字比對，只有變動的格子播放 CSS 翻牌動畫。
- **取捨**：`router.refresh()` 會重跑整頁的伺服器資料（車站清單、查詢表單），只為了看板太重；SSE／WebSocket 在 Vercel serverless 上要維持長連線，而資料每分鐘才變一次，不划算。輪詢最多晚一分鐘看到變化，對表定時刻與 TDX 即時看板都夠用。
- **版面**：兩個方向並排與否看「看板本身」的寬度（CSS container query，≥ 50rem），不看視窗寬度——同一個元件在首頁與車站頁的寬度不同。翻牌只用 CSS 動畫，不加套件；`prefers-reduced-motion` 時關閉。


## 已知限制與下一步

- **票價是估算**：臺鐵開放資料的票價集太大，目前用里程與擬合費率估算；官方調整票價時要重新擬合 `lib/tra/fare.ts`。設定 TDX 金鑰則改用 TDX 的官方票價（TDX 路徑已對照官方 Swagger，但尚未用正式金鑰實際呼叫過）。
- **沒有即時動態**：開放資料只有表定時刻；臺鐵另有「列車即時位置動態」資料集，可評估是否用來顯示誤點。
- **座位狀態是模擬的**：臺鐵有「全線剩餘票」資料集、TDX v3 有 `AvailableSeatStatus` 端點，都可評估是否改用。
- **沒有真正的帳號系統**：若要跨裝置保存訂單，需要真實登入（例如 Supabase Auth ＋ Row Level Security），同時調整 README 與服務條款的說法。
- **只有中文介面**：若要給外國使用者，需要加上語系切換。
