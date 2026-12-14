import { afterEach, describe, expect, it, vi } from "vitest";
import { API_BASE } from "@/lib/api/client";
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
} from "@/lib/api/question-sets";

afterEach(() => {
  vi.unstubAllGlobals();
});

function response(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const summary = {
  questionSetId: "11111111-1111-4111-8111-111111111111",
  name: "期末測驗",
  topic: null,
  description: null,
  tags: ["數學"],
  questionCount: 1,
  isDeleted: false,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-02T00:00:00Z",
};

const detail = {
  ...summary,
  copiedFromQuestionSetId: null,
  questions: [
    {
      questionId: "22222222-2222-4222-8222-222222222222",
      stem: "1 + 1 = ?",
      questionType: "SINGLE_CHOICE",
      sortOrder: 1,
      options: [
        {
          optionId: "33333333-3333-4333-8333-333333333333",
          optionText: "2",
          isCorrect: true,
          sortOrder: 1,
        },
        {
          optionId: "44444444-4444-4444-8444-444444444444",
          optionText: "3",
          isCorrect: false,
          sortOrder: 2,
        },
      ],
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    },
  ],
};

describe("Question Sets API service", () => {
  it("maps list and detail operations to the raw OpenAPI endpoints", async () => {
    const listResponse = {
      items: [summary],
      page: 1,
      limit: 20,
      totalItems: 1,
      totalPages: 1,
      hasNextPage: false,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(listResponse))
      .mockResolvedValueOnce(response(detail));
    vi.stubGlobal("fetch", fetchMock);

    expect(
      await listQuestionSets({ search: "期末", deleted: false, page: 1, limit: 20 }),
    ).toEqual(listResponse);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `${API_BASE}/question-sets?search=%E6%9C%9F%E6%9C%AB&page=1&limit=20&deleted=false`,
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );

    expect(await getQuestionSet(summary.questionSetId)).toEqual(detail);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `${API_BASE}/question-sets/${summary.questionSetId}`,
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("sends a CSRF token fetched from /auth/csrf on mutations", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response({ csrfToken: "test-token" }));
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(response({ csrfToken: "test-token" }));
    fetchMock.mockResolvedValueOnce(response(detail, 201));

    expect(await createQuestionSet({ name: "新題庫" })).toEqual(detail);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `${API_BASE}/auth/csrf`,
      expect.anything(),
    );
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe(`${API_BASE}/question-sets`);
    expect(init.method).toBe("POST");
    expect(init.headers["X-CSRF-Token"]).toBe("test-token");
    expect(JSON.parse(init.body)).toEqual({ name: "新題庫" });
  });

  it("maps update, soft delete, restore, copy and tag operations", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockImplementation(() => Promise.resolve(response(detail)));
    vi.stubGlobal("fetch", fetchMock);

    await updateQuestionSet(summary.questionSetId, { name: "改名" });
    await softDeleteQuestionSet(summary.questionSetId);
    await restoreQuestionSet(summary.questionSetId);
    await copyQuestionSet(summary.questionSetId);
    await replaceQuestionSetTags(summary.questionSetId, { tags: ["數學"] });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `${API_BASE}/question-sets/${summary.questionSetId}`,
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      `${API_BASE}/question-sets/${summary.questionSetId}`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      `${API_BASE}/question-sets/${summary.questionSetId}/restore`,
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      8,
      `${API_BASE}/question-sets/${summary.questionSetId}/copy`,
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      10,
      `${API_BASE}/question-sets/${summary.questionSetId}/tags`,
      expect.objectContaining({ method: "PUT" }),
    );
    expect(JSON.parse(fetchMock.mock.calls[9][1].body)).toEqual({
      tags: ["數學"],
    });
  });

  it("maps question CRUD to nested endpoints", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockImplementation(() => Promise.resolve(response(detail)));
    vi.stubGlobal("fetch", fetchMock);

    const payload = {
      stem: "2 + 2 = ?",
      questionType: "SINGLE_CHOICE" as const,
      options: [
        { optionText: "4", isCorrect: true },
        { optionText: "5", isCorrect: false },
      ],
    };

    await createQuestion(summary.questionSetId, payload);
    await replaceQuestion(summary.questionSetId, detail.questions[0].questionId, payload);
    await deleteQuestion(summary.questionSetId, detail.questions[0].questionId);

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `${API_BASE}/question-sets/${summary.questionSetId}/questions`,
      expect.objectContaining({ method: "POST" }),
    );
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(payload);
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      `${API_BASE}/question-sets/${summary.questionSetId}/questions/${detail.questions[0].questionId}`,
      expect.objectContaining({ method: "PATCH" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      `${API_BASE}/question-sets/${summary.questionSetId}/questions/${detail.questions[0].questionId}`,
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
