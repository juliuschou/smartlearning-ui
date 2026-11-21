# Task: 建立共用 API client 封裝

## Acceptance criteria
- [x] 建立共用請求函式，統一送出請求、整理成功回覆及錯誤回覆。
- [x] 保留專案既有後端回覆格式、登入 cookie、變更資料時的 CSRF 慣例。
- [x] 不恢復已移除的前端頁面、功能 API 或 UI。
- [x] 以 fetch mock 測試成功、錯誤及請求選項；無需啟動後端。

## Checklist
- [x] 建立最小 API 型別、CSRF helper、client 與對應測試。
- [x] 執行 API client 測試。
- [x] 執行 typecheck 與 lint，記錄結果。

## Working notes
- 目前分支是 Next.js 空殼；舊傳輸層可從 `9ece7e9^` 取回參考。
- `vitest.config.ts` 原本指向已刪除的 `test/setup.ts`，已移除失效設定，讓目前的獨立測試可執行。
- 不執行瀏覽器測試：runner/specs 與應用程式目前不存在。

## Results
- 新增 `lib/api/client.ts`、`lib/api/types.ts`、`lib/api/csrf.ts` 與 `test/api-client.test.ts`；移除 Vitest 對已刪除 `test/setup.ts` 的設定。
- `npm test -- --run test/api-client.test.ts`：通過，9 項測試成功。
- API 傳輸檔案獨立 TypeScript 檢查：通過（`npx tsc --noEmit --strict --skipLibCheck --target ES2017 --module esnext --moduleResolution bundler --lib DOM,DOM.Iterable,ESNext --types node lib/api/client.ts lib/api/csrf.ts lib/api/types.ts`）。
- `npm run lint` 與 `npm run lint:check`：皆通過，只有 ESLint 提示目前沒有 `pages/`、`src/pages/` 目錄的警告。
- 專案 `npm run typecheck`：既有 `.next` 產生的路由檢查檔引用已刪除的 `app/` 頁面而失敗；以上獨立檢查確認本次新增傳輸檔案型別正確。
- `npm run build`：因目前專案沒有 `app/` 或 `pages/` 目錄而失敗，與 API client 新增無關。


# Task: 建立 Socket.IO client 封裝

## Acceptance criteria
- [x] 提供明確啟動、關閉、讀取狀態及訂閱連線狀態的共用工具。
- [x] 使用 Socket.IO 內建自動重連，回報連線中、重連中、失敗及中斷等狀態。
- [x] 不在模組載入時連線，不假定即時服務路徑、登入憑證或業務事件。
- [x] 以可控 mock 測試連線生命週期及清理，無需真實後端。

## Checklist
- [x] 新增 `lib/live/socket-client.ts` 與 `test/socket-client.test.ts`。
- [x] 執行 scoped typecheck、整體 typecheck 與測試，記錄結果。
- [x] 檢查 diff 及工作樹。

## Working notes
- REST `API_BASE` 僅用於取得 Socket.IO 預設服務來源的 origin，不沿用 `/api/v1` 路徑。
- 連線由呼叫端明確管理；每個 client 控制一個 socket，可呼叫 `disconnect()` 清理。

## Results
- `npm test -- --run`：通過，2 個測試檔共 15 項測試成功。
- 前次裸 CLI 檔案檢查未載入專案 `tsconfig.json`，造成 `@/` alias 找不到。本次透過暫存設定繼承 repo tsconfig，並設定 repo `node_modules/@types` 為 typeRoots、啟用 Node types，限定檢查 `lib/live/socket-client.ts` 及 API client/csrf/types 依賴。`npx tsc --noEmit -p /tmp/tsconfig-socket-check.json`：通過，無錯誤；驗證後移除暫存設定。
- `npm run typecheck`：因既有 `.next/dev/types/validator.ts` 引用已移除的 `app/**` 路由而失敗；Socket.IO 新增檔案未出現在失敗項目。
- `npm run lint:check`：沒有發現新增檔案的 lint 問題；ESLint 仍對專案缺少 `pages/` 或 `src/pages/` 目錄輸出既有診斷。
- `git diff --check`：通過。


# Task: 整理雛形共用初始樣式

## Acceptance criteria
- [x] 依雛形設計整理共用色彩／字體 token、基礎元素與通用元件樣式。
- [x] 保留管理端、學員端與投影端頁面專屬樣式，不改既有視覺方向或 HTML/JS 行為。
- [x] 保留鍵盤焦點、reduced-motion 與窄螢幕響應式規則。

## Checklist
- [x] 整理 `docs/智學互動平台/80_系統雛形/assets/style.css` 區塊與註解。
- [x] 核對三頁共用 stylesheet 引用及 CSS 差異。
- [x] 執行可用的 CSS 語法／瀏覽器檢查與 `git diff --check`。

## Working notes
- 原型為獨立純 HTML/CSS/JS；smartLearning-ui 沒有現行全域 CSS 入口，故本次僅整理原型 stylesheet，不移植至 UI app。
- 視覺基準為課堂教具：靛墨、冷灰紙白、梔子黃、松石、朱砂；樣式中含頁面專屬規則，勿提升為通用元件。

## Results
- 更新 `docs/智學互動平台/80_系統雛形/assets/style.css` 的文件標題與分區註解，明確區分設計 tokens／基礎、共用元件、頁面專屬樣式及動效／可及性／響應式層；未改變任何 CSS selector 或屬性值，三個視角仍共用原單一 stylesheet。
- `git -C /home/user/projects/smartLearning/docs diff --check` 與 UI repo `git diff --check`：通過。
- Playwright 瀏覽器檢查 `index.html`、`learner.html`、`projection.html`，各以 1280×900 與 390×844 載入：6 組皆 HTTP 200、CSS 載入成功、CSSOM 120 rules、無 page/console/request errors，且無水平溢出。
- 原型文件位於獨立 `docs` Git repo；該 repo 另有既存 `40_開發規劃/WBS_前後端開發_實作任務_SubChecklist.md` 修改，本次未觸及。


# Task: 定義管理端／學員端共用待機狀況資料

## Acceptance criteria
- [x] 定義等待開始、即將開始、進行中、已結束的共用資料形狀。
- [x] 分清預定與實際時間；未發生的實際時間可為 `null`；時間格式採含時區的 ISO 8601。
- [x] 共用資料不包含目前時間、倒數或特定端畫面文案；由使用端自行計算／呈現。
- [x] 不新增頁面、業務事件或傳輸行為；保持待機狀況與 Socket.IO 連線狀態分離。
- [x] 型別與測試通過，既有使用者變更保留。

## Checklist
- [x] 新增共用待機狀況型別及必要測試。
- [x] 執行新增測試、typecheck、lint 與 diff 檢查。
- [x] 記錄結果及任何既有檢查限制。

## Results
- 新增 `lib/live/standby-state.ts` 的共用型別及 `test/standby-state.test.ts` 的格式測試。
- `npm test -- --run test/standby-state.test.ts`：通過，3/3 測試成功。
- `npm run typecheck`：受既有 `.next/dev/types/validator.ts` 引用不存在的 `app/**` 路由阻擋（20 個 TS2307）；與本次新增型別無關。
- `npm run lint:check`：受既有 ESLint Pages 路由檢查找不到 `pages/` 或 `src/pages/` 目錄阻擋；與本次新增型別無關。
- `git diff --check`：通過。原有未提交變更保持未動。

## Working notes
- 專案目前沒有管理端／學員端畫面、活動模型、待機事件或服務端回覆可供比對。
- `SocketConnectionStatus` 是連線狀況，不可和活動待機狀況混用。
- 工作樹中的 `lib/live/socket-client.ts`、`test/socket-client.test.ts` 是既有未提交變更，保持不動。


# Task: 建立共用讀取中、空狀態及錯誤提示元件

## Acceptance criteria
- [x] 提供可重複使用的讀取中、沒有資料、發生問題提示元件。
- [x] 提示文字可讀，並讓輔助科技辨識讀取狀態與錯誤訊息。
- [x] 錯誤元件可選擇提供重試按鈕；未提供時不顯示按鈕。
- [x] 不新增頁面或業務功能，不加入新依賴。

## Checklist
- [x] 新增共用元件及元件測試。
- [x] 執行測試、lint、typecheck 與 diff 檢查。

## Working notes
- 專案尚無既有 UI 元件或樣式規範；沿用已安裝 Tailwind CSS，採簡潔自適應樣式。

## Results
- 新增 `src/components/ui/LoadingMessage.tsx`、`EmptyMessage.tsx`、`ErrorMessage.tsx`，支援可設定訊息、標題、樣式 class，以及錯誤時選擇性重試。
- `npm test -- --run test/components/messages.test.tsx`：通過，5/5 項測試成功。
- `npm run lint`：通過；ESLint 提示專案目前沒有 `pages/` 或 `src/pages/` 目錄。
- `npm run typecheck`：因既有 `.next/dev/types/validator.ts` 引用不存在的 `app/**` 路由而失敗（19 個 TS2307）；沒有新增元件或測試相關型別錯誤。
- `git diff --check`：通過。


# Task: 新增雛形共用樣式至 UI 專案

## Acceptance criteria
- [x] 建立可共用的 CSS 樣式檔並沿用雛形視覺基礎。
- [x] Next.js 根版面載入全域樣式；不新增頁面或業務功能。
- [x] 不把原型的登入、控制台、學員或投影版型搬入 UI 專案。

## Checklist
- [x] 新增 Tailwind CSS 4 相容的全域樣式及 Next.js 根版面。
- [x] 驗證 lint、typecheck、build 與 diff，記錄既有限制。

## Working notes
- 專案原先沒有 `app/`、layout 或 CSS 入口；本次新增根版面匯入 CSS，沒有新增頁面路由。
- 沿用 `@tailwindcss/postcss` 和 Tailwind v4 的 `@import "tailwindcss";`，不新增套件。

## Results
- 新增 `app/globals.css`，放入雛形色彩／字體變數、紙白背景、基本字體和焦點外框；另提供 `.ui-heading`、`.ui-link` 共用類別。未搬入原型的頁面版型，也不覆蓋現有 Tailwind 元件類別。
- 新增 `app/layout.tsx` 匯入全域 CSS，提供 `zh-Hant` 文件語系及基本 Next.js 根結構。
- `npm run lint`：通過，無診斷。
- `npm run typecheck`：受 `.next/dev/types/validator.ts` 中 18 個既有路由模組找不到錯誤阻擋（TS2307），例如不存在的 `app/page.js` 及其他 route/layout；沒有指向新增 CSS／layout 的錯誤。
- `npm run build`：CSS／Next.js 編譯成功；在 TypeScript 檢查階段因同一批 `.next/dev/types/validator.ts` 缺失路由錯誤失敗。
- `git diff --check`：通過；另檢查新檔案無行尾空白。


# Task: 建立可分開啟動的管理端與學員端 Next.js 空殼

## Acceptance criteria
- [x] 在 UI workspace 中建立兩個獨立 Next.js app，分別供管理端與學員端使用。
- [x] 兩端有各自最小首頁與版面，使用不同連接埠，可各自啟動並能同時運行。
- [x] 原有共用 CSS、依賴、`src/`、`lib/` 與測試保留；後端專案不納入 workspace。
- [x] 不加入登入、API 或其他產品功能。

## Checklist
- [x] 設定 npm workspace 與根層啟動指令。
- [x] 建立兩端 app、必要設定及共用樣式載入。
- [x] 分別執行檢查、啟動各端並確認首頁回應。

## Working notes
- 管理端使用 3001，學員端使用 3002；根指令為 `npm run dev:admin` 和 `npm run dev:learner`。
- 原根層 `app/globals.css` 已搬至 `packages/ui-styles/base.css`，兩個 app 的 Tailwind CSS 入口都載入同一份共用樣式。
- 後端仍是獨立專案，沒有加入 workspace。

## Results
- 根 `package.json` 設定 npm workspaces、各端開發／建置／正式啟動指令；`package-lock.json` 更新 workspace 資訊，兩端沿用 Next.js 16.3.1、React 19.2.8 與 Tailwind CSS 4，沒有新增套件版本。
- 新增 `apps/admin` 與 `apps/learner` 兩個 Next.js app，各有獨立首頁、版面、TypeScript、PostCSS 設定；保留既有管理端 Next 設定及共用 CSS，並讓兩端共用 `packages/ui-styles/base.css`。
- 兩端各自 lint、typecheck、build 均通過；`npm test -- --run` 通過，4 個測試檔、23 個測試成功（Vitest 有一則既有 CommonJS/ESM 載入提示）。
- 實際同時啟動兩端後，`http://127.0.0.1:3001/` 回傳管理端頁面標題「管理端｜智學互動平台」，`http://127.0.0.1:3002/` 回傳學員端頁面標題「學員端｜智學互動平台」；兩個頁面均包含各自空殼文字。驗證後已停止本次啟動的伺服器，兩個連接埠都已釋放。
- `git diff --check`：通過。`npm install --package-lock-only --ignore-scripts` 回報目前相依套件有 18 項安全警示（10 項中等、7 項高、1 項嚴重）；此任務未進行相依套件更新或安全修補。


# Task: 合併管理端與學員端為單一網站

## Acceptance criteria
- [x] 只需一個 Next.js 專案、一個啟動指令與一個連接埠。
- [x] 首頁清楚提供管理端和學員端入口，兩個頁面可從同一網址開啟。
- [x] 保留共用樣式、後端轉送設定及現有依賴／測試。
- [x] 不增加登入或業務功能。

## Checklist
- [x] 將兩端空殼整合到根 App Router，新增首頁入口選擇。
- [x] 移除 workspace 和重複 app 設定，恢復單一啟動指令。
- [x] 驗證三個路徑、建置、測試及啟動方式。

## Working notes
- 單一前端使用既有 3001 連接埠；後端 API 預設 3000 不變。
- 保留共用樣式 `packages/ui-styles/base.css`，單一 `app/globals.css` 匯入。
- 管理端與學員端頁面都提供「返回入口」連結，方便切換。

## Results
- 將兩端整合為根 Next.js app：`/` 提供入口選擇，`/admin` 與 `/learner` 分別呈現對應空殼；只需 `npm run dev`，共用網址與 3001 連接埠。
- 移除 npm workspace 與兩套重複設定；恢復根 `next.config.ts` 的 `/api/*`、`/health/*` 轉送規則，只有設定 `FE51_BACKEND_ORIGIN` 才啟用。保留 `packages/ui-styles/base.css`，由單一 CSS 入口載入。
- `npm run lint`：通過。`npm run typecheck`：通過。`npm test -- --run`：通過，4 個測試檔、23 項測試成功（僅有非阻擋的 Vite 設定載入提示）。`npm run build`：通過，產生 `/`、`/admin`、`/learner` 等路徑。
- 實際執行 `npm run dev` 後，`http://127.0.0.1:3001/`、`/admin`、`/learner` 均回傳正確頁面標題與內容；驗證後已停止伺服器，3001 埠已釋放。
- 首次檢查時，生成的 `.next/dev/types/validator.ts` 還引用先前已移除的 workspace 路徑，造成 typecheck/build 暫時失敗；重新驗證後兩項均通過。
- `git diff --check`：通過。Next.js 自動建立根層 `AGENTS.md` 和 `CLAUDE.md`，一併保留其版本指引。


# Task: 同步 Auth API service 與 OpenAPI 契約

## Acceptance criteria
- [x] 前端 Auth service 對應 OpenAPI 中全部九個操作及 DTO／狀態碼。
- [x] 保留 CSRF、session cookie、raw JSON 與 204 語意；通用 envelope 預設不變。
- [x] 不新增忘記／重設密碼 UI；文案不誤稱 API 不存在或郵件服務已啟用。
- [x] 新增定向測試，並執行 typecheck、lint、build 與 diff 檢查。

## Checklist
- [x] 核對 backend OpenAPI 匯出契約及 Next.js 16 文件。
- [x] 新增 Auth-specific service/types 並遷移現有 Auth 呼叫。
- [x] 補測試並更新協作文件。
- [x] 執行驗證、記錄結果及既有環境限制。

## Working notes
- OpenAPI source 為配套 backend NestJS Swagger decorators；auth endpoint 回應使用 raw JSON，變更端點需傳 CSRF，logout/password reset/password change 回 204。
- Auth reset endpoints 已存在，但 email outbox 僅在 backend 所需 migration/config/secrets 部署完成時才會寄送；本次只同步 service，不增加 UI 流程。
- 保留工作樹原有未提交修改與新增檔案；不提交 backend 的匯出產物。

## Results
- 新增 `lib/api/auth.ts`，以 endpoint-specific 型別及函式封裝 OpenAPI 的 9 個 Auth 操作；登入、登出、個資與密碼變更、忘記／重設密碼等 mutation 均先取得 `/auth/csrf` JSON token，明確交給共用 client 設定 `X-CSRF-Token`，不依賴前端讀取 backend host-only Cookie。管理端與登入頁改用 Auth service。
- 更新登入頁與 M01 文件：後端已有忘記／重設密碼 API，但前端尚未提供操作流程；實際寄送仍依 backend outbox migration/config，未宣稱已部署可用。Email 變更驗證 API 尚不存在。
- 配套 backend `npm run openapi:export`：PASS；匯出確認 Auth paths、request schemas、CSRF header、cookie security 及 200/202/204 等回應碼；未連線資料庫，未提交 generated `dist/`。
- `npm test -- --run test/auth-api.test.ts test/auth-pages.test.tsx test/api-client.test.ts`：PASS，3 個測試檔／18 項測試通過；包含 202 raw response、204、Auth endpoint payload 與 CSRF header 驗證。僅有非阻擋 Vitest/Vite config loader 警告。
- `npm run typecheck`、`npm run lint:check`、`npm run build`：均 PASS；build 產生 `/`、`/admin`、`/learner`、`/login` 等路由。
- `git diff --check`：PASS。保留工作樹原有其他未提交修改；未執行資料庫、郵件寄送或瀏覽器整合測試。
- CSRF 跨 origin 修正驗證：`npm test -- --run test/auth-api.test.ts test/api-client.test.ts` PASS（2 個測試檔／13 項測試）；`npm run typecheck`、`npm run lint:check` 均 PASS。Vitest 僅有非阻擋的 Vite `configLoader: 'native'` 相容性提示；未執行 build 或整合測試。


# Task: 實作 M01 帳號與登入管理

## Acceptance criteria
- [x] 建立管理者／老師正式帳號登入與登出流程，沿用 backend cookie、CSRF 和現有會話驗證；學員入口保持獨立。
- [x] 提供受保護的本人姓名／電話維護與密碼修改；只可操作本人允許欄位，修改密碼後撤銷所有 Session。
- [x] Backend 沿用一般化登入失敗、不依錯誤次數鎖定；使用既有 30 分鐘閒置／24 小時絕對逾時及帳號有效狀態驗證。
- [ ] **BLOCKED（需核定郵件服務）：**密碼重設與 Email 變更驗證（一次性／有效期限／不可枚舉／60 秒寄送限制）。尚未提供 provider/API/SMTP 規格，不可宣稱寄送已實作。
- [x] Backend API 實作與 OpenAPI decorators/匯出規格同步；更新 OpenAPI 說明與現況不符處。

## Checklist
- [x] 盤點 backend schema、郵件服務、帳號管理及實際匯出 OpenAPI 契約。
- [x] 閱讀 Next.js 16.3.1 auth/forms 文件；確認既有 API client 與 prototype 互動規則。
- [x] 實作本人 profile/password backend flows、DTO/Swagger contract 與單元測試；郵件依賴流程保留為 BLOCKED。
- [x] 實作 Next.js 登入／本人帳號 UI 與 UI 測試。
- [x] 執行 backend/UI 定向測試、OpenAPI export、lint/typecheck/build；資料庫整合測試未執行，需另依隔離資料庫規則授權／驗證。

## Risk & rollback
- Risk: 中高；認證、Session 與個資。
- Scope: `smartLearning-backend`、`smartLearning-ui`；文件原型僅供 UX 參考。
- Rollback: 新增 endpoints/UI 可獨立撤回；不變更既有登入契約，不執行未獲授權的 migration 或共享 DB 操作。

## Working notes
- Backend 已有 CSRF、登入、登出、Session 驗證、Argon2 驗證及 session 撤銷 primitives；未找到個人資料、密碼修改／重設或 Email 驗證 endpoints。
- `smartLearning-backend/tasks/todo.md` 有既存未提交的 Checkpoint B 工作；不得覆蓋、清理或重寫該檔。該專案指引禁止未授權 DB 變更，整合測試需先檢查實際呼叫鏈並授權。
- OpenAPI 由 Nest Swagger decorators 動態產生；`docs/openapi.md` 目前「空 paths」說明可能過期，需透過匯出內容核實並同步更新。
- Prototype `docs/智學互動平台/80_系統雛形` 是純 JS 記憶體互動示意，不可當成安全實作或直接沿用示範密碼。

## Results
- 前端新增 `/login` 與受保護 `/admin` 本人帳號畫面，改接 backend raw auth API；CSRF cookie 名稱同步為 `sl_csrf`，共用 API client 加入明確 `responseFormat: "plain"` 支援並將預設 API base 對齊目前無 `/api/v1` 前綴的 backend。
- Backend 新增 `GET /auth/me`、`POST /auth/me/profile`、`POST /auth/password/change`；資料僅能以 guard 提供的本人帳號 ID 查改。密碼修改驗證目前密碼、採 Argon2 雜湊，並在同一 DB transaction 更新密碼及撤銷所有有效 Session；登入只接受有效 SYSTEM_ADMIN／TEACHER 角色。
- OpenAPI decorators 已描述新增路徑；`npm run openapi:export` 通過，匯出規格確認包含上述三路徑。修正 backend `docs/openapi.md` 的「空 paths」過時描述，前端 API 協作文件補充實際 raw auth 契約。
- Backend 驗證：定向 Jest 4 suites／20 tests PASS；`npm run typecheck` PASS、`npm run lint:check` PASS、`npm run build` PASS、`npm run openapi:export` PASS。
- UI 驗證：定向 Vitest 3 files／23 tests PASS；`npm run typecheck` PASS、`npm run lint:check` PASS、`npm run build` PASS。Vitest 僅有既有 Vite config-loader deprecation warning。
- 未執行資料庫整合測試、實際 Email 寄送或瀏覽器 E2E：backend 專案規則要求另行確認 disposable DB 測試環境授權；且目前沒有核定 Email provider/API/SMTP。忘記密碼／重設及 Email 變更驗證仍為 BLOCKED，UI 明確標示不可用，未宣稱寄送成功。


# Task: 完成 M01 前端密碼重設操作流程

## Acceptance criteria
- [x] 登入頁可進入忘記密碼流程，成功受理訊息不揭露帳號是否存在或郵件投遞狀態。
- [x] 提供以後端一次性 token 提交新密碼的重設頁；前端驗證至少 8 字及確認相符，成功清除密碼並返回登入。
- [x] 保留既有 API/CSRF 契約，不模擬後端 token 時效、郵件寄送、Session 撤銷或 Email 驗證能力。
- [x] 用頁面測試覆蓋成功、驗證錯誤、pending、防重複、服務失敗與安全文案；既有 API 測試驗證 endpoint、payload、CSRF 與 credentials。
- [x] 執行 auth tests、typecheck、lint、build、diff check；正式 M01 仍只依實際整合證據判定。

## Checklist
- [x] 確認 reset API/link contract 與本版 Next.js search-param 指引。
- [x] 加入登入頁忘記密碼操作與新重設路由。
- [x] 新增／調整 auth 頁面測試。
- [x] 更新 M01 checklist 僅記錄已驗證的前端證據，保留全部既有使用者記錄。
- [x] 執行 targeted tests、typecheck、lint、build、diff check。

## Working notes
- `docs/M01-acceptance-checklist.md` 起始時已有使用者未提交變更；本次只增補前端子項與當次驗證，保留原先 15 項情境的待驗狀態及原有整合證據。
- `lib/api/auth.ts` 已提供 `requestPasswordReset` 與 `resetPassword`；重設連結契約已改為 `#token=` fragment；Email 變更 API 未提供。
- Frontend tests 不能證明帳號枚舉防護、30 分鐘 token 期限／單次使用、60 秒寄送限制、郵件 retry 或 Session 全量撤銷。

## Results
- 在 `/login` 加入密碼最低 8 字前端驗證及忘記密碼連結；新增 `/forgot-password` 一致受理／錯誤流程及 fragment token 重設頁。重設頁讀取 `#token=...` 後移除網址 fragment，檢查密碼長度及確認欄，成功後清空欄位並要求返回登入。Email 維持唯讀；不模擬後端 security guarantees。
- `npm test -- --run test/auth-pages.test.tsx test/auth-api.test.ts`：PASS，2 個檔案／15 項測試；Vitest 有非阻擋 ESM/CommonJS config loader 警告。
- `npm run typecheck`：PASS；`npm run lint:check`：PASS；`npm run build`：PASS，建置包含 `/forgot-password` 與 `/reset-password`。
- `git diff --check`：PASS。
- 未執行 browser/backend/email integration；沒有核准的隔離後端／郵件測試環境，也未改動 DB 或建立帳號。M01 全面驗收維持待後端／整合驗證；郵件投遞、token 一次性／期限、全 Session 撤銷、Email 驗證及登出範圍待決未宣稱通過。


# Task: 修正 M01 重設 token query-string 曝露

## Acceptance criteria
- [x] Backend 將重設 bearer token 放入 URL fragment，不再放入 query string。
- [x] UI 只由 fragment 讀取 token，立即從目前瀏覽器歷史紀錄清除 fragment，且 query token 不予接受。
- [x] 更新 backend URL/service tests、UI tests 和設定／驗收文字；API payload 不變。
- [x] 不操作 DB、migration、SMTP、實際郵件或部署。

## Checklist
- [x] 更新 Backend URL builder 與 fragment 安全測試。
- [x] 更新 UI fragment parser、history scrubbing 及 query rejection 測試。
- [x] 執行 Backend/UI focused tests、適用靜態檢查、build 與 diff check。

## Working notes
- Token 位於 query 時，前端清除地址列已無法避免初始 HTTP request／proxy logs 先收到 bearer token。
- Fragment 不會送入 HTTP request target；舊 query 連結需重新提出重設要求。
- Backend `PASSWORD_RESET_URL` 必須是乾淨 HTTP(S) 網頁 URL；URL builder 自動添加 `#token=...` fragment。

## Results
- Backend 使用 `#token=...`；URL builder 拒絕 non-HTTP(S)、credentials、query 或既有 fragment。UI 只讀取 fragment、立即清理目前 history entry，並讓舊 query-token 連結進入重新申請提示；同一重設 API payload 不變。
- Backend reset-mail/password-reset/outbox unit tests PASS（3 suites、16 tests）；typecheck、lint、Prettier 與 `git diff --check` PASS。
- UI auth tests PASS（2 files、15 tests）；typecheck、lint、build、`git diff --check` PASS。
- 未執行 DB、migration、Docker、SMTP、live email 或部署；全面 M01 acceptance 仍需後端／真實郵件整合驗證。
