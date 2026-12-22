import { getCsrfToken } from "./auth";
import { apiRequest } from "./client";

export const QUESTION_TYPES = [
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "VOTE",
  "OPEN_TEXT",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_SET_SORT_FIELDS = ["updatedAt", "name"] as const;
export type QuestionSetSortField = (typeof QUESTION_SET_SORT_FIELDS)[number];
export type SortDirection = "asc" | "desc";

export type QuestionOptionPayload = {
  optionText: string;
  isCorrect?: boolean;
};

export type QuestionOption = {
  optionId: string;
  optionText: string;
  isCorrect: boolean;
  /** 題內選項順序，從 1 開始。 */
  sortOrder: number;
};

export type Question = {
  questionId: string;
  stem: string;
  questionType: QuestionType;
  /** 題庫內排序，從 1 開始。 */
  sortOrder: number;
  options: QuestionOption[];
  createdAt: string;
  updatedAt: string;
};

export type QuestionSetSummary = {
  questionSetId: string;
  name: string;
  topic: string | null;
  description: string | null;
  tags: string[];
  questionCount: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
};

export type QuestionSetDetail = QuestionSetSummary & {
  questions: Question[];
  /** 複製來源題庫 ID；非副本為 null。 */
  copiedFromQuestionSetId: string | null;
};

export type QuestionSetListResponse = {
  items: QuestionSetSummary[];
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
};

export type CreateQuestionSetRequest = {
  name: string;
  topic?: string | null;
  description?: string | null;
};

export type UpdateQuestionSetRequest = {
  name?: string;
  /** 傳 null 或空字串視為未填、清除既有值。 */
  topic?: string | null;
  description?: string | null;
};

export type ReplaceQuestionSetTagsRequest = {
  /** 標籤完整集合，以原子方式重設。 */
  tags: string[];
};

export type QuestionPayload = {
  stem: string;
  questionType: QuestionType;
  /** 單選、多選及投票須至少 2 個非空選項；投票選項皆非正解；開放式文字不提供選項。 */
  options: QuestionOptionPayload[];
};

export type QuestionSetQuery = {
  /** 搜尋名稱、主題及標籤；部分比對。 */
  search?: string;
  topic?: string;
  tag?: string;
  /** true 時只列已軟刪除題庫（回收桶）。 */
  deleted?: boolean;
  page?: number;
  limit?: number;
  sortBy?: QuestionSetSortField;
  sortDirection?: SortDirection;
};

/** Question Set controller operations return raw JSON, not the API envelope. */
export function listQuestionSets(
  query: QuestionSetQuery = {},
): Promise<QuestionSetListResponse> {
  const params = new URLSearchParams();
  for (const key of [
    "search",
    "topic",
    "tag",
    "page",
    "limit",
    "sortBy",
    "sortDirection",
  ] as const) {
    const value = query[key];
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  if (query.deleted !== undefined) {
    params.set("deleted", String(query.deleted));
  }
  const suffix = params.size ? `?${params.toString()}` : "";
  return apiRequest<QuestionSetListResponse>(`/question-sets${suffix}`, {
    responseFormat: "plain",
  });
}

export function getQuestionSet(questionSetId: string): Promise<QuestionSetDetail> {
  return apiRequest<QuestionSetDetail>(
    `/question-sets/${encodeURIComponent(questionSetId)}`,
    { responseFormat: "plain" },
  );
}

async function apiRequestWithCsrf<T>(
  path: string,
  options: Omit<Parameters<typeof apiRequest>[1], "csrfToken">,
): Promise<T> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<T>(path, { ...options, csrfToken });
}

export async function createQuestionSet(
  body: CreateQuestionSetRequest,
): Promise<QuestionSetDetail> {
  return apiRequestWithCsrf<QuestionSetDetail>("/question-sets", {
    method: "POST",
    body,
    responseFormat: "plain",
  });
}

export async function updateQuestionSet(
  questionSetId: string,
  body: UpdateQuestionSetRequest,
): Promise<QuestionSetDetail> {
  return apiRequestWithCsrf<QuestionSetDetail>(
    `/question-sets/${encodeURIComponent(questionSetId)}`,
    { method: "PATCH", body, responseFormat: "plain" },
  );
}

export async function softDeleteQuestionSet(
  questionSetId: string,
): Promise<QuestionSetDetail> {
  return apiRequestWithCsrf<QuestionSetDetail>(
    `/question-sets/${encodeURIComponent(questionSetId)}`,
    { method: "DELETE", responseFormat: "plain" },
  );
}

export async function restoreQuestionSet(
  questionSetId: string,
): Promise<QuestionSetDetail> {
  return apiRequestWithCsrf<QuestionSetDetail>(
    `/question-sets/${encodeURIComponent(questionSetId)}/restore`,
    { method: "POST", responseFormat: "plain" },
  );
}

export async function copyQuestionSet(
  questionSetId: string,
): Promise<QuestionSetDetail> {
  return apiRequestWithCsrf<QuestionSetDetail>(
    `/question-sets/${encodeURIComponent(questionSetId)}/copy`,
    { method: "POST", responseFormat: "plain" },
  );
}

export async function replaceQuestionSetTags(
  questionSetId: string,
  body: ReplaceQuestionSetTagsRequest,
): Promise<QuestionSetDetail> {
  return apiRequestWithCsrf<QuestionSetDetail>(
    `/question-sets/${encodeURIComponent(questionSetId)}/tags`,
    { method: "PUT", body, responseFormat: "plain" },
  );
}

export async function createQuestion(
  questionSetId: string,
  body: QuestionPayload,
): Promise<QuestionSetDetail> {
  return apiRequestWithCsrf<QuestionSetDetail>(
    `/question-sets/${encodeURIComponent(questionSetId)}/questions`,
    { method: "POST", body, responseFormat: "plain" },
  );
}

/** 整題取代題目（題幹、題型、選項與正確答案一次提交）。 */
export async function replaceQuestion(
  questionSetId: string,
  questionId: string,
  body: QuestionPayload,
): Promise<QuestionSetDetail> {
  return apiRequestWithCsrf<QuestionSetDetail>(
    `/question-sets/${encodeURIComponent(questionSetId)}/questions/${encodeURIComponent(questionId)}`,
    { method: "PATCH", body, responseFormat: "plain" },
  );
}

export async function deleteQuestion(
  questionSetId: string,
  questionId: string,
): Promise<QuestionSetDetail> {
  return apiRequestWithCsrf<QuestionSetDetail>(
    `/question-sets/${encodeURIComponent(questionSetId)}/questions/${encodeURIComponent(questionId)}`,
    { method: "DELETE", responseFormat: "plain" },
  );
}
