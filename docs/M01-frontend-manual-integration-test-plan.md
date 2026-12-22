# M01 前端手動整合測試計畫書

- 文件版本：1.0
- 日期：2026-11-15
- 測試範圍：SmartLearning UI 的 M01 管理者／老師登入及本人帳號前端整合
- 測試類型：瀏覽器手動整合測試（前端＋已部署／本機 backend）

## 1. 目的與驗收目標

以實際瀏覽器、HTTP API 與後端 Session 行為驗證 M01 前端流程，確認：

1. 首頁可進入管理端登入；學員端入口仍獨立可用。
2. 僅有效的系統管理者／老師帳號能登入；失敗訊息不洩露帳號是否存在或停用狀態。
3. 未登入不能使用本人帳號頁；登入後只讀取／修改登入者自己的姓名與電話。
4. 登出、Session 到期及密碼修改後所有 Session 撤銷均正確反映於 UI。
5. Cookie、CSRF、API base URL、錯誤與服務不可用狀態符合前後端契約。
6. 基本鍵盤操作、窄螢幕呈現與訊息可讀性符合預期。

## 2. 範圍與排除項目

### 納入

- `/` 入口選擇、`/login` 登入頁、`/admin` 本人帳號頁。
- `GET /auth/csrf`、`POST /auth/login`、`POST /auth/logout`、`GET /auth/login-session`、`GET /auth/me`、`POST /auth/me/profile`、`POST /auth/password/change` 的前端呼叫與畫面反應。
- Backend 發出的 `sl_csrf` cookie、`X-CSRF-Token` header、HttpOnly Session cookie 的瀏覽器行為。
- 瀏覽器導覽、表單驗證、待處理／成功／失敗狀態及重新整理行為。

### 明確排除

- 忘記密碼／密碼重設目前只有前端 Auth API service 封裝，尚無使用者操作流程；本計畫不測試重設表單或實際寄信。後端郵件 outbox 的整合驗證須另行確認隔離測試環境及部署設定；Email 變更驗證 API 尚未提供。
- 學員端業務流程、投影端、即時 Socket.IO 流程。
- 未經授權的正式環境測試、共享資料庫操作、批量登入／暴力測試、負載或壓力測試。

## 3. 參考契約與假設

- 前端：`http://localhost:3001`（或本次指定測試站台）。
- Backend：預設 `http://localhost:3000`；如部署設定 `NEXT_PUBLIC_API_BASE`，以該設定為準。Auth endpoint 目前不含 `/api/v1` 前綴。
- Auth endpoint 回應為 raw JSON；錯誤主要以 HTTP status 與 `{ code, message }` 表達。`POST /auth/logout` 或密碼修改可回 `204 No Content`。
- `sl_csrf` 可由瀏覽器送回但不應被設為 HttpOnly；Session cookie 應為 HttpOnly。Secure、SameSite、Domain、Path 等屬性依測試環境／部署設定記錄，不假定 localhost 與 HTTPS 部署完全相同。
- 登入只接受狀態有效且具有 `SYSTEM_ADMIN` 或 `TEACHER` 角色的帳號。登入失敗採一般化訊息，不應因失敗次數觸發前端宣稱的鎖定。
- Session 閒置逾時為 30 分鐘、絕對逾時為 24 小時；測試若需等待到期，遵循後端實際設定並以可觀察的回應為準，不調降正式等價參數來遷就測試。
- `GET /auth/login-session` 與 `GET /auth/me` 用來驗證登入狀態及本人資料；每個受保護 API 仍由後端授權，前端導頁不是安全邊界。

若實際 OpenAPI／部署設定與以上假設不同，先記錄差異並由前後端確認後再執行相關案例；不得自行推定 endpoint、帳號或 cookie 行為。

## 4. 環境、資料與權限前置條件

### 前後端啟動指令

以下指令以本機隔離測試環境為例，前後端各開一個終端機；目錄依目前 repo layout 指定。請先確認使用的是核准的測試環境，勿連到 production 或未確認的共享資料庫。

**Backend**（`/home/user/projects/smartLearning/smartLearning-backend`）：

先依下方「測試帳號」流程建立專用本機 UI 測試 DB，並確認 `.env.test` 的 DB、`COOKIE_SECRET` 與 `CORS_ORIGIN` 設定。不要使用 development、production 或身份不明的共享 DB。啟動 backend 時明確使用 `test` 設定：

```bash
cd /home/user/projects/smartLearning/smartLearning-backend
NODE_ENV=test npm run start:dev
```

Backend 預設監聽 `http://localhost:3000`（`PORT` 可覆寫）。建立測試 DB 會啟動 Docker 資源並套用 migrations，必須先取得該操作的明確核准並完成 backend test DB preflight；backend 啟動會連線到 DB，但不會自動執行 migration。若目標身分或依賴狀態不符，停止，不要切換至開發或共用資料庫。

**Frontend**（`/home/user/projects/smartLearning/smartLearning-ui`）：

```bash
cd /home/user/projects/smartLearning/smartLearning-ui
npm run dev
```

Frontend 預設為 `http://localhost:3001`。預設 API base 為 `http://localhost:3000`；若 backend 使用其他測試網址，請在啟動前設定 `NEXT_PUBLIC_API_BASE` 為核准的 backend origin（不含憑證），並重新啟動前端。例如：

```bash
NEXT_PUBLIC_API_BASE=http://localhost:3000 npm run dev
```

啟動後先確認前端首頁可開啟、backend health／auth endpoint 可連線，並在 DevTools Network 確認 auth 請求送往核准的 backend origin，再開始測試。若採 HTTPS、容器或遠端環境，使用該環境核准的網址與啟動方式，並重新核對 CORS、Cookie Secure/SameSite 與 API base，不可直接假定 localhost 設定適用。

停止本次啟動的前後端服務時，在各自終端機按 `Ctrl+C`；勿停止或清理其他人的服務、容器或資料資源。

### 環境

- 有明確識別的前端與 backend 測試環境；核對 branch／revision、環境名稱、API base URL 及 backend health。
- 使用近期支援的桌面瀏覽器（Chrome 或 Edge）；另以窄視窗做響應式檢查。
- 測試人員可查看瀏覽器 DevTools Network、Application/Storage 與 Console；敏感值只在本機檢視，不複製到報告。
- 不使用正式帳號或正式資料；優先使用 backend 已核准的專用測試帳號及資料。

### 測試帳號

登入頁不會提供預設帳密，Forgot Password／Email 重設尚未實作。目前可透過 backend 專用工具在**隔離的本機 UI 測試資料庫**建立人工可登入的 B 帳號；操作者自行設定並記住密碼。此流程只建立 `TEACHER`，不建立或授予 `SYSTEM_ADMIN`。

- A：`SYSTEM_ADMIN` 測試帳號目前沒有可查證的受支援佈建流程；若案例必須由管理者角色執行，先標記 Blocked，等待另行核准的管理者帳號流程。不要執行未核實的 bootstrap script、直接 SQL 建帳或使用猜測的預設密碼。
- B：由 `smartLearning-backend/tools/test-db/ui-test-account.cjs` 建立的本機 `TEACHER` 測試帳號，狀態為 ACTIVE 且 Email 已驗證。
- C：有效但不允許管理端登入的非允許角色、D：停用帳號，若沒有安全可用的 fixture，相關案例標記 Blocked；不要為此使用共享或正式資料。
- B 的姓名及電話請記錄非敏感基準值以便還原；不要多人共用或並行改動同一帳號。

### 建立 B 帳號與取得登入密碼

**重要：**請建立專用 UI test DB，勿與自動 PostgreSQL 整合測試共用。自動整合測試要求 app 資料表為空；佈建 B 後 DB 已有資料，不能再當乾淨基線使用。建立 Docker DB 與套用 migrations 前，須取得明確核准並遵循 backend `tools/test-db/README.md` 的唯讀 preflight／環境身分檢查。

1. 開啟 backend repository：

   ```bash
   cd /home/user/projects/smartLearning/smartLearning-backend
   npm run db:test:preflight
   npm run db:test:up
   ```

   從 `db:test:up` 成功輸出抄下 `run_id`。若建立失敗或身分／健康檢查不符，停止並保留現場；不要重用舊 run、清除 volume 或改指向其他 DB。
2. 把實際 run ID 設為 shell 變數，先確認 DB 是乾淨基線，再啟動互動式佈建：

   ```bash
   RUN_ID='貼上 db:test:up 輸出的 run_id'
   npm run db:test:assert-integration -- "$RUN_ID"
   npm run db:test:ui-account:create -- "$RUN_ID"
   ```

   指令會詢問 Email、姓名及密碼，密碼需輸入兩次且不會回顯。**你設定的 Email 和密碼就是 B 的登入帳密**；請自行安全保管。系統只保存 Argon2 雜湊，不會輸出密碼。若 Email／帳號已存在，工具拒絕修改既有帳號。
3. 使用此 Email／密碼在 `/login` 手動驗證。Backend 必須使用相同的 `.env.test` DB 設定，且 `CORS_ORIGIN` 包含前端 origin `http://localhost:3001`；frontend API base 預設 `http://localhost:3000`。啟動方式見本節「前後端啟動指令」。
4. 測試完成後，精確停用 B 並撤銷有效 session：

   ```bash
   npm run db:test:ui-account:revoke -- "$RUN_ID"
   ```

   輸入建立時的 Email，再輸入 `DISABLE` 確認。此操作不刪除 DB／volume；資料庫資源的保留或移除另依核准流程處理。若密碼忘記或密碼變更後需要恢復原始憑證，暫無自助重設流程；目前佈建工具只接受乾淨基線，無法在已寫入帳號的 run 中重新建立帳號。停止測試，依 disposable test environment 流程取得核准並處理舊 run 後，才可建立新的隔離 run；不要直接修改 password hash 或重用已寫入的 DB。

A 或 C/D 缺少可用帳號時，依賴該帳號的案例標記 Blocked，不可從文件、前端程式、瀏覽器儲存或 DB 推測／讀取密碼，也不可自行改動共享或正式資料庫。

### A、B 密碼變更測試

M01-FE-018–022 會變更密碼並撤銷該帳號所有 Session。執行前須確認測試帳號、測試時段及恢復安排；未安排時標記 Blocked。測試完成後，B 可在隔離 UI test DB 中用上述 revoke/create 流程重新配置；A 的 SYSTEM_ADMIN 密碼復原流程尚未提供，沒有核准流程前不可執行 A 的密碼變更案例。

### 安全與資料保護

- 確認環境不是 production，確認測試帳號及資料可供測試；不清理、不重設共享資料庫。
- 執行密碼變更前，確保有核准的恢復流程／測試帳號替代登入方式；測試後由環境管理者按流程恢復或重新配置，不在報告記錄密碼。
- 不截圖或貼出完整 Cookie、CSRF token、密碼、個資或授權 header；證據以遮蔽後的狀態碼、欄位名稱、頁面訊息和時間為主。
- 不使用自動化批次請求或大量錯誤登入；手動嘗試僅限案例所需次數。

## 5. 角色與職責

| 角色 | 職責 |
|---|---|
| 測試執行者 | 依案例操作、記錄結果與去識別證據；不更動環境設定。 |
| Backend／環境負責人 | 提供測試帳號、確認 API／cookie 契約、協助確認後端 Session／資料結果及安全恢復。 |
| 前端負責人 | 分析 UI、導頁、請求標頭、錯誤呈現及瀏覽器相容性問題。 |

## 6. 測試流程與案例

優先序：P0 為核心登入／授權／個資安全；P1 為一般錯誤復原與 UX；P2 為跨視窗／邊界補充。每項記錄：結果（Pass/Fail/Blocked）、實際結果、時間、瀏覽器、環境／revision、證據編號與缺陷編號。

### A. 入口與登入

| ID | 優先序 | 前置條件 | 操作 | 預期結果 |
|---|---|---|---|---|
| M01-FE-001 | P1 | 前後端可用，已登出 | 開啟 `/`，分別操作管理端及學員端入口 | 管理端進入 `/login`；學員端仍進入 `/learner`，未被登入改動導向管理端。 |
| M01-FE-002 | P0 | 未登入 | 直接開啟 `/admin` | 顯示登入狀態確認／短暫 loading；後端回 401 後導向 `/login`，不顯示本人資料或密碼表單。 |
| M01-FE-003 | P0 | A 或 B 可登入 | 開啟 `/login`，輸入有效帳密提交 | 送出 CSRF 初始化（如契約要求）及登入請求；成功後進入 `/admin`，畫面載入登入者本人 Email、姓名、電話。 不在 URL 暴露憑證。 |
| M01-FE-004 | P0 | 未登入 | 以不存在 Email、錯誤密碼、停用帳號或非允許角色（C/D）逐一嘗試 | 各失敗情境均呈現相同的一般化登入錯誤，不透露 Email 存在性、角色或停用狀態；不進入 `/admin`。依核准測試資料操作，不做大量嘗試。 |
| M01-FE-005 | P1 | 登入頁 | 空白提交、格式錯誤 Email、短於前端最小長度密碼；再正常輸入提交 | 瀏覽器必要欄位／格式驗證生效；無效資料不應送出登入 POST；修正後可正常提交。 |
| M01-FE-006 | P1 | 登入 POST 可人工延遲或使用受控測試環境 | 提交一次登入，請求完成前觀察按鈕並嘗試重複提交 | 顯示進行中狀態、避免重複送出；完成後恢復或依結果導頁。若環境無法安全控制延遲，標記未執行，不注入任意代理設定。 |

### B. Cookie、CSRF 與請求契約

| ID | 優先序 | 前置條件 | 操作 | 預期結果 |
|---|---|---|---|---|
| M01-FE-007 | P0 | 瀏覽器乾淨測試 profile、HTTPS 或核准 localhost | 載入登入頁並觀察 Network／Storage，完成登入 | 變更請求帶 `X-CSRF-Token`；`sl_csrf` cookie 用於 CSRF header；Session cookie 為 HttpOnly，JS 無法讀取。Cookie 不應被錯誤設為跨環境不可用；記錄實際 Secure/SameSite/Domain/Path。 |
| M01-FE-008 | P0 | 有效登入 | 於 DevTools 查看本人資料、登出及變更請求 | Auth API 指向核准 API base 的 `/auth/...` 路徑（無意外 `/api/v1`）；登入／登出與本人變更使用 credentials；CSRF 缺少或失效時後端拒絕，UI 顯示可理解錯誤且不宣稱成功。不得在報告複製 token。 |
| M01-FE-009 | P1 | 已登入 | 在測試瀏覽器手動刪除 `sl_csrf`，再執行安全可恢復的變更請求 | 請求依後端契約被拒絕；UI 不顯示成功，提供重試／重新載入等指引；恢復方式依實際 CSRF bootstrap 流程驗證。完成後重新登入或清理測試 profile。 |

### C. 本人資料維護

| ID | 優先序 | 前置條件 | 操作 | 預期結果 |
|---|---|---|---|---|
| M01-FE-010 | P0 | B 登入 | 確認 Email 唯讀；更新姓名與合法電話並儲存；重新載入 `/admin` | 只允許變更姓名／電話；成功提示與回傳資料一致；重新載入後值持續存在；Email 不可編輯。 |
| M01-FE-011 | P1 | 已登入且有可還原基準值 | 清空必填姓名、輸入超長姓名／電話或不合法電話後提交 | 前端限制與後端驗證均有效；不顯示成功訊息；呈現可理解錯誤，已儲存資料維持原值。記錄實際 backend 格式限制，不假設未確認規則。 |
| M01-FE-012 | P0 | A、B 兩個獨立測試帳號及基準資料（目前本機流程只建立單一 B；A 尚無核准佈建流程） | **目前標記 Blocked**；待另行核准提供兩個獨立測試身份後，A 更新本人資料，再以 B 登入檢查資料及跨帳號隔離 | 執行時 B 僅看到／修改 B 的本人資料；A 的資料不因 B 操作而變更。任何跨帳號操作由 backend 拒絕；不可透過修改前端輸入或 URL 對他人資料寫入。 |
| M01-FE-013 | P1 | 已登入 | 停止 backend 或使用核准的服務中斷窗口後載入／儲存資料，再恢復 backend 並重試 | 顯示服務暫時無法使用訊息，不白屏、不顯示虛假的成功；重試可恢復且不造成重複／非預期資料變更。若無安全中斷窗口則標記 Blocked。 |

### D. 登出與 Session

| ID | 優先序 | 前置條件 | 操作 | 預期結果 |
|---|---|---|---|---|
| M01-FE-014 | P0 | A 已登入 | 點擊登出；再直接開啟 `/admin` | 呼叫後端登出成功後導至 `/login`；Session 已撤銷；再進 `/admin` 會被導回登入，不顯示快取的個人資料。 |
| M01-FE-015 | P1 | A 已登入 | 於另一個分頁登入 A；從第一分頁登出；於第二分頁重新請求受保護頁／操作 | 後端撤銷該 Session 後，受保護請求收到未授權並導向登入；若 UI 尚未即時同步，下一次請求必須拒絕，不可沿用已撤銷 Session。 |
| M01-FE-016 | P0 | 測試環境支援受控時鐘或可等待 | 依核准方式驗證 30 分鐘閒置逾時及 24 小時絕對逾時，觸發下一次受保護請求 | 後端拒絕過期 Session，UI 導向 `/login`；不得只以 UI 定時器作為安全判斷。若測試無法等待／安全控制時鐘，標記 Blocked 並由 backend 整合測試補足。 |
| M01-FE-017 | P1 | 登出 endpoint 可安全測試失敗 | 模擬登出服務錯誤（僅核准的測試故障注入） | UI 不假稱登出成功；顯示明確錯誤／重新登入建議。重新載入或再次請求時，是否仍登入以 backend Session 實際狀態判定。 |

### E. 密碼變更

| ID | 優先序 | 前置條件 | 操作 | 預期結果 |
|---|---|---|---|---|
| M01-FE-018 | P0 | A 已登入，已確認帳號恢復流程 | 新密碼與確認密碼不一致提交 | 顯示前端驗證訊息；不呼叫密碼變更 API；欄位仍可修正。 |
| M01-FE-019 | P0 | A 已登入 | 輸入小於 8 字元的新密碼提交 | 前端阻止提交並提示最低長度；不呼叫密碼變更 API。 |
| M01-FE-020 | P0 | A 已登入 | 輸入錯誤目前密碼、符合前端最低長度的新密碼提交 | 顯示目前密碼錯誤或後端政策錯誤；不顯示成功；原密碼仍可登入。不得回顯密碼。 |
| M01-FE-021 | P0 | A 已登入；恢復流程已確認 | 輸入有效目前密碼與符合 backend 政策的新密碼完成變更 | 成功後密碼欄位清空、顯示所有 Session 撤銷與重新登入指引；不留在可繼續操作的舊 Session 畫面。 |
| M01-FE-022 | P0 | M01-FE-021 已成功；A 的其他既有 Session 可用 | 用舊密碼重新登入，再用新密碼登入；使用變更前的其他 Session 重新請求受保護 API | 舊密碼拒絕、新密碼成功；所有既有 Session 均被撤銷並要求重新登入。測試完成後依環境流程恢復／重新配置帳號。 |

### F. 可用性與畫面

| ID | 優先序 | 前置條件 | 操作 | 預期結果 |
|---|---|---|---|---|
| M01-FE-023 | P1 | 登入頁及本人頁可用 | 僅用鍵盤依序 Tab、Shift+Tab、Enter/Space 操作；檢查焦點可見及欄位標籤 | 所有輸入、按鈕及連結可鍵盤到達與操作；焦點順序合理且可見；欄位有可理解標籤；錯誤可被輔助科技辨識（alert/status/live region）。 |
| M01-FE-024 | P1 | 桌面瀏覽器 | 在 390×844 及桌面寬度查看登入頁與 `/admin`，必要時放大文字 | 內容不被裁切、不需水平捲動；雙欄內容在窄螢幕可閱讀；按鈕與表單可操作；錯誤訊息不遮擋控制項。 |
| M01-FE-025 | P2 | 已登入 | 重新整理 `/admin`、使用返回／前進導覽 | 受保護資料重新由 backend 驗證取得；登出或過期後不以瀏覽器快取繞過驗證；導覽不造成重複提交或憑證暴露。 |

## 7. 執行順序

1. 核對環境、revision、API base、測試帳號、資料基準值與恢復流程；任何環境／資料識別不清即停止。
2. 建立乾淨瀏覽器測試 profile，先跑入口與未登入保護（001–002）。
3. 跑登入成功／失敗、表單狀態及 Cookie／CSRF（003–009）。
4. 跑本人資料讀寫與隔離（010–013）。
5. 跑登出、多分頁及 Session（014–017）。
6. 在確認可恢復帳號後執行密碼測試（018–022）；若未核准，不執行並標 Blocked。
7. 跑鍵盤、響應式與重新整理（023–025）。
8. 還原測試帳號資料／密碼、清理本次建立的瀏覽器 profile，確認無未完成的非預期變更；回報結果與缺陷。

## 8. 缺陷判定與證據

### 缺陷記錄欄位

- 案例 ID、Pass/Fail/Blocked、嚴重度、發現時間。
- 環境名稱（不得含秘密）、前端/backend revision、瀏覽器版本、視窗尺寸。
- 重現步驟、預期／實際結果、發生頻率。
- 脫敏截圖或 Network 摘要（URL 路徑、method、status、非敏感錯誤 code）；遮蔽 Email、姓名、電話、Cookie、token、密碼及完整 payload。
- 是否造成資料變更、已採取的安全恢復措施。

### 立即停止條件

- 環境可能是 production 或不能確認測試資料所有權。
- 測試帳號、資料或密碼恢復程序不明。
- 發現跨帳號資料可讀寫、Session 未撤銷仍可存取、敏感資訊出現在 URL／console／錯誤畫面，或 CSRF 保護疑似可繞過。
- 發生非預期資料變更、環境故障或需要擴大請求量才能繼續。

## 9. 測試完成與退出標準

- 所有可執行 P0 案例通過；任何 P0 失敗均不得判定 M01 前端手動整合測試通過。
- P1 案例全部執行，或逐項記錄 Blocked 原因及風險接受人；P2 可依版本風險決定是否執行。
- 無未處理的高嚴重度缺陷；已知限制（尤其 Email 流程、Session 到期等待、服務故障注入）清楚列出。
- 測試帳號及資料已按核准方式恢復；未留下 cookie/token/密碼等秘密於證據或工單。
- 前端 Vitest／typecheck／lint／build 是補充的自動化證據，不取代本計畫的真實瀏覽器與 backend 整合驗證。

## 10. 結果摘要模板

```text
測試日期／執行者：
環境／前端 revision／backend revision：
API base（不含憑證）：
瀏覽器／版本／視窗尺寸：
案例總數：Pass __ / Fail __ / Blocked __ / Not Run __
P0 結果：
缺陷編號與嚴重度：
未執行項目及原因：
測試資料恢復狀態：
結論：Pass / Fail / Conditional Pass
核准人／備註：
```
