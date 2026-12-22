import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TeacherManagementPage from "@/app/admin/teachers/page";
import { ApiRequestError } from "@/lib/api/client";
import {
  activateInvitedTeacher,
  createTeacher,
  executeTeacherBatch,
  getTeacher,
  listTeacherActivities,
  listTeachers,
  reactivateTeacher,
  replaceTeacherRoles,
  requestTeacherPasswordReset,
  resendTeacherInvitation,
  updateTeacher,
} from "@/lib/api/accounts";
import { getLoginSession } from "@/lib/api/auth";

const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace } };
});
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api/auth", () => ({ getLoginSession: vi.fn() }));
vi.mock("@/lib/api/accounts", () => ({
  activateInvitedTeacher: vi.fn(),
  createTeacher: vi.fn(),
  executeTeacherBatch: vi.fn(),
  getTeacher: vi.fn(),
  listTeacherActivities: vi.fn(),
  listTeachers: vi.fn(),
  reactivateTeacher: vi.fn(),
  replaceTeacherRoles: vi.fn(),
  requestTeacherPasswordReset: vi.fn(),
  resendTeacherInvitation: vi.fn(),
  updateTeacher: vi.fn(),
}));

const created = {
  accountId: "7aa87ec2-e76b-476c-a7f9-01c70a3c31d6",
  status: "INVITED" as const,
  name: "王小明",
  accountName: "teacher.wang",
  email: "teacher.wang@example.test",
  roles: ["TEACHER"] as ["TEACHER"],
  inviteExpiresAt: "2026-11-30T00:00:00.000Z",
};
const teacherDetail = {
  accountId: created.accountId,
  status: "ACTIVE" as const,
  name: created.name,
  accountName: created.accountName,
  email: created.email,
  emailVerified: true,
  roleCodes: ["TEACHER"] as ["TEACHER"],
  phone: null,
  updatedAt: "2026-11-28T00:00:00.000Z",
};
const emptyList = { items: [], page: 1, limit: 20, totalItems: 0, totalPages: 0, hasNextPage: false };

beforeEach(() => {
  vi.mocked(getLoginSession).mockResolvedValue({} as never);
  vi.mocked(createTeacher).mockReset();
  vi.mocked(executeTeacherBatch).mockReset();
  vi.mocked(getTeacher).mockReset().mockResolvedValue(teacherDetail);
  vi.mocked(listTeacherActivities).mockReset().mockResolvedValue(emptyList);
  vi.mocked(listTeachers).mockReset().mockResolvedValue(emptyList);
  vi.mocked(activateInvitedTeacher).mockReset();
  vi.mocked(reactivateTeacher).mockReset();
  vi.mocked(replaceTeacherRoles).mockReset();
  vi.mocked(requestTeacherPasswordReset).mockReset();
  vi.mocked(resendTeacherInvitation).mockReset();
  vi.mocked(updateTeacher).mockReset();
  replace.mockReset();
});

describe("TeacherManagementPage", () => {
  it("validates required fields and E.164 phone before sending a request", async () => {
    const user = userEvent.setup();
    render(<TeacherManagementPage />);
    await screen.findByRole("heading", { name: "新增老師" });
    await user.type(screen.getByLabelText("姓名"), "  ");
    await user.type(screen.getByLabelText("帳號名稱"), "x!");
    await user.type(screen.getByLabelText("Email"), "bad-email");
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
    await user.type(screen.getByLabelText("帳號名稱"), created.accountName);
    await user.type(screen.getByLabelText("Email"), created.email);
    await user.click(screen.getByRole("button", { name: "建立並寄送邀請" }));

    expect((await screen.findByRole("status")).textContent).toMatch(/已建立 王小明.*狀態為已邀請/);
    expect(createTeacher).toHaveBeenCalledWith({
      name: created.name,
      accountName: created.accountName,
      email: created.email,
    });
    expect(screen.getByText(/成功回覆不代表邀請郵件已送達/)).toBeTruthy();
  });

  it("does not report success or erase form data after a duplicate conflict", async () => {
    const user = userEvent.setup();
    vi.mocked(createTeacher).mockRejectedValue(new ApiRequestError({ code: "ACCOUNT_NAME_ALREADY_EXISTS", message: "Conflict", blocking: false }, 409));
    render(<TeacherManagementPage />);
    await screen.findByRole("heading", { name: "新增老師" });
    const name = screen.getByLabelText("姓名");
    await user.type(name, created.name);
    await user.type(screen.getByLabelText("帳號名稱"), created.accountName);
    await user.type(screen.getByLabelText("Email"), created.email);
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
    await user.type(screen.getByLabelText("帳號名稱"), created.accountName);
    await user.type(screen.getByLabelText("Email"), created.email);
    await user.click(screen.getByRole("button", { name: "建立並寄送邀請" }));
    await screen.findByRole("heading", { name: "老師明細與操作" });
    await user.click(screen.getByLabelText("系統管理者"));
    await user.click(screen.getByRole("button", { name: "保存角色集合" }));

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
    await user.type(screen.getByLabelText("帳號名稱"), created.accountName);
    await user.type(screen.getByLabelText("Email"), created.email);
    await user.click(screen.getByRole("button", { name: "建立並寄送邀請" }));
    await screen.findByRole("heading", { name: "老師明細與操作" });
    await user.click(screen.getByLabelText("老師"));
    await user.click(screen.getByRole("button", { name: "保存角色集合" }));
    expect(screen.getByRole("alert").textContent).toMatch(/至少須保留一個角色/);
    expect(replaceTeacherRoles).not.toHaveBeenCalled();
  });

  it("loads the real paged list, applies search, and opens details", async () => {
    const user = userEvent.setup();
    vi.mocked(listTeachers).mockResolvedValue({
      items: [{
        accountId: created.accountId,
        status: "ACTIVE",
        name: created.name,
        accountName: created.accountName,
        email: created.email,
        updatedAt: teacherDetail.updatedAt,
      }],
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    render(<TeacherManagementPage />);
    await screen.findByText(created.accountName);
    expect(screen.getByRole("cell", { name: "使用中" }).className).toContain("whitespace-nowrap");
    expect(screen.getByRole("button", { name: "檢視" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "管理" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "檢視／管理" })).toBeNull();
    expect(listTeachers).toHaveBeenCalledWith({ page: 1, limit: 20, sortBy: "createdAt", sortDirection: "desc" });

    await user.type(screen.getByLabelText("搜尋姓名、帳號或 Email"), "王小明");
    await user.click(screen.getByRole("button", { name: "搜尋" }));
    await waitFor(() => expect(listTeachers).toHaveBeenCalledWith(
      expect.objectContaining({ search: "王小明" }),
    ));
    await user.click(screen.getByRole("button", { name: "檢視" }));
    expect(await screen.findByText(/Email 已驗證/)).toBeTruthy();
    expect(getTeacher).toHaveBeenCalledWith(created.accountId);
  });

  it("renders activity aggregates without leaderboard or personal fields", async () => {
    const user = userEvent.setup();
    vi.mocked(listTeachers).mockResolvedValue({
      items: [{
        accountId: created.accountId,
        status: "ACTIVE",
        name: created.name,
        accountName: created.accountName,
        email: created.email,
        updatedAt: teacherDetail.updatedAt,
      }],
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    vi.mocked(listTeacherActivities).mockResolvedValue({
      items: [{
        activityId: "activity-1",
        title: "第一次測驗",
        activityDate: "2026-11-28T12:00:00.000Z",
        status: "ENDED",
        joinedCount: 12,
        summary: { overallCorrectRate: 0.75, overallCompletionRate: 0.5, textFeedbackCount: 2 },
        questions: [{
          questionId: "question-1",
          questionNumber: 1,
          questionType: "SINGLE_CHOICE",
          eligibleCount: 12,
          answeredCount: 10,
          correctRate: 0.8,
          answerDistribution: [{ option: "A", count: 8 }],
        }],
      } as never],
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    render(<TeacherManagementPage />);
    await screen.findByText(created.accountName);
    await user.click(screen.getByRole("button", { name: "檢視" }));

    expect(await screen.findByText("第一次測驗")).toBeTruthy();
    expect(screen.getByText(/整體正確率：75%・完成率：50%/)).toBeTruthy();
    expect(screen.getByText(/文字回饋：2・題目數：1/)).toBeTruthy();
    expect(screen.queryByText(/排行榜第|個人分數：|個人排名/)).toBeNull();
  });

  it("submits the selected teachers as a stable batch request and reports completion", async () => {
    const user = userEvent.setup();
    vi.mocked(listTeachers).mockResolvedValue({
      items: [{
        accountId: created.accountId,
        status: "ACTIVE",
        name: created.name,
        accountName: created.accountName,
        email: created.email,
        updatedAt: teacherDetail.updatedAt,
      }],
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    vi.mocked(executeTeacherBatch).mockResolvedValue({
      batchId: "batch-1",
      operation: "ENABLE",
      status: "COMPLETED",
      itemCount: 1,
      items: [{ accountId: created.accountId, status: "APPLIED" }],
    });
    render(<TeacherManagementPage />);
    await screen.findByText(created.accountName);
    await user.click(screen.getByLabelText(`選取 ${created.name}`));
    await user.selectOptions(screen.getByLabelText("批次操作"), "ENABLE");
    await user.click(screen.getByRole("button", { name: "執行批次（1）" }));

    await waitFor(() => expect(executeTeacherBatch).toHaveBeenCalledWith(
      { operation: "ENABLE", items: [{ accountId: created.accountId }] },
      expect.any(String),
    ));
    expect((await screen.findByRole("status")).textContent).toContain("批次完成：1 筆已套用。");
  });

  it("updates teacher basics with the selected optimistic-lock version", async () => {
    const user = userEvent.setup();
    vi.mocked(listTeachers).mockResolvedValue({
      items: [{
        accountId: created.accountId,
        status: "ACTIVE",
        name: created.name,
        accountName: created.accountName,
        email: created.email,
        updatedAt: teacherDetail.updatedAt,
      }],
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    vi.mocked(updateTeacher).mockResolvedValue({ ...teacherDetail, name: "新姓名", updatedAt: "2026-11-29T00:00:00.000Z" });
    render(<TeacherManagementPage />);
    await screen.findByText(created.accountName);
    await user.click(screen.getByRole("button", { name: "檢視" }));
    await screen.findByText(/Email 已驗證/);

    const names = screen.getAllByLabelText("姓名");
    await user.clear(names[1]);
    await user.type(names[1], "新姓名");
    await user.click(screen.getByRole("button", { name: "儲存基本資料" }));
    await waitFor(() => expect(updateTeacher).toHaveBeenCalledWith(created.accountId, {
      expectedUpdatedAt: teacherDetail.updatedAt,
      name: "新姓名",
      accountName: created.accountName,
      email: created.email,
      phone: null,
    }));
  });

  it("reactivates disabled teachers without restoring revoked sessions", async () => {
    const user = userEvent.setup();
    vi.mocked(listTeachers).mockResolvedValue({
      items: [{ ...teacherDetail, status: "DISABLED" }],
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    vi.mocked(getTeacher).mockResolvedValue({ ...teacherDetail, status: "DISABLED" });
    vi.mocked(reactivateTeacher).mockResolvedValue({ accountId: created.accountId, status: "ACTIVE" });
    render(<TeacherManagementPage />);
    await screen.findByText(created.accountName);
    await user.click(screen.getByRole("button", { name: "檢視" }));
    await screen.findByRole("button", { name: "重新啟用" });
    expect(screen.queryByRole("button", { name: "發起密碼重設" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "重新啟用" }));
    expect(await screen.findByText(/帳號已重新啟用；先前撤銷的 Session 不會恢復/)).toBeTruthy();
    expect(reactivateTeacher).toHaveBeenCalledWith(created.accountId);
  });

  it("directly activates invited teachers without marking Email verified", async () => {
    const user = userEvent.setup();
    vi.mocked(listTeachers).mockResolvedValue({
      items: [{ ...teacherDetail, status: "INVITED" }],
      page: 1, limit: 20, totalItems: 1, totalPages: 1, hasNextPage: false,
    });
    vi.mocked(getTeacher).mockResolvedValue({ ...teacherDetail, status: "INVITED", emailVerified: false });
    vi.mocked(activateInvitedTeacher).mockResolvedValue({ accountId: created.accountId, status: "ACTIVE" });
    render(<TeacherManagementPage />);
    await screen.findByText(created.accountName);
    await user.click(screen.getByRole("button", { name: "檢視" }));
    const activate = await screen.findByRole("button", { name: "直接啟用" });
    expect(screen.getByRole("button", { name: "重發邀請" })).toBeTruthy();
    vi.mocked(getTeacher).mockResolvedValueOnce({ ...teacherDetail, status: "ACTIVE", emailVerified: false });
    await user.click(activate);
    expect(await screen.findByText(/已設為使用中；Email 仍未驗證/)).toBeTruthy();
    expect(screen.getByText(/狀態：使用中/)).toBeTruthy();
    expect(screen.getByText(/Email 未驗證/)).toBeTruthy();
    expect(activateInvitedTeacher).toHaveBeenCalledWith(created.accountId);
  });

  it("resends invitations only for invited teachers and reports queued status", async () => {
    const user = userEvent.setup();
    vi.mocked(listTeachers).mockResolvedValue({
      items: [{ ...teacherDetail, status: "INVITED" }],
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    vi.mocked(getTeacher).mockResolvedValue({ ...teacherDetail, status: "INVITED" });
    vi.mocked(resendTeacherInvitation).mockResolvedValue({ status: "QUEUED", inviteExpiresAt: "2026-12-05T12:00:00.000Z" });
    render(<TeacherManagementPage />);
    await screen.findByText(created.accountName);
    await user.click(screen.getByRole("button", { name: "檢視" }));
    await user.click(await screen.findByRole("button", { name: "重發邀請" }));
    expect(await screen.findByText(/新邀請郵件已排程/)).toBeTruthy();
    expect(screen.getByText(/排程不代表郵件已送達/)).toBeTruthy();
    expect(resendTeacherInvitation).toHaveBeenCalledWith(created.accountId);
  });

  it("requests an admin password reset with non-enumerating feedback", async () => {
    const user = userEvent.setup();
    vi.mocked(listTeachers).mockResolvedValue({
      items: [{ ...teacherDetail, status: "ACTIVE" }],
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    vi.mocked(requestTeacherPasswordReset).mockResolvedValue({ message: "If eligible, instructions will be sent." });
    render(<TeacherManagementPage />);
    await screen.findByText(created.accountName);
    await user.click(screen.getByRole("button", { name: "檢視" }));
    await user.click(await screen.findByRole("button", { name: "發起密碼重設" }));
    expect(await screen.findByText(/密碼重設請求已受理/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/符合條件時/);
    expect(requestTeacherPasswordReset).toHaveBeenCalledWith(created.accountId);
  });

  it("redirects to login when the session is expired", async () => {
    vi.mocked(getLoginSession).mockRejectedValue(new ApiRequestError({ code: "AUTHENTICATION_REQUIRED", message: "Unauthenticated", blocking: false }, 401));
    render(<TeacherManagementPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });
});
