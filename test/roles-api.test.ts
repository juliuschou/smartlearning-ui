import { afterEach, describe, expect, it, vi } from "vitest";
import { API_BASE } from "@/lib/api/client";
import { getRole, listRoles, updateRoleStatus } from "@/lib/api/roles";

afterEach(() => {
  vi.unstubAllGlobals();
});

function response(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Roles API service", () => {
  it("maps role operations to the raw OpenAPI endpoints", async () => {
    const roleList = [
      {
        roleCode: "SYSTEM_ADMIN",
        name: "系統管理者",
        description: "擁有全部功能權限。",
        status: "ENABLED",
        isSystemReserved: true,
      },
      {
        roleCode: "TEACHER",
        name: "老師",
        description: "維護題庫並主持教學活動。",
        status: "ENABLED",
        isSystemReserved: true,
      },
    ];
    const roleDetail = {
      ...roleList[1],
      permissions: [
        {
          permissionCode: "QUESTION_BANK_WRITE",
          name: "維護題庫",
          description: "新增與編輯題目。",
          status: "ENABLED",
        },
      ],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(roleList))
      .mockResolvedValueOnce(response(roleDetail))
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(
        response({ roleCode: "TEACHER", status: "DISABLED" }),
      );
    vi.stubGlobal("fetch", fetchMock);

    expect(await listRoles()).toEqual(roleList);
    expect(await getRole("TEACHER")).toEqual(roleDetail);
    expect(await updateRoleStatus("TEACHER", { status: "DISABLED" })).toEqual({
      roleCode: "TEACHER",
      status: "DISABLED",
    });

    const requests = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      init: init as RequestInit,
    }));
    expect(requests.map(({ url }) => url)).toEqual([
      `${API_BASE}/roles`,
      `${API_BASE}/roles/TEACHER`,
      `${API_BASE}/auth/csrf`,
      `${API_BASE}/roles/TEACHER/status`,
    ]);

    const [patchUrl, patchInit] = fetchMock.mock.calls[3] as unknown as [
      string,
      RequestInit,
    ];
    expect(patchUrl).toBe(`${API_BASE}/roles/TEACHER/status`);
    expect(patchInit.method).toBe("PATCH");
    expect(JSON.parse(String(patchInit.body))).toEqual({ status: "DISABLED" });
    expect(patchInit.credentials).toBe("include");
    const patchHeaders = patchInit.headers as Record<string, string>;
    expect(patchHeaders["X-CSRF-Token"]).toBe("test-token");
    expect(patchHeaders.Origin).toBeTruthy();
  });

  it("encodes role codes in the path", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response([], 200));
    vi.stubGlobal("fetch", fetchMock);
    await getRole("NEEDS/ENCODE");
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/roles/NEEDS%2FENCODE`,
      expect.anything(),
    );
  });
});
