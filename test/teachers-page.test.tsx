import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TeacherManagementPage from "@/app/admin/teachers/page";
import { ApiRequestError } from "@/lib/api/client";
import { createTeacher, replaceTeacherRoles } from "@/lib/api/accounts";
import { getLoginSession } from "@/lib/api/auth";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/lib/api/auth", () => ({ getLoginSession: vi.fn() }));
vi.mock("@/lib/api/accounts", () => ({ createTeacher: vi.fn(), replaceTeacherRoles: vi.fn() }));

const created = {
  accountId: "7aa87ec2-e76b-476c-a7f9-01c70a3c31d6",
  status: "INVITED" as const,
  name: "王小明",
  accountName: "teacher.wang",
  email: "teacher.wang@example.test",
  roles: ["TEACHER"] as ["TEACHER"],
  inviteExpiresAt: "2026-11-30T00:00:00.000Z",
};

beforeEach(() => {
  vi.mocked(getLoginSession).mockResolvedValue({} as never);
  vi.mocked(createTeacher).mockReset();
  vi.mocked(replaceTeacherRoles).mockReset();
  replace.mockReset();
});

describe("TeacherManagementPage", () => {
  it("validates required fields and E.164 phone before sending a request", async () => {
    const user = userEvent.setup();
    render(<TeacherManagementPage />);
    await screen.findByRole("heading", { name: "新增老師" });
    await user.type(screen.getByLabelText("姓名"), "  ");
    await user.type(screen.getByLabelText("帳號名稱（非登入識別）"), "x!");
    await user.type(screen.getByLabelText("Email（登入識別）"), "bad-email");
    await user.type(screen.getByLabelText("聯絡電話（選填，E.164 格式）"), "0912");
    await user.click(screen.getByRole("button", { name: "建立並寄送邀請" }));

    expect(screen.getByText(/姓名必填/)).toBeTruthy();
    expect(screen.getByText(/帳號名稱須為/)).toBeTruthy();
    expect(screen.getByText(/請輸入有效 Email/)).toBeTruthy();
    expect(screen.getByText(/電話須為 E.164 格式/)).toBeTruthy();
    expect(createTeacher).not.toHaveBeenCalled();
  });

  it("creates a teacher and reports the API-confirmed invited state", async () => {
    const user = userEvent.setup();
    vi.mocked(createTeacher).mockResolvedValue(created);
    render(<TeacherManagementPage />);
    await screen.findByRole("heading", { name: "新增老師" });
    await user.type(screen.getByLabelText("姓名"), created.name);
    await user.type(screen.getByLabelText("帳號名稱（非登入識別）"), created.accountName);
    await user.type(screen.getByLabelText("Email（登入識別）"), created.email);
    await user.click(screen.getByRole("button", { name: "建立並寄送邀請" }));

    expect(await screen.findByText("老師帳號已建立（已邀請）")).toBeTruthy();
    expect(createTeacher).toHaveBeenCalledWith({
      name: created.name,
      accountName: created.accountName,
      email: created.email,
    });
    expect(screen.getByText(/不會取得邀請連結或密碼/)).toBeTruthy();
  });

  it("does not report success or erase form data after a duplicate conflict", async () => {
    const user = userEvent.setup();
    vi.mocked(createTeacher).mockRejectedValue(new ApiRequestError({ code: "ACCOUNT_NAME_ALREADY_EXISTS", message: "Conflict", blocking: false }, 409));
    render(<TeacherManagementPage />);
    await screen.findByRole("heading", { name: "新增老師" });
    const name = screen.getByLabelText("姓名");
    await user.type(name, created.name);
    await user.type(screen.getByLabelText("帳號名稱（非登入識別）"), created.accountName);
    await user.type(screen.getByLabelText("Email（登入識別）"), created.email);
    await user.click(screen.getByRole("button", { name: "建立並寄送邀請" }));

    expect((await screen.findAllByText(/帳號名稱已被使用/)).length).toBeGreaterThan(0);
    expect((name as HTMLInputElement).value).toBe(created.name);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("submits the complete role set for a newly created teacher and handles conflicts", async () => {
    const user = userEvent.setup();
    vi.mocked(createTeacher).mockResolvedValue(created);
    vi.mocked(replaceTeacherRoles).mockRejectedValue(new ApiRequestError({ code: "LAST_EFFECTIVE_SYSTEM_ADMIN_REQUIRED", message: "Conflict", blocking: false }, 409));
    render(<TeacherManagementPage />);
    await screen.findByRole("heading", { name: "新增老師" });
    await user.type(screen.getByLabelText("姓名"), created.name);
    await user.type(screen.getByLabelText("帳號名稱（非登入識別）"), created.accountName);
    await user.type(screen.getByLabelText("Email（登入識別）"), created.email);
    await user.click(screen.getByRole("button", { name: "建立並寄送邀請" }));
    await screen.findByRole("heading", { name: "指派老師角色" });
    await user.click(screen.getByLabelText("系統管理者"));
    await user.click(screen.getByRole("button", { name: "保存完整角色集合" }));

    await waitFor(() => expect(replaceTeacherRoles).toHaveBeenCalledWith(created.accountId, { roleCodes: ["TEACHER", "SYSTEM_ADMIN"] }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/須保留至少一位有效系統管理者/);
    expect(screen.queryByText(/角色指派已更新/)).toBeNull();
  });

  it("rejects an empty role set without calling the backend", async () => {
    const user = userEvent.setup();
    vi.mocked(createTeacher).mockResolvedValue(created);
    render(<TeacherManagementPage />);
    await screen.findByRole("heading", { name: "新增老師" });
    await user.type(screen.getByLabelText("姓名"), created.name);
    await user.type(screen.getByLabelText("帳號名稱（非登入識別）"), created.accountName);
    await user.type(screen.getByLabelText("Email（登入識別）"), created.email);
    await user.click(screen.getByRole("button", { name: "建立並寄送邀請" }));
    await screen.findByRole("heading", { name: "指派老師角色" });
    await user.click(screen.getByLabelText("老師"));
    await user.click(screen.getByRole("button", { name: "保存完整角色集合" }));
    expect(screen.getByRole("alert").textContent).toMatch(/至少須保留一個角色/);
    expect(replaceTeacherRoles).not.toHaveBeenCalled();
  });

  it("redirects to login when the session is expired", async () => {
    vi.mocked(getLoginSession).mockRejectedValue(new ApiRequestError({ code: "AUTHENTICATION_REQUIRED", message: "Unauthenticated", blocking: false }, 401));
    render(<TeacherManagementPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });
});
