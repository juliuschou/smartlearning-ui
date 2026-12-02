# Task: 同步 Roles API 與後端 OpenAPI 契約

## Acceptance criteria
- [x] 依 backend 匯出的 OpenAPI（`dist/openapi.json`）新增 Roles endpoint 封裝，型別對齊 `RoleResponseDto`／`RoleDetailResponseDto`／`UpdateRoleStatusDto`。
- [x] 變更操作（PATCH 狀態維護）沿用共用 client 的 CSRF 行為。
- [x] 以 fetch mock 測試 request shape 與回覆拆封；無需啟動後端。
- [x] 更新 `docs/api-collaboration.md` 的前端現況說明。

## Checklist
- [x] 執行 `npm run openapi:export` 並確認 names/client 檢查通過。
- [x] 新增 `lib/api/roles.ts` 與 `test/roles-api.test.ts`。
- [x] 執行測試與 scoped typecheck、lint。

## Results
- 後端匯出：14 個 endpoint（Auth 9 + Roles 5）；`openapi:names:check` 與 `openapi:client:check` 通過（backend build 產出，未提交）。
- Roles guard：`AuthSessionGuard`（需登入）；全域 `CsrfGuard` 對非 GET 套用 origin + double-submit 檢查，故 PATCH 需先取 `/auth/csrf`。
- 新增 `lib/api/roles.ts`（`listRoles`、`getRole`、`updateRoleStatus`）與 `test/roles-api.test.ts`；`docs/api-collaboration.md` 補上 Roles 現況。
- `npm test -- --run`：通過，7 個測試檔共 43 項測試。
- Scoped typecheck（暫存 tsconfig 檢查 `lib/api/**` 與本次測試）：通過，驗證後刪除暫存設定。
- `npm run lint:check`：通過，無新增問題。

# Task: M02 角色管理前端

## Acceptance criteria
- [x] 依 M02 固定角色清單／明細及唯讀權限資料，提供狀態啟停用與安全錯誤處理。
- [x] 不新增角色資料編輯、刪除或 M03 帳號角色指派；明確呈現 M03／M04 責任界線。
- [x] 對照 22 個驗收情境逐一記錄前端可驗收與後端／跨模組驗收界線，見 `docs/M02-acceptance-checklist.md`。

## Checklist
- [x] 確認 M02 規格、雛形追溯、現有 Roles API 與錯誤碼。
- [x] 新增 `/admin/roles` 角色清單、明細與狀態維護畫面，並由管理端提供入口。
- [x] 新增角色頁測試及 22 情境驗收追溯表。
- [x] 角色頁目標測試、全套測試、typecheck、lint、production build（focused 9/9；全套 52/52；其餘檢查通過，見 Results）。
- [x] 最終檢查 diff 與既有未提交變更（保留原有 Roles API 文件／測試及 API 協作文件修改）。

## Working notes
- Auth session 目前只驗證登入、不提供權限碼；角色 API 後端實際檢查 `M02_READ`／`M02_WRITE`。前端處理 401／403，不依賴虛構的 session 權限欄位。
- Role detail DTO 不包含帳號指派清單，頁面不造假並引導至 M03。
- Session／Token 撤銷、最後角色／最後管理者保護、並行原子性與 M03 指派交易屬後端／跨模組驗證，非 UI 測試可證明。

## Results
- `/admin/roles` 提供固定角色清單、明細與唯讀 M04 權限摘要；狀態變更沿用已存在的 CSRF-enabled Roles API，提供確認、pending、成功刷新及 401／403／409／503 錯誤處理。管理端 `/admin` 新增入口；不新增 M03 指派或角色資料編輯／刪除操作。
- 新增 `docs/M02-acceptance-checklist.md`，逐一追溯規格第 4 節 22 個情境，區分 UI 可驗收與後端／跨模組保證。API 未提供指派帳號清單，UI 明示不回填假資料並引導至 M03。
- `npx vitest run test/roles-page.test.tsx`：PASS，1 個檔案／9 項測試；`npm test -- --run`：PASS，8 個檔案／52 項測試。
- `npm run typecheck`、`npm run lint:check`、`npm run build`：PASS；build 包含 `/admin/roles`。`git diff --check`：PASS。
- Vitest 僅有既有 Vite config loader 警告（`vitest.config.ts` ESM 語法由 CommonJS 載入）；無測試失敗。
- 未以 UI 測試宣稱後端權限強制、停用憑證全量撤銷、M03 指派交易原子性或最後管理者併發保護已驗收；其餘後端／跨模組項目見驗收追溯表。

# Task: 同步後端 M03 老師角色指派 OpenAPI 契約

## Acceptance criteria
- [x] 新增 `PATCH /teachers/{accountId}/roles` 前端 API service，request/response 型別依後端 DTO。
- [x] service 測試涵蓋路徑、完整 `roleCodes` 集合、CSRF headers、raw JSON 回覆及後端錯誤傳遞。
- [x] 更新 API 協作文件，修正 Roles 權限碼並記錄 M03 endpoint 條件。
- [x] 完成前端 targeted tests、typecheck、lint；檢查 diff。後端既有 OpenAPI JSON 的 name check 與 openapi-typescript 暫存輸出檢查通過；重新匯出未執行，因需覆寫現有 backend dist 產物。

## Progress / Results
- 新增 `lib/api/accounts.ts` 與 `test/accounts-api.test.ts`；協作文件補上 M03 PATCH 契約並將 Roles 權限描述修正為 runtime 使用的 `M02_READ`／`M02_WRITE`。
- 現有 backend `dist/openapi.json` 已包含 `PATCH /teachers/{accountId}/roles` 與 DTO schemas；`openapi:names:check` 通過，`openapi-typescript` 成功將規格輸出到臨時檔。重新執行 `openapi:export` 因工具拒絕覆寫該既有產物而停止，尚未重新生成。
- `npx vitest run test/accounts-api.test.ts`：PASS（1 個檔案／3 項測試）；另合併執行 Roles API／頁面及 Accounts API 相關測試：PASS（3 個檔案／14 項測試）。`npm run typecheck`、`npm run lint:check`：PASS。僅有既有 Vite config loader 警告。
- `git diff --check`：PASS。未以前端測試宣稱後端權限強制、自我升權防護或資料庫交易完整性已驗收。

# Task: M03 老師維護與管理前端

## Acceptance criteria
- [x] 新增正式前端頁面，依 M03 spec／prototype 實作具有後端契約支持的教師管理功能；UI 不使用虛構或記憶體 seed 資料冒充服務資料。
- [x] 將清單／搜尋／分頁排序、建立與欄位驗證、編輯、詳細資料、啟停用與憑證撤銷、邀請／密碼重設、角色指派、活動彙總、刪除＝停用、批次，以及權限/失敗/一致性等 39 個驗收情境逐項追溯，記錄前端可驗證與後端/跨模組界線（完整功能尚未全數可實作）。
- [x] 使用已有 API 契約處理 session 確認、欄位錯誤、提交中、成功/失敗及重複提交；失敗不樂觀改變資料。清單／搜尋空狀態因缺少目錄 API 尚不可驗收。
- [x] 驗證可執行的 M03 頁面與 API 行為；對照清單逐項記錄結果，不宣稱 UI 能證明後端安全／交易保證。

## Checklist
- [x] 核對 M03 spec、雛形 README/app.js、Next.js 16.3.1 App Router 文件、現有 API 及相鄰管理頁面。
- [x] 新增後端已支持的教師管理 API service（POST 新增、沿用既有 PATCH 角色完整集合），沿用共用 client 與 CSRF 流程。
- [x] 新增 `/admin/teachers` UI：建立老師（名稱、帳號名稱、Email、可選電話、預設 TEACHER），僅對本次新增且已知初始 TEACHER 角色的帳號提供角色指派；無老師目錄／明細 API 時不對狀態未知的既有帳號送完整集合。
- [x] 新增 API service／頁面測試，覆蓋欄位驗證、成功、重複資料衝突、登入過期、最後管理者衝突與完整角色集合行為；403/503 使用共用錯誤映射，未另建逐狀態頁面測試。
- [x] 新增 M03 驗收追溯文件；更新管理頁入口並記錄無 API 支持的需求及服務限制。
- [x] 目標測試、全套測試、typecheck、lint、production build、git diff --check。

## Working notes
- Next.js 16.3.1 App Router 新 route 使用 `app/admin/teachers/page.tsx`；依已安裝文件 `node_modules/next/dist/docs/01-app/01-getting-started/03-layouts-and-pages.md`。
- 後端 OpenAPI 說明位於 sibling backend `docs/openapi.md`；controller 現有 `POST /teachers` 和 `PATCH /teachers/{accountId}/roles`。建立只回傳 accountId/status/name/accountName/email/roles/inviteExpiresAt，且目前只建立 TEACHER 角色；後端文件明示 invitation outbox 寄送仍待驗證。PATCH 接受非空完整 roleCodes；無清單/明細/狀態/編輯/邀請重發/管理者重設/活動/批次 API。
- `/admin/roles` 明示 M03 為角色指派唯一入口；UI 隱藏不是授權安全邊界。角色 API 只允許 `SYSTEM_ADMIN`／`TEACHER`，且建立時 API 固定派 TEACHER。
- Spec accountName mutability is unresolved in the behavior details; backend currently only accepts it at creation, so frontend will not offer edit.

## Results
- 新增 `/admin/teachers`：使用真實 `POST /teachers` 建立老師、前端驗證姓名/帳號名稱/Email/電話；對本次建立、已知初始 TEACHER 的帳號提供完整集合角色 PATCH，呈現成功、衝突、載入與服務錯誤，不以 seed/mock 假裝完整目錄。
- `lib/api/accounts.ts` 新增 CSRF 保護的 `createTeacher`，沿用既有 `replaceTeacherRoles`。
- `docs/M03-acceptance-checklist.md` 依需求文件 39 個 Gherkin 情境逐項追溯，註明前端/後端/跨模組驗收界線。現有後端缺少清單搜尋、明細、編輯、帳號狀態、重邀、管理者重設、活動報表、批次 API，因此完整 M03 尚未通過驗收；邀請 outbox 真實寄送亦尚待整合驗證。
- focused `npx vitest run test/accounts-api.test.ts test/teachers-page.test.tsx`：PASS，2 檔／11 項。`npm test`：PASS，10 檔／63 項；`npm run typecheck`、`npm run lint:check`、`npm run build`：PASS。僅有 Vitest/Vite 設定載入 ESM/CommonJS 的非阻斷警告。`git diff --check`：PASS。未跑 browser/backend integration，後端服務未作為此驗證範圍。

# Task: Sync teacher management UI with live OpenAPI

## Acceptance criteria
- [x] Align teacher API services and management UI with `http://localhost:3000/openapi.json`.
- [x] Cover supported listing, detail, update, role assignment, reactivate, invitation resend, and admin password-reset operations without inventing unavailable APIs.
- [x] Correct M03 acceptance notes about currently available backend endpoints.
- [x] Add focused API/UI regression tests and run verification.

## Checklist
- [x] Reconfirm live OpenAPI routes, query/body/response shapes, CSRF requirements, and error semantics.
- [x] Extend `lib/api/accounts.ts` with typed wrappers using existing client/CSRF conventions.
- [x] Update `/admin/teachers` for real list/search/pagination/detail and supported mutations, including loading/empty/error states.
- [x] Update focused tests and M03 acceptance checklist.
- [x] Run targeted tests, full test suite, typecheck, lint, build, and `git diff --check`.

## Working notes
- Live spec is OpenAPI 3.0.0, `SmartLearning Backend API` 0.0.1; teacher routes match backend-generated `dist/openapi.json`.
- Backend contract is authoritative; do not add a duplicate OpenAPI artifact to the frontend.
- Do not claim support for deactivate, activity reports, or batch operations: no such routes were found in the live contract.
- Role replacement accepts a complete role set. Fetch current detail before submitting to avoid overwriting unobserved roles; update uses `expectedUpdatedAt`.
- Resend invitation/password reset responses indicate queued/accepted handling, not delivery or completed password change.

## Results
- `http://localhost:3000/openapi.json` was confirmed as the authoritative live backend spec (OpenAPI 3.0.0, version 0.0.1); its teacher routes matched backend-generated `dist/openapi.json`.
- Extended `lib/api/accounts.ts` with typed wrappers for listing/search/pagination/sort, detail, optimistic-lock profile update, create, complete role-set replacement, reactivate, invitation resend, and admin password reset. All management mutations use the shared CSRF flow and raw JSON response handling.
- Reworked `/admin/teachers` to use the real list/detail APIs and expose supported actions with loading, empty, error, and pending states. It does not provide unsupported disable/activity/batch actions; disabled accounts cannot be role-updated or password-reset from this UI. Reset/resend messages do not claim delivery or completion.
- Updated `docs/M03-acceptance-checklist.md` and `docs/api-collaboration.md` to reflect the live contract; no duplicate OpenAPI snapshot added. Preserved historical task notes in `tasks/todo.md` and recorded a task-tracker preservation lesson.
- `npx vitest run test/accounts-api.test.ts test/teachers-page.test.tsx`: PASS (2 files, 22 tests). `npm test`: PASS (10 files, 74 tests). `npm run typecheck`, `npm run lint:check`, and `npm run build`: PASS. Build produced 10 static routes. Only the existing non-blocking Vite config-loader warning appeared.
- `git diff --check`: PASS.

# Task: 2026-11-29 M03 frontend completion against spec and prototype

## Acceptance criteria
- [x] Integrate disable/delete-as-disable, teacher activity aggregate, and batch APIs without client-side data simulation.
- [x] Provide confirmations, activity summaries, batch selection/outcomes, and safe same-request retry while retaining server-authoritative results.
- [ ] Add broader UI coverage for batch retries, confirmation, request races, eligibility failures, and report privacy fields.
- [x] Update M03 scenario traceability based on current backend/API/UI implementation and explicit M07 limitation.

## Working notes
- Teacher API now includes list/search/paging/sort, detail, create, edit, role replacement, reactivation, resend invitation, password-reset, disable, activity summaries, and batch request.
- Batch UI selection is limited to 100 accounts on the current page. Failed requests retain the exact request body and idempotency key for explicit retry.
- Detail/activity requests use an incrementing request identity to prevent stale responses from replacing a newer selection.
- Backend implementation of M07 stop/answer handlers remains absent; ENDED state alone does not prove subsequent control/answer requests are rejected.
- Database-backed backend tests are not run: backend test setup may invoke `migrate deploy`; user authorization and a fresh isolated disposable DB are required first.

## Results
- Added CSRF-protected disable and batch API wrappers plus paginated teacher activity wrapper; batch sends `Idempotency-Key` via the shared client.
- Teacher page now supports single-account disable confirmation, paginated aggregate activity/question summaries, current-page batch selection (1–100), four batch operation choices, role selection, whole-batch result messaging, and exact body/key retry after errors. It avoids displaying individual answers, scores, or leaderboard entries.
- Fixed stale detail/activity response overwrite by clearing prior summaries and ignoring responses from older selection requests.
- Updated M03 checklist and API collaboration notes; 39 normative scenarios retained. OpenAPI docs now note M07 control/answer enforcement as an integration blocker.
- Backend `npm run typecheck`: PASS. Backend `npm run openapi:export`, `npm run openapi:names:check`, and `npm run openapi:client:check`: PASS. Backend `npm run lint:check`: FAIL due to Prettier formatting diagnostics across changed files; automatic formatter overwrite was denied by the execution policy, so source was left intact. Backend account tests remain blocked pending explicit DB-test approval and isolated disposable DB preflight.
- Frontend `npx vitest run test/accounts-api.test.ts test/teachers-page.test.tsx`: PASS (2 files/27 tests); `npm run typecheck`: PASS; `npm run lint:check`: PASS; `npm run build`: PASS (Next.js compiled and generated 10/10 pages). The last batch-control message-clear adjustment was followed by another targeted run: PASS (2 files/27 tests). Only the existing Vite CommonJS/ESM config warning appeared on Vitest. `git diff --check` in both repositories: PASS. No DB, migration, Docker, commit, push, or deployment was performed.

## 2026-11-30 老師邀請啟用頁

- [x] 新增公開 `/invite`，僅在明確提交後使用既有 CSRF 契約啟用帳號。
- [x] 加入 fragment、表單、重複送出與錯誤回覆的 mock 驗收。
- [x] 驗證 auth 測試（26/26）、指定檔案 lint、typecheck 與 `git diff --check`。

範圍：前端頁面與 API 呼叫；不變更環境、資料庫或實際寄信。

結果：`app/invite/page.tsx` 與 `lib/api/auth.ts` 已接通 mock 驗收。未執行真實啟用或 SMTP 寄信。
