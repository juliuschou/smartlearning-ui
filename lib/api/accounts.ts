import { getCsrfToken } from "./auth";
import { apiRequest } from "./client";
import type { RoleCode } from "./roles";

/** Complete desired role set for an existing teacher account. */
export type ReplaceTeacherRolesRequest = {
  roleCodes: RoleCode[];
};

export type ReplaceTeacherRolesResponse = {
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

/** Accounts controller operations return raw JSON, not the API envelope. */
export async function createTeacher(
  body: CreateTeacherRequest,
): Promise<CreateTeacherResponse> {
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
  body: ReplaceTeacherRolesRequest,
): Promise<ReplaceTeacherRolesResponse> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<ReplaceTeacherRolesResponse>(
    `/teachers/${encodeURIComponent(accountId)}/roles`,
    {
      method: "PATCH",
      body,
      csrfToken,
      responseFormat: "plain",
    },
  );
}
