import { getCsrfToken } from "./auth";
import { apiRequest } from "./client";
import type { RoleCode } from "./roles";

export type TeacherStatus = "INVITED" | "ACTIVE" | "DISABLED";
export type TeacherSortField = "createdAt" | "name" | "accountName" | "email" | "status";
export type SortDirection = "asc" | "desc";

export type TeacherQuery = {
  search?: string;
  status?: TeacherStatus;
  page?: number;
  limit?: number;
  sortBy?: TeacherSortField;
  sortDirection?: SortDirection;
};

export type TeacherListItem = {
  accountId: string;
  status: TeacherStatus;
  name: string;
  accountName: string;
  email: string;
  updatedAt: string;
};

export type TeacherListResponse = {
  items: TeacherListItem[];
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
};

export type TeacherDetail = {
  accountId: string;
  status: TeacherStatus;
  name: string;
  accountName: string;
  email: string;
  emailVerified: boolean;
  roleCodes: RoleCode[];
  phone: string | null;
  updatedAt: string;
};

/** expectedUpdatedAt is required by the backend optimistic-lock contract. */
export type UpdateTeacherRequest = {
  expectedUpdatedAt: string;
  name?: string;
  accountName?: string;
  email?: string;
  phone?: string | null;
};

export type UpdateTeacherRolesRequest = {
  /** Complete desired role set, not a delta. */
  roleCodes: RoleCode[];
};

export type UpdateTeacherRolesResponse = {
  accountId: string;
  roleCodes: RoleCode[];
};

export type CreateTeacherRequest = {
  name: string;
  accountName: string;
  email: string;
  phone?: string;
};

export type CreateTeacherResponse = {
  accountId: string;
  status: "INVITED";
  name: string;
  accountName: string;
  email: string;
  roles: ["TEACHER"];
  inviteExpiresAt: string;
};

export type ReactivateTeacherResponse = {
  accountId: string;
  status: "ACTIVE";
};

export type ResendTeacherInvitationResponse = {
  status: "QUEUED";
  inviteExpiresAt: string;
};

export type TeacherPasswordResetResponse = {
  message: string;
};

/** Accounts controller operations return raw JSON, not the API envelope. */
export async function listTeachers(query: TeacherQuery = {}): Promise<TeacherListResponse> {
  const params = new URLSearchParams();
  for (const key of ["search", "status", "page", "limit", "sortBy", "sortDirection"] as const) {
    const value = query[key];
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const suffix = params.size ? `?${params.toString()}` : "";
  return apiRequest<TeacherListResponse>(`/teachers${suffix}`, { responseFormat: "plain" });
}

export async function getTeacher(accountId: string): Promise<TeacherDetail> {
  return apiRequest<TeacherDetail>(`/teachers/${encodeURIComponent(accountId)}`, { responseFormat: "plain" });
}

export async function updateTeacher(
  accountId: string,
  body: UpdateTeacherRequest,
): Promise<TeacherDetail> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<TeacherDetail>(`/teachers/${encodeURIComponent(accountId)}`, {
    method: "PATCH",
    body,
    csrfToken,
    responseFormat: "plain",
  });
}

export async function createTeacher(body: CreateTeacherRequest): Promise<CreateTeacherResponse> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<CreateTeacherResponse>("/teachers", {
    method: "POST",
    body,
    csrfToken,
    responseFormat: "plain",
  });
}

export async function replaceTeacherRoles(
  accountId: string,
  body: UpdateTeacherRolesRequest,
): Promise<UpdateTeacherRolesResponse> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<UpdateTeacherRolesResponse>(
    `/teachers/${encodeURIComponent(accountId)}/roles`,
    { method: "PATCH", body, csrfToken, responseFormat: "plain" },
  );
}

export async function reactivateTeacher(accountId: string): Promise<ReactivateTeacherResponse> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<ReactivateTeacherResponse>(
    `/teachers/${encodeURIComponent(accountId)}/reactivate`,
    { method: "POST", csrfToken, responseFormat: "plain" },
  );
}

export async function resendTeacherInvitation(accountId: string): Promise<ResendTeacherInvitationResponse> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<ResendTeacherInvitationResponse>(
    `/teachers/${encodeURIComponent(accountId)}/invitation/resend`,
    { method: "POST", csrfToken, responseFormat: "plain" },
  );
}

export async function requestTeacherPasswordReset(accountId: string): Promise<TeacherPasswordResetResponse> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<TeacherPasswordResetResponse>(
    `/teachers/${encodeURIComponent(accountId)}/password-reset`,
    { method: "POST", csrfToken, responseFormat: "plain" },
  );
}
