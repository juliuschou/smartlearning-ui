import { afterEach, describe, expect, it, vi } from "vitest";
import { API_BASE } from "@/lib/api/client";
import { getRolePermissions, listPermissions, replaceRolePermissions } from "@/lib/api/permissions";

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "sl_csrf=; Max-Age=0; path=/";
});

function response(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Permissions API service", () => {
  it("queries the permission catalog with an optional module filter", async () => {
    const items = [{
      permissionCode: "M04_WRITE",
      name: "角色—功能對應維護",
      description: "更新角色權限。",
      moduleCategory: "角色與功能對應",
      status: "ENABLED",
      assignable: true,
    }];
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(items))
      .mockResolvedValueOnce(response(items));
    vi.stubGlobal("fetch", fetchMock);

    await expect(listPermissions()).resolves.toEqual(items);
    await expect(listPermissions({ moduleCategory: "角色與功能對應" })).resolves.toEqual(items);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${API_BASE}/permissions`,
      `${API_BASE}/permissions?moduleCategory=%E8%A7%92%E8%89%B2%E8%88%87%E5%8A%9F%E8%83%BD%E5%B0%8D%E6%87%89`,
    ]);
  });

  it("reads and replaces a role's complete permission mapping with CSRF", async () => {
    const mapping = { roleCode: "TEACHER", roleStatus: "ENABLED", permissions: [] };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(mapping))
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(mapping));
    vi.stubGlobal("fetch", fetchMock);
    const body = { permissionCodes: ["M03_READ", "M04_READ"] };

    await expect(getRolePermissions("TEACHER")).resolves.toEqual(mapping);
    await expect(replaceRolePermissions("TEACHER", body)).resolves.toEqual(mapping);

    expect(fetchMock).toHaveBeenNthCalledWith(1, `${API_BASE}/permissions/roles/TEACHER`, expect.anything());
    expect(fetchMock).toHaveBeenNthCalledWith(3, `${API_BASE}/permissions/roles/TEACHER`, expect.objectContaining({
      method: "PUT",
      body: JSON.stringify(body),
      credentials: "include",
      headers: expect.objectContaining({
        Origin: window.location.origin,
        "X-CSRF-Token": "test-token",
      }),
    }));
  });

  it("encodes role codes in the path", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ roleCode: "A/B", roleStatus: "ENABLED", permissions: [] }));
    vi.stubGlobal("fetch", fetchMock);
    await getRolePermissions("A/B");
    expect(fetchMock).toHaveBeenCalledWith(`${API_BASE}/permissions/roles/A%2FB`, expect.anything());
  });
});
