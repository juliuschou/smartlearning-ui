import { afterEach, describe, expect, it, vi } from "vitest";
import { API_BASE } from "@/lib/api/client";
import { replaceTeacherRoles } from "@/lib/api/accounts";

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
