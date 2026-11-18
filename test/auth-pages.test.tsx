import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, apiRequest } from "@/lib/api/client";
import LoginPage from "@/app/login/page";
import AdminPage from "@/app/admin/page";

const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace } };
});

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

vi.mock("@/lib/api/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/client")>();
  return {
    ...original,
    apiRequest: vi.fn(),
  };
});

const apiRequestMock = vi.mocked(apiRequest);

afterEach(() => {
  vi.clearAllMocks();
});

beforeEach(() => {
  apiRequestMock.mockReset();
});

describe("M01 login screen", () => {
  it("uses a generic message for every authentication failure", async () => {
    const user = userEvent.setup();
    apiRequestMock
      .mockResolvedValueOnce({ csrfToken: "preauth" } as never)
      .mockRejectedValueOnce(
        new ApiRequestError(
          {
            code: "AUTHENTICATION_FAILED",
            message: "Email or password is incorrect.",
            blocking: true,
          },
          401,
        ),
      );
    render(<LoginPage />);

    await user.type(screen.getByLabelText("Email（登入識別）"), "teacher@example.test");
    await user.type(screen.getByLabelText("密碼（最低 8 碼）"), "bad-password");
    await user.click(screen.getByRole("button", { name: "登入" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email 或密碼不正確，或帳號目前無法登入。",
    );
    expect(screen.queryByText("Email or password is incorrect.")).not.toBeInTheDocument();
    expect(apiRequestMock).toHaveBeenNthCalledWith(1, "/auth/csrf", {
      responseFormat: "plain",
    });
    expect(apiRequestMock).toHaveBeenNthCalledWith(2, "/auth/login", {
      method: "POST",
      body: { email: "teacher@example.test", password: "bad-password" },
      responseFormat: "plain",
    });
    expect(replace).not.toHaveBeenCalled();
  });

  it("navigates to the protected admin view after successful login", async () => {
    const user = userEvent.setup();
    apiRequestMock
      .mockResolvedValueOnce({ csrfToken: "preauth" } as never)
      .mockResolvedValueOnce({ authenticated: true, csrfToken: "session-csrf" } as never);
    render(<LoginPage />);

    await user.type(screen.getByLabelText("Email（登入識別）"), "teacher@example.test");
    await user.type(screen.getByLabelText("密碼（最低 8 碼）"), "good-password");
    await user.click(screen.getByRole("button", { name: "登入" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
  });
});

describe("M01 protected account screen", () => {
  it("redirects to login when the backend rejects the session", async () => {
    apiRequestMock.mockRejectedValue(
      new ApiRequestError(
        { code: "AUTHENTICATION_REQUIRED", message: "Required", blocking: true },
        401,
      ),
    );
    render(<AdminPage />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it("loads only the authenticated profile and posts allowed self fields", async () => {
    const user = userEvent.setup();
    apiRequestMock
      .mockResolvedValueOnce({ authenticated: true } as never)
      .mockResolvedValueOnce({
        email: "teacher@example.test",
        name: "王小明",
        phone: null,
      } as never)
      .mockResolvedValueOnce({
        email: "teacher@example.test",
        name: "王小明",
        phone: "+886912345678",
      } as never);
    render(<AdminPage />);

    const phone = await screen.findByLabelText("聯絡電話");
    await user.type(phone, "+886912345678");
    await user.click(screen.getByRole("button", { name: "儲存資料" }));

    await waitFor(() =>
      expect(apiRequestMock).toHaveBeenNthCalledWith(3, "/auth/me/profile", {
        method: "POST",
        body: { name: "王小明", phone: "+886912345678" },
        responseFormat: "plain",
      }),
    );
    expect(screen.getByText("本人資料已更新。")).toBeInTheDocument();
  });

  it("revokes the current session through the backend before navigating away", async () => {
    const user = userEvent.setup();
    apiRequestMock
      .mockResolvedValueOnce({ authenticated: true } as never)
      .mockResolvedValueOnce({
        email: "teacher@example.test",
        name: "王小明",
        phone: null,
      } as never)
      .mockResolvedValueOnce(undefined as never);
    render(<AdminPage />);

    await user.click(await screen.findByRole("button", { name: "登出" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(apiRequestMock).toHaveBeenNthCalledWith(3, "/auth/logout", {
      method: "POST",
      responseFormat: "plain",
    });
  });

  it("clears password fields and explains session revocation after change", async () => {
    const user = userEvent.setup();
    apiRequestMock
      .mockResolvedValueOnce({ authenticated: true } as never)
      .mockResolvedValueOnce({
        email: "teacher@example.test",
        name: "王小明",
        phone: null,
      } as never)
      .mockResolvedValueOnce(undefined as never);
    render(<AdminPage />);

    await screen.findByLabelText("目前密碼");
    await user.type(screen.getByLabelText("目前密碼"), "old-password");
    await user.type(screen.getByLabelText("新密碼（至少 8 碼）"), "new-password");
    await user.type(screen.getByLabelText("確認新密碼"), "new-password");
    await user.click(screen.getByRole("button", { name: "更新密碼" }));

    expect(await screen.findByText(/所有登入 Session 已撤銷/)).toBeInTheDocument();
    expect(screen.queryByLabelText("目前密碼")).not.toBeInTheDocument();
    expect(apiRequestMock).toHaveBeenNthCalledWith(3, "/auth/password/change", {
      method: "POST",
      body: { currentPassword: "old-password", newPassword: "new-password" },
      responseFormat: "plain",
    });
  });
});
