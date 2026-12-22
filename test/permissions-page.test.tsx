import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import PermissionManagementPage from "@/app/admin/permissions/page";
import {
  getRolePermissions,
  listPermissions,
  replaceRolePermissions,
  type PermissionCatalogEntry,
  type RolePermissionMapping,
} from "@/lib/api/permissions";

const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace } };
});

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api/auth", () => ({ getLoginSession: vi.fn() }));
vi.mock("@/lib/api/permissions", () => ({
  PERMISSION_MODULE_CATEGORIES: ["角色", "老師維護", "角色與功能對應", "題庫", "教學活動", "即時控制台", "即時統計與結果分析", "系統設定與營運監控", "分組與團隊競賽"],
  listPermissions: vi.fn(),
  getRolePermissions: vi.fn(),
  replaceRolePermissions: vi.fn(),
}));
vi.mock("@/lib/api/roles", () => ({ ROLE_CODES: ["SYSTEM_ADMIN", "TEACHER"] }));

const catalog: PermissionCatalogEntry[] = [
  { permissionCode: "M04_READ", name: "查詢角色功能對應", description: "檢視權限目錄與映射。", moduleCategory: "角色與功能對應", status: "ENABLED", assignable: true },
  { permissionCode: "M04_WRITE", name: "維護角色功能對應", description: "取代角色完整權限集合。", moduleCategory: "角色與功能對應", status: "ENABLED", assignable: true },
  { permissionCode: "M05_READ", name: "查詢題庫", description: "檢視可用題庫。", moduleCategory: "題庫", status: "ENABLED", assignable: true },
  { permissionCode: "M11_ORGANIZATION_COMPETITION_WRITE", name: "管理組織間競賽", description: "P1 功能，V1 停用。", moduleCategory: "分組與團隊競賽", status: "DISABLED", assignable: false },
];

function mapping(roleCode: "SYSTEM_ADMIN" | "TEACHER", assigned: string[] = ["M04_READ"]): RolePermissionMapping {
  return {
    roleCode,
    roleStatus: "ENABLED",
    permissions: catalog.map((permission) => ({
      ...permission,
      assigned: assigned.includes(permission.permissionCode),
      effective: assigned.includes(permission.permissionCode),
    })),
  };
}

const auth = vi.mocked(getLoginSession);
const catalogRequest = vi.mocked(listPermissions);
const mappingRequest = vi.mocked(getRolePermissions);
const replaceMapping = vi.mocked(replaceRolePermissions);

beforeEach(() => {
  vi.resetAllMocks();
  window.confirm = vi.fn(() => true);
  auth.mockResolvedValue({ authenticated: true, roleCodes: ["SYSTEM_ADMIN"], permissionCodes: ["M02_READ", "M03_READ", "M04_READ"] });
  catalogRequest.mockResolvedValue(catalog);
  mappingRequest.mockImplementation(async (roleCode) => mapping(roleCode as "SYSTEM_ADMIN" | "TEACHER"));
  replaceMapping.mockImplementation(async (roleCode, request) => mapping(roleCode as "SYSTEM_ADMIN" | "TEACHER", request.permissionCodes));
});
afterEach(() => vi.restoreAllMocks());

function apiError(code: string, status: number) {
  return new ApiRequestError({ code, message: "backend diagnostic", blocking: true }, status);
}

async function readyPage() {
  render(<PermissionManagementPage />);
  expect(await screen.findByRole("heading", { name: "系統管理者的角色功能對應" })).toBeInTheDocument();
}

describe("M04 permission management screen", () => {
  it("loads the fixed roles and renders the catalog by module with assignment/effect state", async () => {
    await readyPage();
    expect(screen.getByText("查詢角色功能對應")).toBeInTheDocument();
    expect(screen.getByText("目前已授權")).toBeInTheDocument();
    expect(screen.getByText("目前有效")).toBeInTheDocument();
    expect(screen.getByText("P1 功能，V1 停用。" )).toBeInTheDocument();
    expect(screen.getByText(/SYSTEM_ADMIN 不會自動取得授課權/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /新增角色|刪除角色|指派帳號角色/ })).not.toBeInTheDocument();
  });

  it("filters the displayed catalog without changing role mappings", async () => {
    const user = userEvent.setup();
    await readyPage();
    await user.selectOptions(screen.getByLabelText("功能模組"), "題庫");
    expect(screen.getByText("查詢題庫")).toBeInTheDocument();
    expect(screen.queryByText("查詢角色功能對應")).not.toBeInTheDocument();
    expect(replaceMapping).not.toHaveBeenCalled();
  });

  it("keeps disabled and non-assignable P1 permissions visible but unselectable", async () => {
    await readyPage();
    const checkbox = screen.getByRole("checkbox", { name: "授權 管理組織間競賽" });
    expect(checkbox).toBeDisabled();
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText("不可指派")).toBeInTheDocument();
  });

  it("submits the complete selected permission set once, after confirmation, and uses the API result", async () => {
    const user = userEvent.setup();
    await readyPage();
    await user.click(screen.getByRole("checkbox", { name: "授權 維護角色功能對應" }));
    await user.click(screen.getAllByRole("button", { name: "儲存完整權限集合" })[0]);

    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("完整權限集合取代"));
    expect(replaceMapping).toHaveBeenCalledTimes(1);
    expect(replaceMapping).toHaveBeenCalledWith("SYSTEM_ADMIN", { permissionCodes: ["M04_READ", "M04_WRITE"] });
    expect(await screen.findByRole("status")).toHaveTextContent("重新登入後套用");
    expect(screen.getByRole("checkbox", { name: "授權 維護角色功能對應" })).toBeChecked();
  });

  it("does not send a partial save when confirmation is cancelled", async () => {
    const user = userEvent.setup();
    window.confirm = vi.fn(() => false);
    await readyPage();
    await user.click(screen.getByRole("checkbox", { name: "授權 維護角色功能對應" }));
    await user.click(screen.getAllByRole("button", { name: "儲存完整權限集合" })[0]);
    expect(replaceMapping).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: "授權 維護角色功能對應" })).toBeChecked();
  });

  it("clears drafts and loads the newly selected role before saving", async () => {
    const user = userEvent.setup();
    await readyPage();
    await user.click(screen.getByRole("checkbox", { name: "授權 維護角色功能對應" }));
    await user.selectOptions(screen.getByLabelText("指定角色"), "TEACHER");
    await waitFor(() => expect(mappingRequest).toHaveBeenLastCalledWith("TEACHER"));
    expect(screen.getByRole("checkbox", { name: "授權 維護角色功能對應" })).not.toBeChecked();
    expect(screen.getAllByRole("button", { name: "儲存完整權限集合" })[0]).toBeDisabled();
  });

  it("redirects on 401 and renders a safe forbidden state on 403", async () => {
    auth.mockRejectedValueOnce(apiError("AUTHENTICATION_REQUIRED", 401));
    const { unmount } = render(<PermissionManagementPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    unmount();

    vi.clearAllMocks();
    auth.mockResolvedValue({ authenticated: true, roleCodes: ["SYSTEM_ADMIN"], permissionCodes: ["M02_READ", "M03_READ", "M04_READ"] });
    catalogRequest.mockRejectedValue(apiError("PERMISSION_REQUIRED", 403));
    render(<PermissionManagementPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("沒有查詢角色功能授權的權限");
    expect(screen.queryByText("查詢角色功能對應")).not.toBeInTheDocument();
  });

  it("shows a retryable unavailable-service message instead of treating failure as no permissions", async () => {
    catalogRequest.mockRejectedValue(apiError("PERMISSION_SERVICE_UNAVAILABLE", 503));
    render(<PermissionManagementPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("不代表角色沒有權限");
    expect(screen.getByRole("button", { name: "重試" })).toBeInTheDocument();
  });

  it("keeps the draft and avoids success messaging after a last-admin or conflict rejection", async () => {
    const user = userEvent.setup();
    replaceMapping.mockRejectedValue(apiError("LAST_EFFECTIVE_SYSTEM_ADMIN_REQUIRED", 409));
    await readyPage();
    await user.click(screen.getByRole("checkbox", { name: "授權 維護角色功能對應" }));
    await user.click(screen.getAllByRole("button", { name: "儲存完整權限集合" })[0]);

    expect(await screen.findByRole("alert")).toHaveTextContent("最後一位具必要管理能力的系統管理者");
    expect(screen.queryByText(/完整權限集合已由服務確認更新/)).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "授權 維護角色功能對應" })).toBeChecked();
  });

  it("blocks saving if an existing assignment is no longer assignable", async () => {
    mappingRequest.mockResolvedValueOnce(mapping("SYSTEM_ADMIN", ["M04_READ", "M11_ORGANIZATION_COMPETITION_WRITE"]));
    await readyPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("已停用或不可指派的既有授權");
    expect(screen.getAllByRole("button", { name: "儲存完整權限集合" })[0]).toBeDisabled();
  });
});
