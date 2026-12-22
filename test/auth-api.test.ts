import { afterEach, describe, expect, it, vi } from "vitest";
import { API_BASE } from "@/lib/api/client";
import {
  activateTeacherInvitation,
  changeOwnPassword,
  getLoginSession,
  getOwnProfile,
  login,
  logout,
  requestPasswordReset,
  resetPassword,
  updateOwnProfile,
  verifyEmail,
} from "@/lib/api/auth";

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

describe("Auth API service", () => {
  it("maps all auth operations to the raw OpenAPI endpoints", async () => {
    const profile = { email: "teacher@example.test", name: "Teacher", phone: null };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response({ authenticated: true, csrfToken: "test-token" }))
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(undefined, 204))
      .mockResolvedValueOnce(response({ authenticated: true }))
      .mockResolvedValueOnce(response(profile))
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(profile))
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(
        response({ message: "If the account is eligible, instructions will be sent." }, 202),
      )
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(undefined, 204))
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(undefined, 204));
    vi.stubGlobal("fetch", fetchMock);

    await login({ email: "teacher@example.test", password: "password-value" });
    await logout();
    await getLoginSession();
    await getOwnProfile();
    await updateOwnProfile({ name: "Teacher", phone: null });
    await requestPasswordReset({ email: "teacher@example.test" });
    const token = "a".repeat(40);
    await resetPassword({ token, newPassword: "new-password" });
    await changeOwnPassword({
      currentPassword: "old-password",
      newPassword: "new-password",
    });

    expect(fetchMock).toHaveBeenCalledTimes(14);
    const requests = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      init: init as RequestInit,
    }));
    expect(requests.map(({ url }) => url)).toEqual([
      `${API_BASE}/auth/csrf`,
      `${API_BASE}/auth/login`,
      `${API_BASE}/auth/csrf`,
      `${API_BASE}/auth/logout`,
      `${API_BASE}/auth/login-session`,
      `${API_BASE}/auth/me`,
      `${API_BASE}/auth/csrf`,
      `${API_BASE}/auth/me/profile`,
      `${API_BASE}/auth/csrf`,
      `${API_BASE}/auth/password/forgot`,
      `${API_BASE}/auth/csrf`,
      `${API_BASE}/auth/password/reset`,
      `${API_BASE}/auth/csrf`,
      `${API_BASE}/auth/password/change`,
    ]);
    expect(requests.map(({ init }) => init.method ?? "GET")).toEqual([
      "GET",
      "POST",
      "GET",
      "POST",
      "GET",
      "GET",
      "GET",
      "POST",
      "GET",
      "POST",
      "GET",
      "POST",
      "GET",
      "POST",
    ]);
    expect(requests[1]?.init.body).toBe(
      JSON.stringify({ email: "teacher@example.test", password: "password-value" }),
    );
    expect(requests[7]?.init.body).toBe(
      JSON.stringify({ name: "Teacher", phone: null }),
    );
    expect(requests[9]?.init.body).toBe(
      JSON.stringify({ email: "teacher@example.test" }),
    );
    expect(requests[11]?.init.body).toBe(
      JSON.stringify({ token, newPassword: "new-password" }),
    );
    expect(requests[13]?.init.body).toBe(
      JSON.stringify({ currentPassword: "old-password", newPassword: "new-password" }),
    );
    for (const index of [1, 3, 7, 9, 11, 13]) {
      expect(requests[index]?.init).toMatchObject({
        credentials: "include",
        headers: {
          Origin: window.location.origin,
          "X-CSRF-Token": "test-token",
        },
      });
    }
  });
});

it("verifies an updated email with CSRF and handles the 204 response", async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(response({ csrfToken: "test-csrf" }))
    .mockResolvedValueOnce(response(undefined, 204));
  vi.stubGlobal("fetch", fetchMock);
  const body = { token: "a".repeat(43) };

  await expect(verifyEmail(body)).resolves.toBeUndefined();
  expect(fetchMock).toHaveBeenNthCalledWith(1, `${API_BASE}/auth/csrf`, expect.anything());
  expect(fetchMock).toHaveBeenNthCalledWith(2, `${API_BASE}/auth/email/verify`, expect.objectContaining({
    method: "POST",
    body: JSON.stringify(body),
    credentials: "include",
    headers: expect.objectContaining({ "X-CSRF-Token": "test-csrf" }),
  }));
});

it("activates an invitation with CSRF and handles an empty response", async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(response({ csrfToken: "test-csrf" }))
    .mockResolvedValueOnce(response(undefined, 204));
  vi.stubGlobal("fetch", fetchMock);
  const body = { token: "a".repeat(43), newPassword: "new-password" };

  await expect(activateTeacherInvitation(body)).resolves.toBeUndefined();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock).toHaveBeenNthCalledWith(1, `${API_BASE}/auth/csrf`, expect.anything());
  expect(fetchMock).toHaveBeenNthCalledWith(2, `${API_BASE}/auth/invitation/activate`, expect.objectContaining({
    method: "POST",
    body: JSON.stringify(body),
    credentials: "include",
    headers: expect.objectContaining({ "X-CSRF-Token": "test-csrf" }),
  }));
});
