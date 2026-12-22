import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import { getRole, listRoles, updateRoleStatus } from "@/lib/api/roles";
import RoleManagementPage from "@/app/admin/roles/page";

const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace } };
});

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api/auth", () => ({ getLoginSession: vi.fn() }));
vi.mock("@/lib/api/roles", () => ({
  ROLE_CODES: ["SYSTEM_ADMIN", "TEACHER"],
  getRole: vi.fn(),
  listRoles: vi.fn(),
  updateRoleStatus: vi.fn(),
}));

const roles = [
  { roleCode: "SYSTEM_ADMIN" as const, name: "系統管理者", description: "系統管理，不自動取得授課能力。", status: "ENABLED" as const, isSystemReserved: true },
  { roleCode: "TEACHER" as const, name: "老師", description: "主持教學活動。", status: "ENABLED" as const, isSystemReserved: true },
];
const teacherDetail = {
  ...roles[1],
  permissions: [{ permissionCode: "M06_WRITE", name: "管理教學活動", description: "建立並主持活動。", status: "ENABLED" as const }],
};
const auth = vi.mocked(getLoginSession);
const list = vi.mocked(listRoles);
const detail = vi.mocked(getRole);
const updateStatus = vi.mocked(updateRoleStatus);

beforeEach(() => {
  vi.resetAllMocks();
  window.confirm = vi.fn(() => true);
  auth.mockResolvedValue({ authenticated: true, roleCodes: ["SYSTEM_ADMIN"], permissionCodes: ["M02_READ", "M03_READ", "M04_READ"] });
  list.mockResolvedValue(roles);
  detail.mockResolvedValue(teacherDetail);
});
afterEach(() => vi.restoreAllMocks());

function apiError(code: string, status: number) {
  return new ApiRequestError({ code, message: "backend diagnostic", blocking: true }, status);
}

describe("M02 role management screen", () => {
  it("shows the two fixed roles and the required role fields without edit/delete actions", async () => {
    render(<RoleManagementPage />);
    expect(await screen.findByText("SYSTEM_ADMIN")).toBeInTheDocument();
    expect(screen.getByText("TEACHER")).toBeInTheDocument();
    expect(screen.getByText("系統保留")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /編輯|刪除/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Admin1234|session-cookie-secret/)).not.toBeInTheDocument();
  });

  it("shows a retryable catalog error instead of accepting a partial fixed-role list", async () => {
    list.mockResolvedValue([roles[0]]);
    render(<RoleManagementPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("無法讀取角色資料");
    expect(screen.queryByText("SYSTEM_ADMIN")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重試" })).toBeInTheDocument();
  });

  it("shows M04 permissions read-only and explains M03 assignment ownership", async () => {
    const user = userEvent.setup();
    render(<RoleManagementPage />);
    await user.click((await screen.findAllByRole("button", { name: "檢視明細" }))[1]);

    expect(await screen.findByText("管理教學活動")).toBeInTheDocument();
    expect(screen.getByText(/由 M04 管理；此處僅供檢視/)).toBeInTheDocument();
    expect(screen.getByText(/新增或移除正式帳號角色由 M03 帳號管理流程維護/)).toBeInTheDocument();
    expect(screen.getByText(/API 未提供指派帳號清單/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /指派|移除角色/ })).not.toBeInTheDocument();
  });

  it("ignores an older detail response after another role is selected", async () => {
    let resolveTeacher: (value: typeof teacherDetail) => void = () => undefined;
    detail
      .mockImplementationOnce(() => new Promise((resolve) => { resolveTeacher = resolve; }))
      .mockResolvedValueOnce({
        ...teacherDetail,
        ...roles[0],
        permissions: [{ permissionCode: "M02_WRITE", name: "管理角色狀態", description: "調整角色狀態。", status: "ENABLED" }],
      });
    const user = userEvent.setup();
    render(<RoleManagementPage />);
    const buttons = await screen.findAllByRole("button", { name: "檢視明細" });
    await user.click(buttons[1]);
    await user.click(buttons[0]);

    expect(await screen.findByText("管理角色狀態")).toBeInTheDocument();
    resolveTeacher(teacherDetail);
    expect(await screen.findByText("SYSTEM_ADMIN", { selector: "dd" })).toBeInTheDocument();
    expect(screen.queryByText("管理教學活動")).not.toBeInTheDocument();
  });

  it("does not present unavailable permission data as an empty permission list", async () => {
    detail.mockRejectedValue(apiError("ROLE_SERVICE_UNAVAILABLE", 503));
    const user = userEvent.setup();
    render(<RoleManagementPage />);
    await user.click((await screen.findAllByRole("button", { name: "檢視明細" }))[1]);

    expect(await screen.findByRole("alert")).toHaveTextContent("不代表角色沒有功能權限");
    expect(screen.queryByText("目前沒有功能權限")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重試明細" })).toBeInTheDocument();
  });

  it("redirects unauthenticated users and renders a safe forbidden state", async () => {
    auth.mockRejectedValueOnce(apiError("AUTHENTICATION_REQUIRED", 401));
    const { unmount } = render(<RoleManagementPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    unmount();

    vi.clearAllMocks();
    auth.mockResolvedValue({ authenticated: true, roleCodes: ["SYSTEM_ADMIN"], permissionCodes: ["M02_READ", "M03_READ", "M04_READ"] });
    list.mockRejectedValue(apiError("ROLE_PERMISSION_REQUIRED", 403));
    render(<RoleManagementPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("沒有執行此操作的權限");
    expect(screen.queryByText("系統管理者")).not.toBeInTheDocument();
  });

  it("updates status only after confirmation and explains retained assignments and credential revocation", async () => {
    const user = userEvent.setup();
    updateStatus.mockResolvedValue({ roleCode: "TEACHER", status: "DISABLED" });
    list.mockResolvedValueOnce(roles).mockResolvedValueOnce([
      roles[0], { ...roles[1], status: "DISABLED" },
    ]);
    detail.mockResolvedValueOnce(teacherDetail).mockResolvedValueOnce({
      ...teacherDetail,
      status: "DISABLED",
    });
    render(<RoleManagementPage />);
    await user.click((await screen.findAllByRole("button", { name: "檢視明細" }))[1]);
    await user.click(await screen.findByRole("button", { name: "停用角色" }));

    expect(updateStatus).toHaveBeenCalledWith("TEACHER", { status: "DISABLED" });
    expect(await screen.findByText(/已停用「老師」。後端已處理權限失效與受影響憑證撤銷，帳號角色指派保留。/)).toBeInTheDocument();
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("受影響的既有 Session／Token"));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });

  it("maps last-effective-role rejection to the M03 remedy without exposing raw details", async () => {
    const user = userEvent.setup();
    updateStatus.mockRejectedValue(apiError("ROLE_DISABLE_WOULD_REMOVE_LAST_VALID_ROLE", 409));
    render(<RoleManagementPage />);
    await user.click((await screen.findAllByRole("button", { name: "檢視明細" }))[1]);
    await user.click(await screen.findByRole("button", { name: "停用角色" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/透過 M03 指派其他啟用角色/);
    expect(screen.queryByText("backend diagnostic")).not.toBeInTheDocument();
  });

  it("redirects when the role does not exist instead of modifying role data", async () => {
    detail.mockRejectedValue(apiError("ROLE_NOT_FOUND", 404));
    const user = userEvent.setup();
    render(<RoleManagementPage />);
    await user.click((await screen.findAllByRole("button", { name: "檢視明細" }))[1]);

    expect(await screen.findByRole("alert")).toHaveTextContent("角色不存在");
    expect(updateStatus).not.toHaveBeenCalled();
  });
});
