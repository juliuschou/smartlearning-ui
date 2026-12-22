# Task: 同步 Activities API 與後端 OpenAPI 契約（2026-12-15）

## Acceptance criteria
- [x] 依 live backend `http://localhost:3000/openapi.json`（版本 0.0.1，2026-12-15 取得）新增 11 個 `/activities` endpoint 封裝，型別對齊 `ActivityResponseDto`／`ActivityDetailResponseDto`／`CreateActivityDto`／`UpdateActivitySettingsDto`／`RebuildGroupingDto`／`JoinInformationResponseDto`。
- [x] 變更操作沿用共用 client 的 CSRF 行為；建立活動與 join-information 提供 `Idempotency-Key`。
- [x] 以 fetch mock 測試 request shape、204 拆封與錯誤傳遞；無需啟動後端（另有 live spec 對照）。
- [x] 更新 `docs/api-collaboration.md` 的前端現況說明。

## Checklist
- [x] 新增 `lib/api/activities.ts` 與 `test/activities-api.test.ts`。
- [x] 目標測試、全套測試、typecheck、lint、`git diff --check`。

## Results
- `npx vitest run test/activities-api.test.ts`：PASS（7 項）；`npx vitest run`：PASS（16 檔／140 項）。`npm run typecheck`、`npm run lint:check`：PASS。
- 活動管理頁面尚未接入此封裝；未以前端測試宣稱後端權限或分組一致性已驗收。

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

## 2026-12-11 Sync remaining API services with live OpenAPI

### Acceptance criteria
- [x] Align missing service wrappers/types with `http://localhost:3000/openapi.json`.
- [x] Cover email verification and permissions catalog/role mapping endpoints with focused tests.
- [x] Update API collaboration docs to reflect service availability without claiming UI integration.

### Checklist
- [x] Confirm live schema and compare existing API service coverage.
- [x] Add `verifyEmail` and Permissions service operations.
- [x] Add service tests and update collaboration documentation.
- [x] Run focused tests, typecheck, lint, and diff check.

### Working notes
- Backend owns the OpenAPI spec; frontend service wrappers/types are handwritten.
- Shared transport already supports plain 204 responses and CSRF; do not change it.

### Results
- Added `verifyEmail` with CSRF-protected `POST /auth/email/verify` and `204` handling; added `lib/api/permissions.ts` wrappers/types for permission catalog lookup and complete role-permission mapping replacement.
- Added targeted auth and permissions service tests; updated `docs/api-collaboration.md`. No OpenAPI snapshot or generator added, and no UI integration is implied.
- `npx vitest run test/auth-api.test.ts test/permissions-api.test.ts`: PASS (2 files, 6 tests). `npm run typecheck`: PASS. `npm run lint:check`: PASS. Only the existing non-blocking Vitest Vite-config CommonJS/ESM warning appeared.
- Contract review found no concrete mismatch against the current local OpenAPI; `git diff --check`: PASS. Full repository test suite was not run.

# Task: 2026-12-11 M04 role-permission management UI

## Acceptance criteria
- [x] Implement M04 UI using the existing permissions API service, without seed/mock data or invented role/permission APIs.
- [x] Support only fixed SYSTEM_ADMIN / TEACHER roles; browse module catalog, edit assignable permissions, and submit one complete permission set atomically through the existing API contract.
- [x] Keep P1 disabled / non-assignable permissions visible but unselectable; preserve M02 role ownership and M03 account-role assignment boundaries.
- [x] Trace M04 acceptance scenarios to frontend-verifiable behavior and backend/cross-module guarantees in `docs/M04-acceptance-checklist.md`.
- [x] Verify targeted tests, full tests, typecheck, lint, production build, and `git diff --check`.

## Working notes
- Existing uncommitted auth, permissions service/test, API collaboration doc, and task history predate this UI work; preserve them.
- M04 backend authorization, last-administrator atomicity, session snapshots, fail-closed API behavior, resource ownership, and seed/migration idempotency cannot be proven by frontend tests.
- Next.js 16.3.1 App Router conventions were checked in the installed `node_modules/next/dist/docs/01-app/01-getting-started/03-layouts-and-pages.md`.

## Results
- Added `/admin/permissions` with live catalog and role-mapping API integration, fixed V1 role choices, module filtering, assignment/effective states, disabled/non-assignable permissions, full-set confirmation and save, and safe load/save error handling. Added the management landing-page entry.
- Added `docs/M04-acceptance-checklist.md` mapping requirements and prototype behaviors to frontend-verifiable items versus backend/cross-module guarantees; updated API collaboration documentation without claiming the UI proves backend security guarantees.
- `npx vitest run test/permissions-page.test.tsx test/permissions-api.test.ts`: PASS (2 files, 13 tests). Broader M04+auth target `npx vitest run test/auth-api.test.ts test/permissions-api.test.ts test/permissions-page.test.tsx`: PASS (3 files, 16 tests).
- `npm test -- --run`: PASS (12 files, 106 tests). `npm run typecheck`, `npm run lint:check`, `npm run build` (12/12 static pages), and `git diff --check`: PASS.
- Vitest emitted the existing non-blocking warning about ESM syntax in `vitest.config.ts` loaded as CommonJS. No backend/database or browser integration verification was performed; M04's server-side authorization, atomicity, concurrent last-admin protection, Session snapshots, and resource boundaries remain backend acceptance items.

# Task: 2026-12-11 Align admin UI layout with prototype

## Acceptance criteria
- [x] Admin routes share a persistent prototype-inspired dark navy navigation shell with clear active route state.
- [x] Keep existing URLs, content, API interactions, logout/auth handling, and backend authorization unchanged.
- [x] Interactive navigation links point only to available routes; the prototype P1 placeholder is non-interactive. Do not assume frontend session permission claims.
- [x] Desktop and narrow-screen layouts are keyboard accessible and do not cause horizontal overflow.
- [x] Verify focused tests, full tests, typecheck, lint, build, and diff check; manually inspect if app launch is available.

## Working notes
- Prototype shell reference: `docs/智學互動平台/80_系統雛形/assets/app.js` `renderShell` and `assets/style.css` `.app` / `nav.side`; desktop sidebar is 232px, and navigation becomes sticky/horizontal at 900px.
- Existing frontend design tokens in `packages/ui-styles/base.css` already match prototype colors and focus ring.
- The browser session contract does not expose reliable M04 permission codes; do not implement guessed permission-based nav filtering.

## Results
- Added a shared `/admin` route shell with the prototype’s 232px dark navy desktop sidebar, gold active-page marker, brand, account/footer logout, and disabled P1 system-settings entry. Added a compact sticky, wrapping navigation at the prototype’s 900px breakpoint; current route is exposed with `aria-current="page"` and a skip-to-content link.
- Wrapped `/admin`, `/admin/roles`, `/admin/permissions`, and `/admin/teachers`; removed redundant per-page route links and moved logout into the shared shell while preserving the existing logout API, 401 handling, retryable failure message, page content, and URLs. No permission-based nav filtering was added because the frontend session does not provide permission claims.
- Added `test/admin-shell.test.tsx` for route-aware navigation, nested active state, content preservation, accessible nav/skip link, logout redirect, and safe logout error. Updated the auth page logout test to render the admin page inside the real shared shell.
- Visual review via the existing local dev server: desktop (1440×960) and mobile (390×844) screenshots show the prototype-inspired shell and responsive wrapping; no horizontal overflow observed. The port-3011 launch attempt detected the repository’s existing Next.js dev-server lock, so the existing server was used and left running.
- Focused tests: PASS (4 files, 37 tests). `npm test -- --run`: PASS (13 files, 110 tests). `npm run typecheck`, `npm run lint:check`, `npm run build` (12/12 static pages), and `git diff --check`: PASS.
- Existing non-blocking Vitest warning remains: `vitest.config.ts` uses ESM syntax while loaded as CommonJS.

# Task: 2026-12-12 依權限顯示管理端側邊選單

## Acceptance criteria
- [ ] `GET /auth/login-session` 回覆加入 `roleCodes` / `permissionCodes`（來自 session permission snapshot）。
- [ ] AdminShell 依 READ 權限過濾側邊選單：M03_READ→老師維護、M04_READ→角色與功能對應、M02_READ→角色管理；個人資料與帳號安全永遠顯示。
- [ ] 測試驗證：後端 integration、前端 admin-shell 與 auth-api 測試通過。

## Checklist
- [x] 後端：controller/dto/Swagger 更新 + openapi 三項檢查 + integration 測試。
- [x] 前端：型別擴充 + shell 過濾 + 測試更新。

## Results
- 後端 `GET /auth/login-session` 回覆改為 `authenticated` + Session 權限快照 `roleCodes`/`permissionCodes`（`validateSession` 原本就取回 `TouchedSession.permissionSnapshot`，controller 直接收 `@Req()` 回傳；補上初版遺漏的 `@Req()` 才通過 integration）。DTO：`LoginSessionResponseDto`（`src/auth/account.dto.ts`）；controller：`src/auth/auth.controller.ts`。
- 測試：`test/auth.integration-spec.ts`（TEACHER fixture，斷言 9 個權限碼精確集合）、`src/auth/auth.controller.spec.ts` 更新。backend unit 32 檔 229 測試全過；integration 3/3 過（disposable run 20261212121655-48704578，事後 assert-integration 確認 fixture 清除、0 rows；已 db:test:down）。openapi export/names/client 三項檢查通過。
- 前端：`lib/api/auth.ts` 型別擴充；`app/admin/admin-shell.tsx` 依 READ 權限（M03/M04/M02_READ）過濾 nav，快照載入中先只顯示不需權限項目，載入失敗（含 401）維持最小顯示；「個人資料與帳號安全」永遠顯示；P1 佔位不變。
- 測試更新：`test/admin-shell.test.tsx`（新增 2 個權限過濾案例）、`test/auth-pages.test.tsx`、`test/roles-page.test.tsx`、`test/permissions-page.test.tsx` mock session 補欄位。前端全套 13 檔 112 測試過；tsc --noEmit、lint:check 過。
- 文件：`docs/api-collaboration.md` 補 login-session 擴充與 shell 過濾行為。

# Task: 2026-12-13 M05 題庫管理前端（/admin/question-sets）

## Acceptance criteria
- [x] 依 M05 規格與雛形 teacher 視角示意圖接入 `/admin/question-sets`，使用既有 12 個題庫 API 封裝，不虛構 API 或 seed 資料。
- [x] 清單：搜尋／主題／標籤篩選、更新時間／名稱排序、分頁（每頁 20、上限 100）、顯示已軟刪除（回收桶視圖＋復原）、軟刪除與複製（confirm ＋後端回傳副本名）。
- [x] 編輯器：建立／維護題庫（名稱必填 trim；主題／描述選填；標籤以空白分隔完整集合 PUT）、題目 CRUD 與四種題型（單選恰一正解、多選 ≥1；投票至少 2 個選項但不設正解；開放式文字免選項），前端驗證鏡射後端 question-type-rules，驗證失敗不送 API、原內容不變。
- [x] 權限 UX：M05_READ 過濾側邊選單；無 M05_WRITE 時隱藏建立／刪除／復原與題目編輯；401 轉登入、403／404／400／422／503 錯誤映射；頁尾註明按鈕顯示不是安全邊界。
- [x] 追溯表 `docs/M05-acceptance-checklist.md`；`docs/api-collaboration.md` 更新題庫段落。

## Results
- 新增 `app/admin/question-sets/page.tsx`；`app/admin/admin-shell.tsx` 加入 M05_READ 選單項。
- 新增 `test/question-sets-page.test.tsx`（14 項）、更新 `test/admin-shell.test.tsx`（+1 案例並補 M05_READ 至 allReadPermissions）。測試過程修出兩個真實 bug：清單查詢 read 時 search 使用 stale closure（改以 ref 讀即時值）、題目表單缺 `questionType` select（導致整題取代時題型固定回單選）。
- 全套 `npm test -- --run`：15 檔 131 測試通過；`typecheck`、`lint:check`、`build`（13 靜態頁含 /admin/question-sets）：通過。`git diff --check`：通過。
- 未以前端測試宣稱後端權限強制、擁有者檢查、快照不可變、併發最後提交者勝或 fail-closed 已驗收；詳見追溯表。

# Task: 2026-12-14 初步修正投票題 400（後續需求確認已取代）

## Acceptance criteria
- [x] 投票題依 API 契約不提供選項，送出 `options: []`。
- [x] 新增投票題回歸測試；單選／多選既有行為維持。
- [x] 修正題型提示與 M05 驗收追溯說明。
- [x] 執行目標測試、typecheck、lint 與 diff check。

## Working notes
- 截圖顯示 `POST /question-sets/:id/questions` 回 400；UI 原先將 VOTE 納入必填選項集合，而 `lib/api/question-sets.ts` 的 payload 註解明定投票題不提供選項。
- 後端實作不在此 repo；以現有 API client 契約為準，不臆測後端錯誤訊息。

## Results
- 此次前端驗證通過但產品需求判讀錯誤：依既有 backend 規則隱藏投票選項，使用者截圖確認投票仍須提供可選選項。本次決策已改為前後端同步允許投票選項；見下方後續任務。

# Task: 2026-12-14 投票題支援可選選項

## Acceptance criteria
- [x] VOTE 至少有 2 個不重複非空選項且不設正解；OPEN_TEXT 仍不接受選項。
- [x] 前端投票表單可輸入選項，payload 將每項標記 `isCorrect: false`。
- [x] Backend rules、DTO/OpenAPI、unit tests 與 HTTP integration assertion 同步新契約。
- [x] UI 文案、API 註解與 M05/API 協作文件同步。
- [x] 執行 backend/frontend focused tests、typecheck/lint、OpenAPI checks、diff checks；DB integration 僅使用全新隔離 disposable DB。

## Working notes
- 使用者確認投票題需要供學員選擇的選項，但不設標準答案。
- 現有 backend 純函式 `validateQuestionInput` 和 DTO 明確拒絕 VOTE options；既有 DB 存取透過 question_option 表，規劃不需 schema change。
- Backend repo 有多處既存未提交變更；只碰必要題型 rules / DTO / tests，不重置或改動其他變更。

## Results
- Frontend：投票題可輸入至少 2 個選項；無正解控件，payload 每個選項明確送 `isCorrect: false`；開放式文字仍不提供選項。新增新增／編輯投票題回歸測試。
- Backend：`validateQuestionInput` 接受 VOTE 至少兩個非空、不重複選項，拒絕任一 `isCorrect: true`；OPEN_TEXT 仍拒絕選項。Swagger DTO 說明與 HTTP integration assertions 同步。
- `npx vitest run test/question-sets-page.test.tsx`: PASS（16 tests）；`npm run typecheck` 與 `npm run lint:check`: PASS。
- Backend `npx jest src/question-sets/question-type-rules.spec.ts --runInBand`: PASS（8 tests）；`npm run typecheck`、題型檔 scoped ESLint、`npm run openapi:export`、`npm run openapi:names:check`、`npm run openapi:client:check`: PASS。
- 前端 `git diff --check` 及 backend 本次題型檔 scoped diff check：PASS。整個 backend working tree 的 diff check 仍指出既有 `tasks/todo.md:31` EOF 空白行；該檔為開始前已修改內容，本次未碰觸。
- Backend DB integration 未執行：本次未建立全新隔離 disposable DB；integration assertion 已更新但尚未實際跑過。

# Task: M06 教學活動管理前端頁面（2026-12-15）

## Acceptance criteria
- [x] 新增 `app/admin/activities/page.tsx`：活動清單（狀態篩選、分頁 20／上限 100、建立時間新到舊由後端排序）、建立活動（名稱必填、日期／主辦單位選填、選用本人題庫、附 Idempotency-Key）、模式設定（相容組合驗證）、TEAM 分組參數（條件顯示）、分組確認／解鎖重建、加入資訊（建立／輪替／撤銷）、開始／結束活動（結束不可恢復、重複結束冪等）。
- [x] 建立時不指定 grouping／leaderboard（CreateActivityDto 不含此欄位；預設 INDIVIDUAL+NONE 由後端套用），建立後如需變更走 PATCH /settings。
- [x] admin-shell 導覽加入「教學活動管理」（M06_READ）；按鈕顯示不以為安全邊界。
- [x] `test/activities-page.test.tsx`：request 互動、相容性驗證、錯誤處理與未登入導向登入頁。
- [x] 驗證：vitest 測試、typecheck、lint；更新 docs/api-collaboration.md。

## Results
- 新增 `app/admin/activities/page.tsx`：清單（狀態篩選／分頁 20／上限 100）、建立活動（名稱必填、題庫必選、附 Idempotency-Key；建立成功提示預設模式）、活動設定（模式相容性本地檢查 `isCompatibleMode`，409 錯誤碼對應訊息）、TEAM 條件分組參數與 confirm／unlock-rebuild、加入資訊建立／輪替／撤銷、start／end（結束附確認、提示冪等）。
- 導覽：`app/admin/admin-shell.tsx` 加入「教學活動管理」（M06_READ）。M06_WRITE 停用時僅顯示檢視；按鈕顯示不以為安全邊界。
- 測試：`test/activities-page.test.tsx` 14 項（相容性規則、建立附 Idempotency-Key、本地驗證不發請求、MODE_LOCKED 409、開始／結束確認、加入資訊整組輪替／撤銷、403／未登入處理）。
- 驗證：`npx vitest run` PASS（17 檔／154 項）；`npm run typecheck`、`npm run lint:check` PASS。
- 範圍限制：`CreateActivityDto` 未含暱稱／匿名／計分／分組參數欄位，該等設定未在此頁呈現；unlock-rebuild 未傳自訂隊名（依 API 選填欄位走後端既有安排）；M07 控制台與 M09 報表不在本頁（僅清單入口未提供連結，因模組未實作）。不宣稱後端權限／併發／快照不可變已由前端驗收。
