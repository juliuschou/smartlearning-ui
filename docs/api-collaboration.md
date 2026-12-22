# 前後端 API 協作流程

## 目的與範圍

這份文件說明前端與後端如何一起確認、記錄、實作及驗收 API 的新增與變更。流程以人工討論和審查為主；目前不包含自動產生 API 說明、程式碼或同步工作的工具。

本專案前端已有共用 API 呼叫工具；配對的 NestJS backend 以 Swagger decorators 動態產生 OpenAPI，權威規格位於 backend `/openapi.json`／`docs/openapi.md`。以下流程仍是協作約定；版本編號及負責人由團隊確認。

## 分工原則

- **前端**說明使用情境、需要的資料與畫面行為，依雙方確認的 API 說明接入功能，並回報實際整合時遇到的差異。
- **後端**說明 API 實際提供的行為、輸入限制、回覆內容、錯誤情況及權限要求，並在行為改變時更新 API 說明。
- **前後端一起**確認 API 說明、相容性、測試方式及上線順序。誰負責維護原始 API 說明、誰負責審查，應在團隊內明確指定。

API 說明應有一個雙方都找得到的權威版本。若說明存放在後端專案或其他位置，前端的改動紀錄應連回該版本，不要在不同地方各自維護互相矛盾的副本。

## 簡短範例：新增課程清單 API

以下只是協作格式示例，`GET /courses` 和欄位內容是假設情境，不代表本專案已有此 API 或已確認這份契約。

| 項目 | 範例內容 |
| --- | --- |
| 目的 | 前端需要顯示可選課程清單。 |
| API | `GET /courses`；需不需要登入由前後端確認。 |
| 成功回覆 | `data` 為課程清單，例如 `[{"id":"c1","name":"自然科學"}]`；完整回覆仍須符合共同確認的格式。 |
| 錯誤情況 | 例如沒有權限時，約定錯誤代碼及畫面要顯示的處理方式。 |
| 相容性 | 新增清單不影響既有 API；若回覆欄位有變，先確認是否會影響已使用該欄位的畫面。 |
| 版本與紀錄 | 在 API 說明中記下這次變更及對應的後端改動；版本編號方式由團隊確認。 |
| 驗收 | 後端提供成功及錯誤範例；前端確認清單顯示與錯誤提示，並記下測試結果。 |

## 一次 API 變更的合作步驟

### 1. 提出需求

提出方先交代要完成的使用情境、預期結果及需要處理的失敗情況。前端提出需求時，描述畫面需要什麼；後端提出變更時，說明原因及受影響的使用方式。

### 2. 動手前先確認 API 說明

前後端一起確認下列事項，並把結論寫在權威 API 說明或可追蹤的改動紀錄中：

- API 的用途、網址和操作方式。
- 是否需要登入、使用者權限或其他憑證。
- 要送出的資料：欄位型態、是否必填、允許的值及範例。
- 成功時會收到的資料、回覆狀態及範例。
- 可能的錯誤：錯誤代碼、代表的情況、是否可重試，以及前端應如何處理。
- 是否牽涉 Cookie、跨站請求保護、重複送出防護或其他特殊標頭。
- 這次變更是否會讓既有呼叫方式失效；若會，如何切換及何時停止支援舊方式。

若有尚未決定的內容，明確標為待確認，不要讓前端或後端各自猜測。

### 3. 記錄版本與變更內容

每次 API 說明變更都要能對應到相關的後端改動，並記下：

- 變更日期或改動識別資訊。
- 改了什麼、為什麼改，以及會影響哪些使用者或畫面。
- 是否仍相容舊用法；不相容時的過渡方式和預計停止支援時間。
- 前端及後端的負責確認者、測試方式和未完成事項。

版本號採用哪種格式由前後端共同選定；目前不要假設本專案已有固定版本規則。若後端另有正式版本號，變更紀錄應沿用並附上可查閱的位置。

### 4. 前後端各自實作並互相交接

- 後端依確認過的說明實作，並提供可供前端核對的實際回覆範例或測試環境資訊。
- 前端依同一份說明更新呼叫資料、資料型別及使用 API 的畫面。
- 前端沿用 `lib/api/client.ts` 的共用呼叫工具處理一般 HTTP 請求，不要在各畫面重複處理共通的請求與錯誤封裝。
- 若實際回覆和說明不同，先記錄差異並請雙方決定要修正實作還是更新說明；不要只在其中一端默默補例外。

### 5. 一起驗收

- **後端確認**：實際回覆符合已確認的 API 說明，成功和失敗情況都符合約定。
- **前端確認**：呼叫成功時畫面能使用回覆資料；錯誤時有合適的處理；需要登入或特殊標頭的情況符合約定。
- **雙方確認**：對照實際請求與回覆範例，確認狀態、資料格式和錯誤處理一致；記錄測試結果及尚未解決的問題。

前端共用 API 呼叫工具的測試可參考 `test/api-client.test.ts`。它驗證共用回覆格式、錯誤處理和請求行為；新增或變更功能時，仍應為該功能補上適合的測試。是否執行連接真實後端的測試，需確認後端測試環境已準備好，並遵循該環境的使用規則。

### 6. 合併與通知

前後端各自完成審查和驗收後再合併。改動說明至少要讓接手者知道：API 說明在哪裡、改了什麼、前端是否需要配合、是否有舊用法即將停止，以及如何確認功能正常。

## 不相容變更的處理

如果欄位、網址、權限或回覆方式的改變會讓既有畫面無法使用：

1. 在實作前標明這是不相容變更及受影響的使用方式。
2. 前後端先確認更新順序，避免後端先移除舊方式而前端尚未更新。
3. 約定過渡方式與停止支援舊方式的時間；若無法同時保留新舊方式，要協調同一個上線時段。
4. 前端更新並驗收後，由後端確認何時可以停止支援舊方式，並在變更紀錄中註明結果。

## 本專案前端現況參考

以下是目前前端程式的實作情況，可作為協商 API 說明時的參考；除非前後端已確認，不能只因前端如此實作，就視為後端已承諾相同規格。

- `lib/api/client.ts` 集中處理 HTTP 請求、登入 Cookie、變更資料時的 CSRF 標頭、錯誤整理及回覆資料拆封。預設 base URL 是 backend origin（目前 auth controller 沒有 `/api/v1` 全域前綴）；部署或測試可用 `NEXT_PUBLIC_API_BASE` 覆寫。
- 標準 API 回覆採 `data`、`error`、`meta.schemaVersion`、`meta.requestId` envelope；現有 Nest auth controller 回傳 raw JSON，因此需在 `apiRequest` 明確使用 `responseFormat: "plain"`，勿假設兩種 wire format 相同。
- 前端 Auth endpoint 封裝位於 `lib/api/auth.ts`，涵蓋 backend OpenAPI 的 CSRF、登入、登出、Session 驗證、本人資料讀取／更新、密碼變更、忘記密碼請求、密碼重設、邀請啟用及更新後 Email 驗證操作。Auth 回覆為 raw JSON（登出／密碼變更／重設／邀請啟用／Email 驗證為 204），不使用標準 envelope；變更操作透過共用 client 傳送 `Origin` 與 `X-CSRF-Token`，session cookie 使用 `credentials: "include"`。Auth service 的變更操作會先呼叫 `/auth/csrf` 並將 token 傳給共用 client；因此不依賴前端 JavaScript 能讀取 backend host-only CSRF cookie。忘記密碼請求回覆不揭露帳號是否存在；實際寄送仍取決於 backend outbox migration 與部署設定。`GET /auth/login-session` 回覆已擴充為 `authenticated` 加上 Session 權限快照的 `roleCodes` 與 `permissionCodes`（backend controller 直接回傳每次呼叫皆重新驗證的快照）；`app/admin/admin-shell.tsx` 以該快照依 READ 權限（M02／M03／M04_READ）過濾管理端側邊選單，選單隱藏僅為 UX，頁面仍以後端 API 權限驗證為權威。
- `lib/api/permissions.ts` 封裝 `GET /permissions`（可選 `moduleCategory`）、`GET /permissions/roles/{roleCode}` 與 `PUT /permissions/roles/{roleCode}`；權限更新的 `permissionCodes` 是完整目標集合，並沿用 CSRF 與 raw JSON 回覆處理。`app/admin/permissions/page.tsx` 已接入目錄查詢、角色映射編輯與完整集合替換；頁面行為追溯見 `docs/M04-acceptance-checklist.md`。
- `test/api-client.test.ts` 驗證共用傳輸行為；`test/auth-api.test.ts` 驗證 Auth service endpoint 與 request shape；`test/roles-api.test.ts` 驗證 Roles service 的三個操作（清單、明細、狀態維護）；`test/permissions-api.test.ts` 驗證權限 API；`test/permissions-page.test.tsx` 驗證 M04 頁面流程。前端頁面及 mock 測試不代表後端已驗證 M04 權限強制、交易原子性、最後管理者併發保護、Session 權限快照或跨模組資源範圍規則。其他功能 API 仍須各自補足適合的 service／呼叫測試。
- Roles 封裝位於 `lib/api/roles.ts`，對齊 backend OpenAPI 的 `GET /roles`、`GET /roles/{roleCode}` 與 `PATCH /roles/{roleCode}/status`；回覆為 raw JSON。V1 僅提供固定系統角色（`SYSTEM_ADMIN`、`TEACHER`）的清單／明細／啟用停用；角色代碼、名稱及描述為唯讀，backend 以 `PUT`／`DELETE` 405 表述，前端未封裝這兩個不可用操作。狀態維護屬變更操作，先呼叫 `/auth/csrf` 取得 token 再送 `PATCH`；需登入 Session 且具 `M02_WRITE` 權限（讀取需 `M02_READ`），403／409（違反停用規則）等錯誤由呼叫端處理。
- M03 老師帳號 API 封裝位於 `lib/api/accounts.ts`，包含 `GET /teachers`（search/status/page/limit/sortBy/sortDirection）、`GET /teachers/{accountId}`、`POST /teachers`、`PATCH /teachers/{accountId}`、`PATCH /teachers/{accountId}/roles`、重新啟用、重發邀請、密碼重設，以及新增的 `POST /teachers/{accountId}/disable`、`GET /teachers/{accountId}/activities`、`POST /teachers/batch`。新增端點與後端 controller/DTO 對齊；本次 backend OpenAPI 匯出、名稱檢查及 client 型別生成檢查均通過。教師管理端點回傳 raw JSON；變更呼叫先取得 `/auth/csrf` token。基本資料 PATCH 需附明細 `updatedAt` 作 `expectedUpdatedAt` 樂觀鎖。`roleCodes` 是完整目標集合（非增量），V1 僅接受 `SYSTEM_ADMIN`／`TEACHER`；後端另驗證權限、帳號/角色狀態、最後有效管理者及自我升權等條件。批次需提供唯一 `Idempotency-Key`；邀請/密碼重設提示不代表郵件已送達或密碼已變更。前端已接入單筆停用及活動彙總 API，批次 UI 尚未完成。M07 控制/作答 handlers 缺失，因此不能宣稱終止活動後已端到端阻止後續控制/作答。前端不維護 OpenAPI 副本。
- 題庫 API 封裝位於 `lib/api/question-sets.ts`，對齊 backend OpenAPI 的 12 個 `/question-sets` endpoint：清單（`search`/`topic`/`tag`/`deleted`/`page`/`limit`/`sortBy`/`sortDirection`）、明細、建立、PATCH 更新、DELETE 軟刪除、restore、copy、PUT 完整標籤集合、新增／整題取代／刪除題目。回覆為 raw JSON，明細與摘要共用 `QuestionSetDetail`／`QuestionSetSummary` 型別；變更操作先取得 `/auth/csrf` token。`tags` 與 `roleCodes` 同為完整集合（原子重設）；選項規則（單選／多選／投票至少 2 個非空且不重複選項；投票不設正解；開放式文字不提供選項）由後端驗證。`/admin/question-sets` 頁面已接入全部 12 個端點（清單搜尋／篩選／排序／分頁、建立、軟刪除／復原／複製、標籤完整集合、題目 CRUD），頁面行為追溯見 `docs/M05-acceptance-checklist.md`；service 封裝測試為 `test/question-sets-api.test.ts`，頁面測試為 `test/question-sets-page.test.tsx`。
- 教學活動 API 封裝位於 `lib/api/activities.ts`，對齊 backend OpenAPI 的 11 個 `/activities` endpoint：清單（`page`/`limit`/`status`）、明細、建立（`POST /activities`，需 `Idempotency-Key`）、start／end、PATCH settings、grouping confirm 及 unlock-rebuild（TEAM 重建需 2 至 10 個不重複隊名）、join-information 建立／輪替（需 `Idempotency-Key`）與 revoke。回覆為 raw JSON（revoke 為 204 無內容）；變更操作先取得 `/auth/csrf` token。清單／明細／start／end／settings／grouping 回覆共用 `ActivityDetail`／`Activity` 型別（明細另含可為 null 的 `joinInformation`）。所有操作需登入 Session（`sl_session`）；權限由後端驗證。service 封裝測試為 `test/activities-api.test.ts`，頁面測試為 `test/activities-page.test.tsx`。`app/admin/activities` 頁面已接入清單（狀態篩選／分頁）、建立（選用本人題庫＋`Idempotency-Key`；模式欄位不在 `CreateActivityDto`，預設 INDIVIDUAL+NONE 由後端套用）、start／end、PATCH settings（模式相容性前端先行本地檢查，後端仍為權威）、grouping confirm／unlock-rebuild、join-information 建立／輪替／撤銷；`CreateActivityDto` 未提供暱稱／匿名／計分選項欄位，因此頁面未呈現該等設定。前端不做 PIN 唯一性、模式鎖定或併發驗證，一律以後端 409／錯誤契約為準。

如需調整共用請求工具的行為，應另外確認對其他 API 呼叫的影響；單一功能的資料欄位變動通常應在該功能的型別與呼叫處理，不要因此不必要地改動共用工具。

## 本次範圍不包含

本文件只整理人工協作流程，不新增 API 自動產生、型別同步、程式碼產生、CI 檢查或其他自動化。若團隊日後希望採用這些做法，應另行確認需求、工具及維護責任。
