import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession, logout } from "@/lib/api/auth";
import AdminShell from "@/app/admin/admin-shell";

const { replace, router, usePathname } = vi.hoisted(() => {
  const replace = vi.fn();
  const usePathname = vi.fn(() => "/admin/permissions");
  return { replace, router: { replace }, usePathname };
});

vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname }));
vi.mock("@/lib/api/auth", () => ({ getLoginSession: vi.fn(), logout: vi.fn() }));

const logoutRequest = vi.mocked(logout);
const loginSessionRequest = vi.mocked(getLoginSession);

const allReadPermissions = {
  authenticated: true as const,
  roleCodes: ["TEACHER"],
  permissionCodes: ["M02_READ", "M03_READ", "M04_READ", "M05_READ"],
};

beforeEach(() => {
  vi.resetAllMocks();
  usePathname.mockReturnValue("/admin/permissions");
  logoutRequest.mockResolvedValue(undefined);
  loginSessionRequest.mockResolvedValue(allReadPermissions);
});

describe("shared admin shell", () => {
  it("renders module navigation filtered by READ permissions and marks the current route accessibly", async () => {
    render(<AdminShell><h1>Current page content</h1></AdminShell>);

    expect(await screen.findByRole("navigation", { name: "管理端主要導覽" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "老師維護與管理" })).toHaveAttribute("href", "/admin/teachers");
    expect(screen.getByRole("link", { name: "角色管理" })).toHaveAttribute("href", "/admin/roles");
    expect(screen.getByRole("link", { name: "角色與功能對應管理" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "題庫管理" })).not.toHaveAttribute("aria-current");
    expect(screen.getByText("系統設定與營運監控").closest("span")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("heading", { name: "Current page content" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "跳至主要內容" })).toHaveAttribute("href", "#admin-main");
  });

  it("hides module navigation the account lacks READ permission for", async () => {
    loginSessionRequest.mockResolvedValue({
      authenticated: true,
      roleCodes: ["TEACHER"],
      permissionCodes: ["M05_READ", "M05_WRITE"],
    });
    render(<AdminShell><h1>Current page content</h1></AdminShell>);

    expect(await screen.findByRole("link", { name: "個人資料與帳號安全" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "老師維護與管理" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "角色與功能對應管理" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "角色管理" })).not.toBeInTheDocument();
  });

  it("shows the M05 question-set navigation to a teacher with M05_READ", async () => {
    loginSessionRequest.mockResolvedValue({ authenticated: true, roleCodes: ["TEACHER"], permissionCodes: ["M05_READ", "M05_WRITE"] });
    usePathname.mockReturnValue("/admin/question-sets");
    render(<AdminShell><h1>Current page content</h1></AdminShell>);

    const link = await screen.findByRole("link", { name: "題庫管理" });
    expect(link).toHaveAttribute("href", "/admin/question-sets");
    expect(link).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "老師維護與管理" })).not.toBeInTheDocument();
  });

  it("keeps only permission-free navigation when the session snapshot cannot be loaded", async () => {
    loginSessionRequest.mockRejectedValue(
      new ApiRequestError({ code: "UNAUTHORIZED", message: "blocked", blocking: true }, 401),
    );
    render(<AdminShell><h1>Current page content</h1></AdminShell>);

    expect(await screen.findByRole("link", { name: "個人資料與帳號安全" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "老師維護與管理" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "登出" })).toBeEnabled();
  });

  it("moves an exact nested route to its parent navigation item", async () => {
    usePathname.mockReturnValue("/admin/teachers/account-123");
    render(<AdminShell><h1>Teacher detail</h1></AdminShell>);

    const teachersLink = await screen.findByRole("link", { name: "老師維護與管理" });
    expect(teachersLink).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "個人資料與帳號安全" })).not.toHaveAttribute("aria-current");
  });

  it("logs out from any admin route and returns to login", async () => {
    const user = userEvent.setup();
    render(<AdminShell><h1>Page content</h1></AdminShell>);
    await user.click(screen.getByRole("button", { name: "登出" }));

    expect(logoutRequest).toHaveBeenCalledOnce();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it("shows a safe logout failure message and allows another attempt", async () => {
    const user = userEvent.setup();
    logoutRequest.mockRejectedValueOnce(new ApiRequestError({ code: "SERVICE_UNAVAILABLE", message: "secret diagnostic", blocking: true }, 503));
    render(<AdminShell><h1>Page content</h1></AdminShell>);
    await user.click(screen.getByRole("button", { name: "登出" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("登出服務暫時無法確認");
    expect(screen.queryByText("secret diagnostic")).not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
