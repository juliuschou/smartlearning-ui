import { render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import QuestionSetsPage from "@/app/admin/question-sets/page";
import {
  copyQuestionSet,
  createQuestion,
  createQuestionSet,
  deleteQuestion,
  getQuestionSet,
  listQuestionSets,
  replaceQuestion,
  replaceQuestionSetTags,
  restoreQuestionSet,
  softDeleteQuestionSet,
  updateQuestionSet,
  type QuestionSetDetail,
} from "@/lib/api/question-sets";

const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace } };
});

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api/auth", () => ({ getLoginSession: vi.fn() }));
vi.mock("@/lib/api/question-sets", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/question-sets")>()),
  listQuestionSets: vi.fn(),
  getQuestionSet: vi.fn(),
  createQuestionSet: vi.fn(),
  updateQuestionSet: vi.fn(),
  softDeleteQuestionSet: vi.fn(),
  restoreQuestionSet: vi.fn(),
  copyQuestionSet: vi.fn(),
  replaceQuestionSetTags: vi.fn(),
  createQuestion: vi.fn(),
  replaceQuestion: vi.fn(),
  deleteQuestion: vi.fn(),
}));

const session = vi.mocked(getLoginSession);
const listRequest = vi.mocked(listQuestionSets);
const detailRequest = vi.mocked(getQuestionSet);
const createSetRequest = vi.mocked(createQuestionSet);
const updateSetRequest = vi.mocked(updateQuestionSet);
const deleteSetRequest = vi.mocked(softDeleteQuestionSet);
const restoreSetRequest = vi.mocked(restoreQuestionSet);
const copySetRequest = vi.mocked(copyQuestionSet);
const tagsRequest = vi.mocked(replaceQuestionSetTags);
const createQuestionRequest = vi.mocked(createQuestion);
const replaceQuestionRequest = vi.mocked(replaceQuestion);
const deleteQuestionRequest = vi.mocked(deleteQuestion);

const teacherPermissions = { authenticated: true as const, roleCodes: ["TEACHER"], permissionCodes: ["M05_READ", "M05_WRITE"] };
const readOnlyPermissions = { authenticated: true as const, roleCodes: ["TEACHER"], permissionCodes: ["M05_READ"] };

function listPayload() {
  return {
    items: [
      { questionSetId: "id-1", name: "資訊安全基礎", topic: "資訊安全", description: "授課用", tags: ["新人訓練", "資安"], questionCount: 4, isDeleted: false, createdAt: "2026-10-20T00:00:00Z", updatedAt: "2026-10-28T14:30:00Z" },
      { questionSetId: "id-deleted", name: "急救概論", topic: "職安", description: null, tags: ["公益"], questionCount: 1, isDeleted: true, createdAt: "2026-10-19T00:00:00Z", updatedAt: "2026-10-20T16:45:00Z" },
    ],
    page: 1,
    limit: 20,
    totalItems: 2,
    totalPages: 1,
    hasNextPage: false,
  };
}

function detailPayload(overrides: Partial<QuestionSetDetail> = {}): QuestionSetDetail {
  return {
    questionSetId: "id-1",
    name: "資訊安全基礎",
    topic: "資訊安全",
    description: "授課用",
    tags: ["新人訓練", "資安"],
    questionCount: 1,
    isDeleted: false,
    createdAt: "2026-10-20T00:00:00Z",
    updatedAt: "2026-10-28T14:30:00Z",
    copiedFromQuestionSetId: null,
    questions: [{
      questionId: "q-1",
      stem: "1 + 1 = ?",
      questionType: "SINGLE_CHOICE",
      sortOrder: 1,
      options: [
        { optionId: "o-1", optionText: "2", isCorrect: true, sortOrder: 1 },
        { optionId: "o-2", optionText: "3", isCorrect: false, sortOrder: 2 },
      ],
      createdAt: "2026-10-20T00:00:00Z",
      updatedAt: "2026-10-20T00:00:00Z",
    }],
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  window.confirm = vi.fn(() => true);
  session.mockResolvedValue(teacherPermissions);
  listRequest.mockResolvedValue(listPayload());
  detailRequest.mockResolvedValue(detailPayload());
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function apiError(status: number, code = "REQUEST_INVALID") {
  return new ApiRequestError({ code, message: "backend diagnostic", blocking: true }, status);
}

async function readyPage(permission = teacherPermissions) {
  session.mockResolvedValue(permission);
  render(<QuestionSetsPage />);
  expect(await screen.findByRole("heading", { name: "題庫管理" })).toBeInTheDocument();
  expect(await screen.findByText("資訊安全基礎")).toBeInTheDocument();
}

describe("M05 question-set management screen", () => {
  it("loads my list with search, filters, sort and deleted toggle", async () => {
    await readyPage();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/搜尋名稱、主題或標籤/), "資安");
    await user.click(screen.getByRole("button", { name: "搜尋" }));
    await waitFor(() => expect(listRequest).toHaveBeenLastCalledWith(expect.objectContaining({ search: "資安", topic: undefined, tag: undefined, page: 1, limit: 20, sortBy: "updatedAt", sortDirection: "desc" })));

    await user.selectOptions(screen.getByLabelText(/依主題篩選/), "資訊安全");
    await waitFor(() => expect(listRequest).toHaveBeenLastCalledWith(expect.objectContaining({ topic: "資訊安全" })));

    await user.click(screen.getByRole("checkbox", { name: /顯示已軟刪除/ }));
    await waitFor(() => expect(listRequest).toHaveBeenLastCalledWith(expect.objectContaining({ deleted: true })));
    expect(listRequest).toHaveBeenCalledWith(expect.objectContaining({ sortBy: "updatedAt", sortDirection: "desc" }));
  });

  it("shows an empty state and pagination info", async () => {
    listRequest.mockResolvedValue({ ...listPayload(), items: [], totalItems: 0 });
    render(<QuestionSetsPage />);
    expect(await screen.findByText("沒有符合條件的題庫。")).toBeInTheDocument();
    expect(screen.getByText(/共 0 筆｜第 1／1 頁（每頁 20 筆，上限 100）/)).toBeInTheDocument();

    const user = userEvent.setup();
    listRequest.mockResolvedValue(listPayload());
    await user.click(screen.getByRole("button", { name: "重新載入" }));
    expect(await screen.findByText(/共 2 筆｜第 1／1 頁（每頁 20 筆，上限 100）/)).toBeInTheDocument();
  });

  it("creates a question set after local required-name validation", async () => {
    const created = detailPayload({ questionSetId: "id-new", name: "新題庫", questions: [] });
    createSetRequest.mockResolvedValue(created);
    detailRequest.mockResolvedValue(created);
    await readyPage();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "建立題庫" }));
    await user.click(screen.getByRole("button", { name: "建立" }));
    expect(createSetRequest).not.toHaveBeenCalled();
    expect(screen.getAllByText("題庫名稱必填，去除前後空白後不得為空。").length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText(/題庫名稱（必填）/), "新題庫");
    await user.click(screen.getByRole("button", { name: "建立" }));
    expect(createSetRequest).toHaveBeenCalledWith({ name: "新題庫" });
    expect(await screen.findByText(/已建立題庫「新題庫」/)).toBeInTheDocument();
  });

  it("performs soft delete, restore and copy row actions with server results", async () => {
    copySetRequest.mockResolvedValue(detailPayload({ questionSetId: "id-copy", name: "資訊安全基礎（副本）" }));
    deleteSetRequest.mockResolvedValue(detailPayload({ isDeleted: true }));
    restoreSetRequest.mockResolvedValue(detailPayload({ questionSetId: "id-deleted", name: "急救概論" }));
    await readyPage();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "複製" }));
    expect(await screen.findByText(/已複製「資訊安全基礎」為獨立副本「資訊安全基礎（副本）」/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "刪除" }));
    expect(window.confirm).toHaveBeenCalledOnce();
    expect(deleteSetRequest).toHaveBeenCalledWith("id-1");
    await waitFor(() => expect(screen.getByText(/已軟刪除「資訊安全基礎」/)).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "復原" }));
    expect(restoreSetRequest).toHaveBeenCalledWith("id-deleted");
    await waitFor(() => expect(screen.getByText(/已復原「急救概論」/)).toBeInTheDocument());
  });

  it("does not offer restore/delete to a read-only user but still offers copy", async () => {
    await readyPage(readOnlyPermissions);
    expect(screen.getByRole("button", { name: "建立題庫" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "刪除" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "復原" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "複製" })).toBeEnabled();
  });

  it("updates set fields and replaces the complete tag set", async () => {
    updateSetRequest.mockResolvedValue(detailPayload());
    tagsRequest.mockResolvedValue(detailPayload({ tags: ["新人訓練", "資安", "內訓"] }));
    await readyPage();
    await openEditor();

    const user = userEvent.setup();
    await user.clear(screen.getByLabelText(/題庫名稱（必填）/, { selector: "#qs-name" }));
    await user.click(screen.getByRole("button", { name: "保存題庫" }));
    expect(updateSetRequest).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/題庫名稱（必填）/, { selector: "#qs-name" }), "（更新）");
    await user.type(screen.getByLabelText(/標籤（本人自訂、僅供本人題庫使用；以空白分隔多個；完整取代）/), " 內訓 ");
    await user.click(screen.getByRole("button", { name: "保存題庫" }));
    await waitFor(() => expect(updateSetRequest).toHaveBeenCalledWith("id-1", expect.objectContaining({ name: "（更新）" })));
    expect(tagsRequest).toHaveBeenCalledWith("id-1", { tags: ["新人訓練", "資安", "內訓"] });
  });

  async function openEditor() {
    if (!screen.queryByRole("heading", { name: "題庫管理" })) {
      await readyPage();
    }
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "維護題目" }));
    expect(await screen.findByText(/維護題庫：/)).toBeInTheDocument();
    return user;
  }

  it("validates question content against the type rules and refuses to submit", async () => {
    const user = await openEditorWithQuestion();
    await user.click(screen.getByRole("button", { name: "新增題目" }));

    await user.click(screen.getByRole("button", { name: "確定" }));
    expect(createQuestionRequest).not.toHaveBeenCalled();
    expect(screen.getByText("題幹必填，去除前後空白後不得為空。")).toBeInTheDocument();
    expect(screen.getByText("至少須有 2 個非空選項（每行一個）。")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/題幹（必填）/), "測試題幹");
    const options = screen.getByLabelText(/選項（每行一個/);
    await user.type(options, "甲\n甲");
    await user.click(screen.getByRole("button", { name: "確定" }));
    expect(createQuestionRequest).not.toHaveBeenCalled();
    expect(screen.getByText("移除首尾空白後，同一題內選項文字不得重複。")).toBeInTheDocument();
  });

  it("creates each question type with the correct answer contract", async () => {
    let createdPayload: unknown;
    createQuestionRequest.mockImplementation(async (_setId, body) => {
      createdPayload = body;
      return detailPayload();
    });
    const user = await openEditorWithQuestion();
    await user.click(screen.getByRole("button", { name: "新增題目" }));

    // 單選：無正解被擋（預設單選、兩列空選項 → 先填 2 選項但不勾正解）
    await user.type(screen.getByLabelText(/題幹（必填）/), "單選題");
    const optionsBox = screen.getByLabelText(/選項（每行一個/);
    await user.type(optionsBox, "甲\n乙");
    await user.click(screen.getByRole("button", { name: "確定" }));
    expect(createQuestionRequest).not.toHaveBeenCalled();
    expect(screen.getByText("單選題須恰好指定一個正確答案。")).toBeInTheDocument();

    await user.click(screen.getByLabelText(/甲/));
    await user.click(screen.getByRole("button", { name: "確定" }));
    await waitFor(() => expect(createQuestionRequest).toHaveBeenCalledOnce());
    expect(createdPayload).toEqual({
      stem: "單選題",
      questionType: "SINGLE_CHOICE",
      options: [
        { optionText: "甲", isCorrect: true },
        { optionText: "乙", isCorrect: false },
      ],
    });
  });

  it("creates a vote question with selectable options and no correct answer", async () => {
    let createdPayload: unknown;
    createQuestionRequest.mockImplementation(async (_setId, body) => {
      createdPayload = body;
      return detailPayload();
    });

    const user = await openEditorWithQuestion();
    await user.click(screen.getByRole("button", { name: "新增題目" }));
    await user.selectOptions(screen.getByLabelText(/題型/), "VOTE");
    await user.type(screen.getByLabelText(/題幹（必填）/), "通勤方式投票");
    await user.type(screen.getByLabelText(/選項（每行一個/), "捷運\n公車");

    const questionForm = screen.getByRole("form", { name: "新增題目" });
    expect(within(questionForm).queryByRole("radio")).not.toBeInTheDocument();
    expect(within(questionForm).queryByRole("checkbox")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "確定" }));

    await waitFor(() => expect(createQuestionRequest).toHaveBeenCalledOnce());
    expect(createdPayload).toEqual({
      stem: "通勤方式投票",
      questionType: "VOTE",
      options: [
        { optionText: "捷運", isCorrect: false },
        { optionText: "公車", isCorrect: false },
      ],
    });
  });

  it("edits existing vote options without assigning a correct answer", async () => {
    const vote = detailPayload();
    vote.questions = [{
      questionId: "q-vote",
      stem: "通勤方式？",
      questionType: "VOTE",
      sortOrder: 1,
      options: [
        { optionId: "o-1", optionText: "捷運", isCorrect: false, sortOrder: 1 },
        { optionId: "o-2", optionText: "公車", isCorrect: false, sortOrder: 2 },
      ],
      createdAt: "2026-10-20T00:00:00Z",
      updatedAt: "2026-10-20T00:00:00Z",
    }];
    detailRequest.mockResolvedValue(vote);
    replaceQuestionRequest.mockResolvedValue(detailPayload());

    const user = await openEditor();
    await user.click(await screen.findByRole("button", { name: "編輯" }));
    const options = screen.getByLabelText(/選項（每行一個/);
    expect(options).toHaveValue("捷運\n公車");
    const questionForm = screen.getByRole("form", { name: "編輯題目" });
    expect(within(questionForm).queryByRole("radio")).not.toBeInTheDocument();
    expect(within(questionForm).queryByRole("checkbox")).not.toBeInTheDocument();

    await user.clear(options);
    await user.type(options, "開車\n步行");
    await user.click(screen.getByRole("button", { name: "確定" }));

    await waitFor(() => expect(replaceQuestionRequest).toHaveBeenCalledWith(
      "id-1",
      "q-vote",
      {
        stem: "通勤方式？",
        questionType: "VOTE",
        options: [
          { optionText: "開車", isCorrect: false },
          { optionText: "步行", isCorrect: false },
        ],
      },
    ));
  });

  it("edits an existing question to multiple choice and removes questions", async () => {
    const multi = detailPayload();
    multi.questions = [{
      questionId: "q-1",
      stem: "多選題",
      questionType: "MULTIPLE_CHOICE",
      sortOrder: 1,
      options: [
        { optionId: "o-1", optionText: "甲", isCorrect: true, sortOrder: 1 },
        { optionId: "o-2", optionText: "乙", isCorrect: true, sortOrder: 2 },
      ],
      createdAt: "2026-10-20T00:00:00Z",
      updatedAt: "2026-10-20T00:00:00Z",
    }];
    detailRequest.mockResolvedValue(multi);
    replaceQuestionRequest.mockResolvedValue(detailPayload());
    deleteQuestionRequest.mockResolvedValue(detailPayload({ questions: [], questionCount: 0 }));

    const user = await openEditor();
    expect(await screen.findByText(/→ 正解：甲/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "編輯" }));
    const stem = screen.getByLabelText(/題幹（必填）/);
    await user.clear(stem);
    await user.type(stem, "改題幹");
    await user.click(screen.getByRole("button", { name: "確定" }));
    await waitFor(() => expect(replaceQuestionRequest).toHaveBeenCalledWith("id-1", "q-1", expect.objectContaining({ stem: "改題幹", questionType: "MULTIPLE_CHOICE" })));

    await user.click(within(await screen.findByRole("table", { name: "題庫題目清單" })).getByRole("button", { name: "刪除" }));
    expect(window.confirm).toHaveBeenCalledOnce();
    await waitFor(() => expect(deleteQuestionRequest).toHaveBeenCalledWith("id-1", "q-1"));
    await waitFor(() => expect(screen.getByText("已刪除題目：僅影響來源題庫，既有活動快照不受影響。")).toBeInTheDocument());
  });

  it("shows read-only editor content without question controls for M05_READ only", async () => {
    detailRequest.mockResolvedValue(detailPayload());
    await readyPage(readOnlyPermissions);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "維護題目" }));
    expect(await screen.findByText(/不具備題庫維護權限：僅可檢視題庫內容/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "新增題目" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "編輯" })).not.toBeInTheDocument();
  });

  it("surfaces load and mutation errors without redirecting", async () => {
    listRequest.mockRejectedValue(apiError(503, "SERVICE_UNAVAILABLE"));
    render(<QuestionSetsPage />);
    expect(await screen.findByText("題庫服務暫時無法查詢，請稍後重試。")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("redirects to login on 401", async () => {
    session.mockRejectedValue(apiError(401, "AUTHENTICATION_FAILED"));
    render(<QuestionSetsPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it("shows a permission message for 403 mutations", async () => {
    copySetRequest.mockRejectedValue(apiError(403, "REQUEST_REJECTED"));
    await readyPage(readOnlyPermissions);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "複製" }));
    expect(await screen.findByText("目前帳號沒有執行此操作的權限。")).toBeInTheDocument();
  });

  it("declines to call the API when a question violates rules and keeps prior content", async () => {
    const user = await openEditorWithQuestion();
    await user.click(screen.getByRole("button", { name: "編輯" }));
    const stem = screen.getByLabelText(/題幹（必填）/);
    await user.clear(stem);
    await user.click(screen.getByRole("button", { name: "確定" }));
    expect(replaceQuestionRequest).not.toHaveBeenCalled();
    expect(screen.getByText(/原有內容保持不變/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "取消" }));
    expect(screen.getByText(/→ 正解：/)).toBeInTheDocument();
  });

  async function openEditorWithQuestion() {
    const user = await openEditor();
    expect(within(await screen.findByRole("table", { name: "題庫題目清單" })).getByText("1 + 1 = ?")).toBeInTheDocument();
    return user;
  }
});
