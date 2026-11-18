# Lessons

## OpenAPI must be included when scoping backend API work

- **Failure mode:** An initial implementation plan described adding backend endpoints and testing them but did not explicitly include updating and verifying the OpenAPI contract.
- **Detection signal:** The user noticed that the plan omitted OpenAPI even though backend API contracts are generated from Nest Swagger decorators and are the shared frontend/backend source of truth.
- **Prevention rule:** For backend endpoint work, inspect `docs/openapi.md` and the OpenAPI generation path; plan Swagger decorators, export, and schema/path review as explicit acceptance and verification tasks.
- **Tripwire:** Before finalizing a backend API plan, confirm it names both the runtime controller/DTO changes and the generated OpenAPI verification command.
