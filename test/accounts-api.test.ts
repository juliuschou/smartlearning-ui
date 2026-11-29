import { afterEach, describe, expect, it, vi } from "vitest";
import { API_BASE } from "@/lib/api/client";
import {
  createTeacher,
  getTeacher,
  listTeachers,
  reactivateTeacher,
  replaceTeacherRoles,
  requestTeacherPasswordReset,
  resendTeacherInvitation,
  updateTeacher,
} from "@/lib/api/accounts";

afterEach(() => {
  vi.unstubAllGlobals();
});

function response(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Accounts API service", () => {
  it("creates an invited teacher using the CSRF-protected endpoint", async () => {
    const result = {
      accountId: "7aa87ec2-e76b-476c-a7f9-01c70a3c31d6",
      status: "INVITED",
      name: "王小明",
      accountName: "teacher.wang",
      email: "teacher.wang@example.test",
      roles: ["TEACHER"],
      inviteExpiresAt: "2026-11-30T00:00:00.000Z",
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(result, 201));
    vi.stubGlobal("fetch", fetchMock);

    expect(await createTeacher({
      name: result.name,
      accountName: result.accountName,
      email: result.email,
    })).toEqual(result);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `${API_BASE}/auth/csrf`,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe(`${API_BASE}/teachers`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      name: result.name,
      accountName: result.accountName,
      email: result.email,
    });
    expect(init.credentials).toBe("include");
    expect((init.headers as Record<string, string>)["X-CSRF-Token"]).toBe("test-token");
  });

  it("preserves duplicate account conflicts for field-level feedback", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response({ code: "ACCOUNT_NAME_ALREADY_EXISTS", message: "Conflict." }, 409));
    vi.stubGlobal("fetch", fetchMock);

    await expect(createTeacher({
      name: "王小明",
      accountName: "teacher.wang",
      email: "teacher.wang@example.test",
    })).rejects.toMatchObject({ code: "ACCOUNT_NAME_ALREADY_EXISTS", status: 409 });
  });

  it("replaces the complete teacher role set using the CSRF-protected endpoint", async () => {
    const request = { roleCodes: ["TEACHER", "SYSTEM_ADMIN"] as const };
    const result = {
      accountId: "7aa87ec2-e76b-476c-a7f9-01c70a3c31d6",
      roleCodes: ["SYSTEM_ADMIN", "TEACHER"],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(result));
    vi.stubGlobal("fetch", fetchMock);

    expect(
      await replaceTeacherRoles(result.accountId, { roleCodes: [...request.roleCodes] }),
    ).toEqual(result);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `${API_BASE}/auth/csrf`,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
    const [url, init] = fetchMock.mock.calls[1] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(`${API_BASE}/teachers/${result.accountId}/roles`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      roleCodes: ["TEACHER", "SYSTEM_ADMIN"],
    });
    expect(init.credentials).toBe("include");
    const headers = init.headers as Record<string, string>;
    expect(headers["X-CSRF-Token"]).toBe("test-token");
    expect(headers.Origin).toBeTruthy();
  });

  it("encodes the account id in the path", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response({ accountId: "id/with/slash", roleCodes: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await replaceTeacherRoles("id/with/slash", { roleCodes: [] });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `${API_BASE}/teachers/id%2Fwith%2Fslash/roles`,
      expect.anything(),
    );
  });

  it("preserves backend business errors through the shared client", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(
        response(
          {
            code: "LAST_EFFECTIVE_SYSTEM_ADMIN_REQUIRED",
            message: "At least one effective administrator is required.",
          },
          409,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      replaceTeacherRoles("7aa87ec2-e76b-476c-a7f9-01c70a3c31d6", {
        roleCodes: ["TEACHER"],
      }),
    ).rejects.toMatchObject({
      name: "ApiRequestError",
      code: "LAST_EFFECTIVE_SYSTEM_ADMIN_REQUIRED",
      status: 409,
    });
  });

  it("lists teachers with the documented search, filter, paging, and sort query", async () => {
    const result = { items: [], page: 2, limit: 10, totalItems: 0, totalPages: 0, hasNextPage: false };
    const fetchMock = vi.fn().mockResolvedValueOnce(response(result));
    vi.stubGlobal("fetch", fetchMock);

    expect(await listTeachers({
      search: "王 小明 & 教師",
      status: "INVITED",
      page: 2,
      limit: 10,
      sortBy: "email",
      sortDirection: "asc",
    })).toEqual(result);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/teachers?search=%E7%8E%8B+%E5%B0%8F%E6%98%8E+%26+%E6%95%99%E5%B8%AB&status=INVITED&page=2&limit=10&sortBy=email&sortDirection=asc`,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
  });

  it("gets teacher details as raw JSON", async () => {
    const result = { accountId: "teacher/1", status: "ACTIVE", roleCodes: ["TEACHER"] };
    const fetchMock = vi.fn().mockResolvedValueOnce(response(result));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getTeacher("teacher/1")).toEqual(result);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/teachers/teacher%2F1`,
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("updates teacher details with the optimistic-lock timestamp and CSRF token", async () => {
    const result = { accountId: "id", status: "ACTIVE", updatedAt: "2026-11-28T00:00:00.000Z" };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(result));
    vi.stubGlobal("fetch", fetchMock);

    await expect(updateTeacher("id", {
      expectedUpdatedAt: result.updatedAt,
      name: "New Name",
      phone: null,
    })).resolves.toEqual(result);
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe(`${API_BASE}/teachers/id`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({
      expectedUpdatedAt: result.updatedAt,
      name: "New Name",
      phone: null,
    });
    expect((init.headers as Record<string, string>)["X-CSRF-Token"]).toBe("test-token");
  });

  it.each([
    ["reactivate", reactivateTeacher, "/reactivate", "POST", { accountId: "account-1", status: "ACTIVE" }, 200],
    ["resend invitation", resendTeacherInvitation, "/invitation/resend", "POST", { status: "QUEUED", inviteExpiresAt: "2026-12-05T12:00:00.000Z" }, 202],
    ["request password reset", requestTeacherPasswordReset, "/password-reset", "POST", { message: "If eligible, instructions will be sent." }, 202],
  ] as const)("calls the CSRF-protected %s endpoint", async (_name, request, suffix, method, result, status) => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(result, status));
    vi.stubGlobal("fetch", fetchMock);

    await expect(request("account-1")).resolves.toEqual(result);
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe(`${API_BASE}/teachers/account-1${suffix}`);
    expect(init.method).toBe(method);
    expect((init.headers as Record<string, string>)["X-CSRF-Token"]).toBe("test-token");
  });
});
