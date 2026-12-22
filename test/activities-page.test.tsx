import { render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import { listQuestionSets } from "@/lib/api/question-sets";
import {
  confirmGrouping,
  createActivity,
  createJoinInformation,
  endActivity,
  getActivity,
  listActivities,
  revokeJoinInformation,
  startActivity,
  unlockAndRebuildGrouping,
  updateActivitySettings,
} from "@/lib/api/activities";
import ActivitiesPage, { isCompatibleMode } from "@/app/admin/activities/page";

const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace } };
});

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api/auth", () => ({ getLoginSession: vi.fn() }));
vi.mock("@/lib/api/question-sets", () => ({ listQuestionSets: vi.fn() }));
vi.mock("@/lib/api/activities", () => ({
  ACTIVITY_STATUSES: ["NOT_STARTED", "IN_PROGRESS", "ENDED"],
  GROUPING_MODES: ["INDIVIDUAL", "TEAM"],
  LEADERBOARD_MODES: ["NONE", "INDIVIDUAL", "TEAM"],
  confirmGrouping: vi.fn(),
  createActivity: vi.fn(),
  createJoinInformation: vi.fn(),
  endActivity: vi.fn(),
  getActivity: vi.fn(),
  listActivities: vi.fn(),
  revokeJoinInformation: vi.fn(),
  startActivity: vi.fn(),
  unlockAndRebuildGrouping: vi.fn(),
  updateActivitySettings: vi.fn(),
}));

const auth = vi.mocked(getLoginSession);
const list = vi.mocked(listActivities);
const detail = vi.mocked(getActivity);
const createSetList = vi.mocked(listQuestionSets);
const createAct = vi.mocked(createActivity);
const startAct = vi.mocked(startActivity);
const endAct = vi.mocked(endActivity);
const updateSettings = vi.mocked(updateActivitySettings);
const confirmGrp = vi.mocked(confirmGrouping);
const rebuild = vi.mocked(unlockAndRebuildGrouping);
const joinCreate = vi.mocked(createJoinInformation);
const joinRevoke = vi.mocked(revokeJoinInformation);

const summary = {
  activityId: "a1",
  title: "期中複習",
  activityDate: "2026-12-20",
  organizer: "資管系",
  status: "NOT_STARTED" as const,
  groupingMode: "INDIVIDUAL" as const,
  leaderboardMode: "NONE" as const,
  scoringEnabled: false,
  anonymousMode: null,
  nicknameEnabled: null,
  modeLocked: false,
  groupingLocked: false,
  questionCount: 5,
  teamCount: 0,
  teamNames: [],
  hasJoinInformation: false,
  createdAt: "2026-01-01T00:00:00.000Z",
};
const withJoin = (overrides: Record<string, unknown> = {}) => ({
  ...summary,
  joinInformation: null,
  ...overrides,
}) as unknown as typeof detailBase;
const detailBase = {
  ...summary,
  joinInformation: {
    gamePin: "012345",
    qrCodePayload: "https://join.example/012345",
    joinUrl: "https://join.example/012345",
    generation: 1,
  },
};
const questionSet = {
  questionSetId: "qs1",
  name: "資料庫概論",
  topic: null,
  description: null,
  tags: [],
  questionCount: 5,
  isDeleted: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};
const listResponse = {
  items: [summary],
  page: 1,
  limit: 20,
  totalItems: 1,
  totalPages: 1,
  hasNextPage: false,
};

beforeEach(() => {
  vi.resetAllMocks();
  window.confirm = vi.fn(() => true);
  auth.mockResolvedValue({
    authenticated: true,
    roleCodes: ["TEACHER"],
    permissionCodes: ["M06_READ", "M06_WRITE"],
  });
  list.mockResolvedValue(listResponse);
  detail.mockResolvedValue(detailBase);
});
afterEach(() => vi.restoreAllMocks());

function apiError(code: string, status: number) {
  return new ApiRequestError({ code, message: "backend diagnostic", blocking: true }, status);
}

describe("M06 activity mode compatibility rule (D04)", () => {
  it("accepts only INDIVIDUAL+NONE/INDIVIDUAL and TEAM+NONE/TEAM", () => {
    expect(isCompatibleMode("INDIVIDUAL", "NONE")).toBe(true);
    expect(isCompatibleMode("INDIVIDUAL", "INDIVIDUAL")).toBe(true);
    expect(isCompatibleMode("TEAM", "NONE")).toBe(true);
    expect(isCompatibleMode("TEAM", "TEAM")).toBe(true);
    expect(isCompatibleMode("INDIVIDUAL", "TEAM")).toBe(false);
    expect(isCompatibleMode("TEAM", "INDIVIDUAL")).toBe(false);
  });
});

describe("M06 activity management screen", () => {
  it("lists activities with status labels, mode, and locking state", async () => {
    const { container } = render(<ActivitiesPage />);
    expect(await screen.findByText("期中複習")).toBeInTheDocument();
    expect(within(container.querySelector("tbody") as HTMLElement).getByText("尚未開始")).toBeInTheDocument();
    expect(screen.getByText(/INDIVIDUAL \+ NONE/)).toBeInTheDocument();
    expect(screen.queryByText(/模式已鎖定/)).not.toBeInTheDocument();
  });

  it("filters by status and requests the backend with the query parameter", async () => {
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    await user.click(await screen.findByRole("button", { name: "進行中" }));
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "IN_PROGRESS" })));
  });

  it("creates an activity with the selected question set and reports snapshot + default modes", async () => {
    createSetList.mockResolvedValue({
      items: [questionSet],
      page: 1,
      limit: 100,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    createAct.mockResolvedValue(detailBase);
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    await user.click(await screen.findByRole("button", { name: "建立教學活動" }));
    await screen.findByRole("form", { name: "建立活動表單" });
    await user.type(screen.getByLabelText(/活動名稱（必填）/), "期末複習");
    await user.selectOptions(screen.getByLabelText(/選擇題庫/), "qs1");
    await user.click(screen.getByRole("button", { name: "建立活動" }));

    await waitFor(() => expect(createAct).toHaveBeenCalledTimes(1));
    const [body, idempotencyKey] = createAct.mock.calls[0];
    expect(body).toEqual({
      title: "期末複習",
      questionSetId: "qs1",
    });
    expect(typeof idempotencyKey).toBe("string");
    expect(idempotencyKey.length).toBeGreaterThan(0);
    // CreateActivityDto 不含模式欄位：預設 INDIVIDUAL+NONE 由後端套用
    expect(Object.keys(body ?? {})).not.toContain("groupingMode");
    expect(screen.queryByText(/模式預設 INDIVIDUAL \+ NONE/)).toBeInTheDocument();
  });

  it("rejects locally when the title or question set is missing without calling the API", async () => {
    createSetList.mockResolvedValue({
      items: [questionSet],
      page: 1,
      limit: 100,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    });
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    await user.click(await screen.findByRole("button", { name: "建立教學活動" }));
    await screen.findByRole("form", { name: "建立活動表單" });
    await user.click(screen.getByRole("button", { name: "建立活動" }));

    expect(await screen.findByText(/活動名稱必填/)).toBeInTheDocument();
    expect(createAct).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/活動名稱（必填）/), "只有名稱");
    await user.click(screen.getByRole("button", { name: "建立活動" }));
    expect(await screen.findByText(/請選擇一個本人題庫/)).toBeInTheDocument();
    expect(createAct).not.toHaveBeenCalled();
  });

  it("rejects an incompatible mode combination locally without saving", async () => {
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    await user.click(await screen.findByRole("button", { name: "活動設定" }));
    await screen.findByRole("form", { name: "活動基本資料與模式" });
    await user.clear(screen.getByLabelText("活動名稱（必填）"));
    await user.type(screen.getByLabelText("活動名稱（必填）"), "期中複習");
    await user.selectOptions(screen.getByLabelText(/leaderboard_mode/), "TEAM");
    await user.click(screen.getByRole("button", { name: "保存活動設定" }));

    expect(await screen.findByText(/模式組合不支援/)).toBeInTheDocument();
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it("saves compatible mode changes and explains leaderboard publication rule", async () => {
    const updated = { ...detailBase, groupingMode: "TEAM" as const, leaderboardMode: "NONE" as const, teamNames: ["一隊", "二隊"], teamCount: 2 };
    updateSettings.mockResolvedValue(updated);
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    await user.click(await screen.findByRole("button", { name: "活動設定" }));
    await screen.findByRole("form", { name: "活動基本資料與模式" });
    await user.selectOptions(screen.getByLabelText(/grouping_mode/), "TEAM");
    await user.type(screen.getByLabelText(/隊名/), "一隊{enter}二隊");
    await user.click(screen.getByRole("button", { name: "保存活動設定" }));

    await waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(1));
    expect(updateSettings.mock.calls[0][1]).toEqual({
      title: "期中複習",
      organizer: "資管系",
      groupingMode: "TEAM",
      teamNames: ["一隊", "二隊"],
    });
    expect(await screen.findByText(/仍須由老師依 M07 規則公布/)).toBeInTheDocument();
  });

  it("blocks switching to TEAM locally when no team names are provided", async () => {
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    await user.click(await screen.findByRole("button", { name: "活動設定" }));
    await screen.findByRole("form", { name: "活動基本資料與模式" });
    await user.selectOptions(screen.getByLabelText(/grouping_mode/), "TEAM");
    await user.click(screen.getByRole("button", { name: "保存活動設定" }));

    expect(await screen.findByText(/必須提供 2 至 10 個不重複的隊名/)).toBeInTheDocument();
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it("confirms grouping with confirmation dialog and reports the immediate lock", async () => {
    confirmGrp.mockResolvedValue({ ...detailBase, groupingLocked: true, groupingMode: "TEAM" as const, leaderboardMode: "TEAM" as const });
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    // 明細須為 TEAM 模式才出現分組按鈕
    detail.mockResolvedValue({ ...detailBase, groupingMode: "TEAM" as const, leaderboardMode: "TEAM" as const, teamNames: ["一隊", "二隊"], teamCount: 2 });
    await user.click(await screen.findByRole("button", { name: "活動設定" }));
    const confirmButton = await screen.findByRole("button", { name: /確認分組/ });
    await user.click(confirmButton);

    expect(await screen.findByText(/隊伍安排與模式即時鎖定/)).toBeInTheDocument();
    expect(confirmGrp).toHaveBeenCalledWith("a1");
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("即鎖定隊伍安排"));
  });

  it("offers unlock-rebuild only before the first scored question opens, per backend contract", async () => {
    rebuild.mockResolvedValue({ ...detailBase, groupingLocked: false, groupingMode: "TEAM" as const, leaderboardMode: "TEAM" as const });
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    detail.mockResolvedValue({
      ...detailBase,
      groupingMode: "TEAM" as const,
      leaderboardMode: "TEAM" as const,
      groupingLocked: true,
      teamNames: ["一隊", "二隊"],
      teamCount: 2,
      modeLocked: false,
    });
    await user.click(await screen.findByRole("button", { name: "活動設定" }));
    const unlockButton = await screen.findByRole("button", { name: "解鎖／重建分組" });
    await user.click(unlockButton);

    await waitFor(() => expect(rebuild).toHaveBeenCalledWith("a1", {}));
    expect(await screen.findByText(/已解鎖並重建分組/)).toBeInTheDocument();
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("原子解除原分組鎖定"));
  });

  it("blocks mode changes via API after the first scored question opened (MODE_LOCKED)", async () => {
    updateSettings.mockRejectedValue(apiError("MODE_LOCKED", 409));
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    await user.click(await screen.findByRole("button", { name: "活動設定" }));
    await screen.findByRole("form", { name: "活動基本資料與模式" });
    await user.click(screen.getByRole("button", { name: "保存活動設定" }));

    expect(await screen.findByText(/不得解鎖、重建或變更模式/)).toBeInTheDocument();
  });

  it("starts and ends an activity; ending requires confirm and reports idempotency", async () => {
    startAct.mockResolvedValue(withJoin({ status: "IN_PROGRESS" as const }));
    endAct.mockResolvedValue(withJoin({ status: "ENDED" as const }));
    window.confirm = vi.fn(() => false);
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    const row = (await screen.findByText("期中複習")).closest("tr");
    await user.click(within(row as HTMLElement).getByRole("button", { name: "結束活動" }));
    expect(endAct).not.toHaveBeenCalled();

    window.confirm = vi.fn(() => true);
    const row2 = (await screen.findByText("期中複習")).closest("tr");
    await user.click(within(row2 as HTMLElement).getByRole("button", { name: "結束活動" }));
    await waitFor(() => expect(endAct).toHaveBeenCalledWith("a1"));
    expect(await screen.findByText(/重複結束為冪等成功/)).toBeInTheDocument();
  });

  it("creates, rotates, and revokes join information as a whole set", async () => {
    joinCreate.mockResolvedValue({ ...detailBase.joinInformation, generation: 2, gamePin: "654321" });
    joinRevoke.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    await user.click(await screen.findByRole("button", { name: "產生加入資訊" }));

    await waitFor(() => expect(joinCreate).toHaveBeenCalledTimes(1));
    expect(joinCreate.mock.calls[0][0]).toBe("a1");
    expect(typeof joinCreate.mock.calls[0][1]).toBe("string");
    await screen.findByText(/Game PIN 654321/);
    await screen.findByText("012345");
    expect(await screen.findByText(/第 2 組/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "撤銷加入資訊" }));
    await waitFor(() => expect(joinRevoke).toHaveBeenCalledWith("a1"));
  });

  it("offers rotate instead of create based on the list row, without opening the detail panel", async () => {
    // 回歸：舊版以「右側明細是否開啟且已有加入資訊」判斷，導致未開明細時
    // 已有 PIN 的活動仍顯示「產生加入資訊」，按下即靜默作廢舊 PIN。
    list.mockResolvedValue({ ...listResponse, items: [{ ...summary, hasJoinInformation: true }] });
    detail.mockResolvedValue({ ...detailBase, hasJoinInformation: true });
    joinCreate.mockResolvedValue({ ...detailBase.joinInformation, generation: 2, gamePin: "654321" });

    const user = userEvent.setup();
    render(<ActivitiesPage />);

    // 未開啟明細時，清單列即應顯示輪替。
    const rotateButton = await screen.findByRole("button", { name: "輪替加入資訊" });
    expect(screen.queryByRole("button", { name: "產生加入資訊" })).not.toBeInTheDocument();

    await user.click(rotateButton);
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("整組一併失效"));
    await waitFor(() => expect(joinCreate).toHaveBeenCalledTimes(1));
  });

  it("asks for confirmation before creating join information", async () => {
    window.confirm = vi.fn(() => false);
    joinCreate.mockResolvedValue({ ...detailBase.joinInformation, generation: 1 });
    const user = userEvent.setup();
    render(<ActivitiesPage />);
    await user.click(await screen.findByRole("button", { name: "產生加入資訊" }));

    expect(joinCreate).not.toHaveBeenCalled();
  });

  it("shows a read-only notice without mutation buttons when lacking M06_WRITE", async () => {
    auth.mockResolvedValue({ authenticated: true, roleCodes: ["TEACHER"], permissionCodes: ["M06_READ"] });
    render(<ActivitiesPage />);
    expect(await screen.findByText("期中複習")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "建立教學活動" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "開始活動" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "結束活動" })).not.toBeInTheDocument();
  });

  it("redirects unauthenticated users to /login and shows a retryable list error on 403", async () => {
    auth.mockRejectedValueOnce(apiError("AUTHENTICATION_REQUIRED", 401));
    render(<ActivitiesPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));

    vi.clearAllMocks();
    auth.mockResolvedValue({ authenticated: true, roleCodes: ["TEACHER"], permissionCodes: ["M06_READ"] });
    list.mockRejectedValue(apiError("ACTIVITY_FORBIDDEN", 403));
    render(<ActivitiesPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/沒有查詢活動的權限/);
  });
});
