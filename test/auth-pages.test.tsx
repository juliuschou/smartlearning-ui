import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/api/client";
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
} from "@/lib/api/auth";
import InvitePage from "@/app/invite/page";
import LoginPage from "@/app/login/page";
import ForgotPasswordPage from "@/app/forgot-password/page";
import ResetPasswordPage from "@/app/reset-password/page";
import AdminPage from "@/app/admin/page";
import AdminShell from "@/app/admin/admin-shell";

const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace } };
});

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/admin",
}));

vi.mock("@/lib/api/auth", () => ({
  activateTeacherInvitation: vi.fn(),
  changeOwnPassword: vi.fn(),
  getLoginSession: vi.fn(),
  getOwnProfile: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  updateOwnProfile: vi.fn(),
}));

const authMocks = {
  changeOwnPassword: vi.mocked(changeOwnPassword),
  getLoginSession: vi.mocked(getLoginSession),
  getOwnProfile: vi.mocked(getOwnProfile),
  login: vi.mocked(login),
  logout: vi.mocked(logout),
  requestPasswordReset: vi.mocked(requestPasswordReset),
  resetPassword: vi.mocked(resetPassword),
  updateOwnProfile: vi.mocked(updateOwnProfile),
};

afterEach(() => {
  vi.clearAllMocks();
});

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(window.history.state, "", "/");
});

describe("M01 login screen", () => {
  it("uses a generic message for every authentication failure", async () => {
    const user = userEvent.setup();
    authMocks.login.mockRejectedValue(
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
    expect(authMocks.login).toHaveBeenCalledWith({
      email: "teacher@example.test",
      password: "bad-password",
    });
    expect(replace).not.toHaveBeenCalled();
  });

  it("navigates to the protected admin view after successful login", async () => {
    const user = userEvent.setup();
    authMocks.login.mockResolvedValue({
      authenticated: true,
      csrfToken: "session-csrf",
    });
    render(<LoginPage />);

    await user.type(screen.getByLabelText("Email（登入識別）"), "teacher@example.test");
    await user.type(screen.getByLabelText("密碼（最低 8 碼）"), "good-password");
    await user.click(screen.getByRole("button", { name: "登入" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
  });

  it("does not submit a password shorter than the documented minimum", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.type(screen.getByLabelText("Email（登入識別）"), "teacher@example.test");
    await user.type(screen.getByLabelText("密碼（最低 8 碼）"), "short");
    await user.click(screen.getByRole("button", { name: "登入" }));

    expect(authMocks.login).not.toHaveBeenCalled();
  });
});

describe("M01 password recovery screens", () => {
  it("shows a generic acknowledgement after a reset request", async () => {
    const user = userEvent.setup();
    authMocks.requestPasswordReset.mockResolvedValue({ message: "accepted" });
    render(<ForgotPasswordPage />);

    await user.type(screen.getByLabelText("Email"), "person@example.test");
    await user.click(screen.getByRole("button", { name: "送出重設要求" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "如果此 Email 可用，您將收到密碼重設說明。若未收到，請稍後再試。",
    );
    expect(authMocks.requestPasswordReset).toHaveBeenCalledWith({ email: "person@example.test" });
    expect(screen.queryByText(/accepted|已寄送|帳號不存在/)).not.toBeInTheDocument();
  });

  it("disables duplicate reset requests while the API call is pending", async () => {
    const user = userEvent.setup();
    let resolveRequest: (value: { message: string }) => void = () => undefined;
    authMocks.requestPasswordReset.mockImplementation(
      () => new Promise((resolve) => { resolveRequest = resolve; }),
    );
    render(<ForgotPasswordPage />);

    await user.type(screen.getByLabelText("Email"), "person@example.test");
    await user.click(screen.getByRole("button", { name: "送出重設要求" }));

    const pendingButton = await screen.findByRole("button", { name: "送出中…" });
    expect(pendingButton).toBeDisabled();
    expect(authMocks.requestPasswordReset).toHaveBeenCalledOnce();
    resolveRequest({ message: "accepted" });
    expect(await screen.findByRole("status")).toBeInTheDocument();
  });

  it("shows a retryable service error without exposing backend details", async () => {
    const user = userEvent.setup();
    authMocks.requestPasswordReset.mockRejectedValue(new Error("mail queue secret detail"));
    render(<ForgotPasswordPage />);

    await user.type(screen.getByLabelText("Email"), "person@example.test");
    await user.click(screen.getByRole("button", { name: "送出重設要求" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("目前無法處理重設要求，請稍後重試。");
    expect(screen.queryByText("mail queue secret detail")).not.toBeInTheDocument();
  });

  it("validates password confirmation before calling the reset API", async () => {
    const user = userEvent.setup();
    window.history.replaceState(window.history.state, "", "/reset-password#token=reset-token");
    render(<ResetPasswordPage />);

    await user.type(await screen.findByLabelText("新密碼（至少 8 碼）"), "new-password");
    await user.type(screen.getByLabelText("確認新密碼"), "different-password");
    await user.click(screen.getByRole("button", { name: "更新密碼" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("兩次輸入的新密碼不一致");
    expect(authMocks.resetPassword).not.toHaveBeenCalled();
  });

  it("submits the fragment token and new password, then scrubs the URL and clears fields", async () => {
    const user = userEvent.setup();
    authMocks.resetPassword.mockResolvedValue(undefined);
    window.history.replaceState(window.history.state, "", "/reset-password#token=reset-token");
    render(
      <StrictMode>
        <ResetPasswordPage />
      </StrictMode>,
    );

    await user.type(await screen.findByLabelText("新密碼（至少 8 碼）"), "new-password");
    await user.type(screen.getByLabelText("確認新密碼"), "new-password");
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("");
    await user.click(screen.getByRole("button", { name: "更新密碼" }));

    expect(authMocks.resetPassword).toHaveBeenCalledWith({
      token: "reset-token",
      newPassword: "new-password",
    });
    expect(await screen.findByRole("status")).toHaveTextContent("密碼已更新，請使用新密碼重新登入。");
    expect(screen.queryByLabelText("新密碼（至少 8 碼）")).not.toBeInTheDocument();
    expect(screen.queryByText("reset-token")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "前往登入" }));
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("offers a safe retry path for an invalid or expired reset token", async () => {
    const user = userEvent.setup();
    authMocks.resetPassword.mockRejectedValue(new Error("TOKEN_EXPIRED reset-token"));
    window.history.replaceState(window.history.state, "", "/reset-password#token=reset-token");
    render(<ResetPasswordPage />);

    await user.type(await screen.findByLabelText("新密碼（至少 8 碼）"), "new-password");
    await user.type(screen.getByLabelText("確認新密碼"), "new-password");
    await user.click(screen.getByRole("button", { name: "更新密碼" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("連結可能已失效或目前無法重設密碼");
    expect(screen.queryByText(/TOKEN_EXPIRED|reset-token/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← 返回登入" })).toHaveAttribute("href", "/login");
  });

  it("rejects legacy query-string tokens and offers a fresh request path", async () => {
    window.history.replaceState(window.history.state, "", "/reset-password?token=legacy-token");
    render(<ResetPasswordPage />);

    expect(await screen.findByText("重設連結無效或缺少必要資訊，請重新提出密碼重設要求。")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "重新提出要求" })).toHaveAttribute("href", "/forgot-password");
    expect(window.location.search).toBe("");
    expect(authMocks.resetPassword).not.toHaveBeenCalled();
  });
});

describe("M01 protected account screen", () => {
  it("redirects to login when the backend rejects the session", async () => {
    authMocks.getLoginSession.mockRejectedValue(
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
    authMocks.getLoginSession.mockResolvedValue({ authenticated: true, roleCodes: ["SYSTEM_ADMIN"], permissionCodes: ["M02_READ", "M03_READ", "M04_READ"] });
    authMocks.getOwnProfile.mockResolvedValue({
      email: "teacher@example.test",
      name: "王小明",
      phone: null,
    });
    authMocks.updateOwnProfile.mockResolvedValue({
      email: "teacher@example.test",
      name: "王小明",
      phone: "+886912345678",
    });
    render(<AdminPage />);

    const phone = await screen.findByLabelText("聯絡電話");
    await user.type(phone, "+886912345678");
    await user.click(screen.getByRole("button", { name: "儲存資料" }));

    await waitFor(() =>
      expect(authMocks.updateOwnProfile).toHaveBeenCalledWith({
        name: "王小明",
        phone: "+886912345678",
      }),
    );
    expect(screen.getByText("本人資料已更新。")).toBeInTheDocument();
  });

  it("revokes the current session through the backend before navigating away", async () => {
    const user = userEvent.setup();
    authMocks.getLoginSession.mockResolvedValue({ authenticated: true, roleCodes: ["SYSTEM_ADMIN"], permissionCodes: ["M02_READ", "M03_READ", "M04_READ"] });
    authMocks.getOwnProfile.mockResolvedValue({
      email: "teacher@example.test",
      name: "王小明",
      phone: null,
    });
    authMocks.logout.mockResolvedValue(undefined);
    render(<AdminShell><AdminPage /></AdminShell>);

    await user.click(await screen.findByRole("button", { name: "登出" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(authMocks.logout).toHaveBeenCalledOnce();
  });

  it("clears password fields and explains session revocation after change", async () => {
    const user = userEvent.setup();
    authMocks.getLoginSession.mockResolvedValue({ authenticated: true, roleCodes: ["SYSTEM_ADMIN"], permissionCodes: ["M02_READ", "M03_READ", "M04_READ"] });
    authMocks.getOwnProfile.mockResolvedValue({
      email: "teacher@example.test",
      name: "王小明",
      phone: null,
    });
    authMocks.changeOwnPassword.mockResolvedValue(undefined);
    render(<AdminPage />);

    await screen.findByLabelText("目前密碼");
    await user.type(screen.getByLabelText("目前密碼"), "old-password");
    await user.type(screen.getByLabelText("新密碼（至少 8 碼）"), "new-password");
    await user.type(screen.getByLabelText("確認新密碼"), "new-password");
    await user.click(screen.getByRole("button", { name: "更新密碼" }));

    expect(await screen.findByText(/所有登入 Session 已撤銷/)).toBeInTheDocument();
    expect(screen.queryByLabelText("目前密碼")).not.toBeInTheDocument();
    expect(authMocks.changeOwnPassword).toHaveBeenCalledWith({
      currentPassword: "old-password",
      newPassword: "new-password",
    });
  });
});

describe("teacher invitation activation", () => {
  const token = "a".repeat(43);
  const activate = vi.mocked(activateTeacherInvitation);

  function openInvite() {
    window.history.replaceState({ keep: true }, "", `/invite#token=${token}`);
    return render(<StrictMode><InvitePage /></StrictMode>);
  }

  function submit(password = "new-password", confirmation = password) {
    const field = screen.getByLabelText(/新密碼（/);
    fireEvent.change(field, { target: { value: password } });
    fireEvent.change(screen.getByLabelText("確認新密碼"), { target: { value: confirmation } });
    fireEvent.submit(field.closest("form")!);
  }

  it("scrubs the fragment and activates only once on explicit submit", async () => {
    let finish!: () => void;
    activate.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    openInvite();
    expect(window.location.hash).toBe("");
    expect(window.history.state).toEqual({ keep: true });
    expect(activate).not.toHaveBeenCalled();
    submit();
    expect(screen.getByRole("button", { name: "啟用中…" })).toBeDisabled();
    submit();
    expect(activate).toHaveBeenCalledExactlyOnceWith({ token, newPassword: "new-password" });
    finish();
    expect(await screen.findByText(/老師帳號已啟用/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "前往登入" })).toHaveAttribute("href", "/login");
    expect(authMocks.login).not.toHaveBeenCalled();
  });

  it.each(["", `?token=${token}`, "#token=bad", `#token=${token}&token=${token}`])(
    "rejects an unusable link (%s)",
    (suffix) => {
      window.history.replaceState(null, "", `/invite${suffix}`);
      render(<InvitePage />);
      expect(screen.getByRole("status")).toHaveTextContent("邀請連結無效");
      expect(window.location.search + window.location.hash).toBe("");
      expect(activate).not.toHaveBeenCalled();
    },
  );

  it("rejects mismatched passwords without consuming the invitation", () => {
    openInvite();
    submit("new-password", "different-password");
    expect(screen.getByRole("alert")).toHaveTextContent("不一致");
    expect(activate).not.toHaveBeenCalled();
  });

  it.each([
    [400, "無法使用此邀請連結"],
    [403, "無法驗證這次請求"],
    [503, "啟用服務暫時無法使用"],
    [null, "無法確認啟用結果"],
  ] as const)("shows safe copy and does not auto-retry (%s)", async (status, message) => {
    const internal = "internal-error-details";
    activate.mockRejectedValue(status === null ? new Error(internal) : new ApiRequestError({
      code: "ERROR", message: internal, blocking: true,
    }, status));
    openInvite();
    submit();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(message);
    expect(alert).not.toHaveTextContent(internal);
    expect(activate).toHaveBeenCalledTimes(1);
  });
});
