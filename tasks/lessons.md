# Lessons

## OpenAPI must be included when scoping backend API work

- **Failure mode:** An initial implementation plan described adding backend endpoints and testing them but did not explicitly include updating and verifying the OpenAPI contract.
- **Detection signal:** The user noticed that the plan omitted OpenAPI even though backend API contracts are generated from Nest Swagger decorators and are the shared frontend/backend source of truth.
- **Prevention rule:** For backend endpoint work, inspect `docs/openapi.md` and the OpenAPI generation path; plan Swagger decorators, export, and schema/path review as explicit acceptance and verification tasks.
- **Tripwire:** Before finalizing a backend API plan, confirm it names both the runtime controller/DTO changes and the generated OpenAPI verification command.

## Reset bearer tokens must not be placed in query strings

- **Failure mode:** A password-reset token was delivered in `?token=...`; client-side URL cleanup ran only after navigation, leaving the initial URL available to HTTP/proxy logs and referrer handling.
- **Detection signal:** A bearer credential appears in a URL query parameter, even if the page later calls `history.replaceState`.
- **Prevention rule:** Deliver one-time reset credentials in a URL fragment, which is excluded from the HTTP request target and referrer; parse it client-side, scrub the current history entry immediately, and keep the same token out of UI text, logs, and persistent storage.
- **Tripwire:** Reset-link tests must assert the token is absent from `URL.search` and present only in `URL.hash`; frontend tests must assert fragment parsing, URL scrubbing, and rejection of query-token links.

## Preserve existing task history when adding a task

- **Failure mode:** Replacing `tasks/todo.md` to start a new task would have erased completed task records.
- **Detection signal:** A large deletion count in `git diff --stat` after editing the task tracker.
- **Prevention rule:** Read and preserve existing task history; append a new task section rather than replacing the file.
- **Tripwire:** Before finishing a task-tracker edit, compare `git diff --stat` and confirm prior completed sections remain.

## Verify product semantics before enforcing a backend mismatch

- **Failure mode:** I treated the existing backend rule that VOTE rejects options as the intended product behavior, hid the poll choices, and considered the issue resolved even though the user expected voters to choose among options.
- **Detection signal:** A user-facing screenshot or workflow suggests a domain behavior that conflicts with current DTO/rules; silently choosing the existing contract can remove essential UI functionality.
- **Prevention rule:** Trace the behavior across product requirements, frontend, backend rules, and consumer flows. When a domain term such as “vote” implies selectable options but contracts disagree, ask one focused question and align the agreed contract across layers instead of only mirroring the current implementation.
- **Tripwire:** For question-type changes, search the M05 requirements and M08 answer-submission rules alongside backend validators, DTOs, and frontend payload tests before deciding whether options are allowed.
