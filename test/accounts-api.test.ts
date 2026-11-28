import { afterEach, describe, expect, it, vi } from "vitest";
import { API_BASE } from "@/lib/api/client";
import { createTeacher, replaceTeacherRoles } from "@/lib/api/accounts";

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
});
