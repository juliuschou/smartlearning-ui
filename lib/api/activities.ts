import { apiRequest } from "./client";
import { getCsrfToken } from "./auth";

export const ACTIVITY_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "ENDED"] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

export const GROUPING_MODES = ["INDIVIDUAL", "TEAM"] as const;
export type GroupingMode = (typeof GROUPING_MODES)[number];

export const LEADERBOARD_MODES = ["NONE", "INDIVIDUAL", "TEAM"] as const;
export type LeaderboardMode = (typeof LEADERBOARD_MODES)[number];

export type Activity = {
  activityId: string;
  title: string;
  activityDate: string | null;
  organizer: string | null;
  status: ActivityStatus;
  groupingMode: GroupingMode;
  leaderboardMode: LeaderboardMode;
  scoringEnabled: boolean;
  anonymousMode: boolean | null;
  nicknameEnabled: boolean | null;
  modeLocked: boolean;
  groupingLocked: boolean;
  questionCount: number;
  teamCount: number;
  teamNames: string[];
  /** 目前是否有有效加入資訊；為 true 時再產生即為輪替，舊的一組整組失效。 */
  hasJoinInformation: boolean;
  createdAt: string;
};

export type ActivityDetail = Activity & {
  joinInformation: JoinInformation | null;
};

export type JoinInformation = {
  gamePin: string;
  qrCodePayload: string;
  joinUrl: string;
  generation: number;
};

export type ActivityListResponse = {
  items: Activity[];
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
};

export type CreateActivityRequest = {
  /** 教學活動名稱，必填。 */
  title: string;
  /** 活動日期，格式 YYYY-MM-DD，依活動時區解讀。 */
  activityDate?: string;
  /** 主辦單位，選填。 */
  organizer?: string;
  /** 活動時區；預設 Asia/Taipei。 */
  activityTimeZone?: string;
  /** 選用的本人題庫識別碼（UUID）。 */
  questionSetId?: string;
};

export type UpdateActivitySettingsRequest = {
  title?: string;
  activityDate?: string | null;
  organizer?: string | null;
  groupingMode?: GroupingMode;
  leaderboardMode?: LeaderboardMode;
  scoringEnabled?: boolean;
  anonymousMode?: boolean;
  nicknameEnabled?: boolean;
  /** 只有 TEAM 分組模式可設定隊伍數（2 至 10）。 */
  teamCount?: number;
  /** 只接受完整字串隊名集合。 */
  teamNames?: string[];
};

export type RebuildGroupingRequest = {
  groupingMode?: GroupingMode;
  leaderboardMode?: LeaderboardMode;
  /** TEAM 模式重建時必填 2 至 10 個不重複隊名。 */
  teamNames?: string[];
};

export type ActivityQuery = {
  page?: number;
  limit?: number;
  status?: ActivityStatus;
};

/** Activities controller operations return raw JSON, not the API envelope. */
export function listActivities(
  query: ActivityQuery = {},
): Promise<ActivityListResponse> {
  const params = new URLSearchParams();
  for (const key of ["page", "limit"] as const) {
    const value = query[key];
    if (value !== undefined) params.set(key, String(value));
  }
  if (query.status) params.set("status", query.status);
  const suffix = params.size ? `?${params.toString()}` : "";
  return apiRequest<ActivityListResponse>(`/activities${suffix}`, {
    responseFormat: "plain",
  });
}

export function getActivity(activityId: string): Promise<ActivityDetail> {
  return apiRequest<ActivityDetail>(
    `/activities/${encodeURIComponent(activityId)}`,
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

/** 建立教學活動並以交易建立所選題庫的題目快照；需提供 Idempotency-Key。 */
export async function createActivity(
  body: CreateActivityRequest,
  idempotencyKey: string,
): Promise<ActivityDetail> {
  return apiRequestWithCsrf<ActivityDetail>("/activities", {
    method: "POST",
    body,
    idempotencyKey,
    responseFormat: "plain",
  });
}

export async function startActivity(
  activityId: string,
): Promise<ActivityDetail> {
  return apiRequestWithCsrf<ActivityDetail>(
    `/activities/${encodeURIComponent(activityId)}/start`,
    { method: "POST", responseFormat: "plain" },
  );
}

export async function endActivity(activityId: string): Promise<ActivityDetail> {
  return apiRequestWithCsrf<ActivityDetail>(
    `/activities/${encodeURIComponent(activityId)}/end`,
    { method: "POST", responseFormat: "plain" },
  );
}

export async function updateActivitySettings(
  activityId: string,
  body: UpdateActivitySettingsRequest,
): Promise<ActivityDetail> {
  return apiRequestWithCsrf<ActivityDetail>(
    `/activities/${encodeURIComponent(activityId)}/settings`,
    { method: "PATCH", body, responseFormat: "plain" },
  );
}

/** 確認分組結果並鎖定分組設定。 */
export async function confirmGrouping(
  activityId: string,
): Promise<ActivityDetail> {
  return apiRequestWithCsrf<ActivityDetail>(
    `/activities/${encodeURIComponent(activityId)}/grouping/confirm`,
    { method: "POST", responseFormat: "plain" },
  );
}

/** 解鎖並重建分組；TEAM 模式需附完整隊名集合。 */
export async function unlockAndRebuildGrouping(
  activityId: string,
  body: RebuildGroupingRequest = {},
): Promise<ActivityDetail> {
  return apiRequestWithCsrf<ActivityDetail>(
    `/activities/${encodeURIComponent(activityId)}/grouping/unlock-rebuild`,
    { method: "POST", body, responseFormat: "plain" },
  );
}

/** 建立或輪替加入資訊（PIN、QR Code、加入連結）；需提供 Idempotency-Key。 */
export async function createJoinInformation(
  activityId: string,
  idempotencyKey: string,
): Promise<JoinInformation> {
  return apiRequestWithCsrf<JoinInformation>(
    `/activities/${encodeURIComponent(activityId)}/join-information`,
    { method: "POST", idempotencyKey, responseFormat: "plain" },
  );
}

/** 撤銷加入資訊；成功回覆 204 無內容。 */
export async function revokeJoinInformation(
  activityId: string,
): Promise<void> {
  return apiRequestWithCsrf<void>(
    `/activities/${encodeURIComponent(activityId)}/join-information/revoke`,
    { method: "POST", responseFormat: "plain" },
  );
}
