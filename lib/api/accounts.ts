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

/** Accounts controller operations return raw JSON, not the API envelope. */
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
