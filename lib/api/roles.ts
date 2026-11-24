import { apiRequest } from "./client";
import { getCsrfToken } from "./auth";

export const ROLE_CODES = ["SYSTEM_ADMIN", "TEACHER"] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export const ROLE_STATUSES = ["ENABLED", "DISABLED"] as const;
export type RoleStatus = (typeof ROLE_STATUSES)[number];

export type RoleSummary = {
  roleCode: RoleCode;
  name: string;
  description: string;
  status: RoleStatus;
  isSystemReserved: boolean;
};

export type RolePermission = {
  permissionCode: string;
  name: string;
  description: string;
  status: RoleStatus;
};

export type RoleDetail = RoleSummary & {
  permissions: RolePermission[];
};

export type UpdateRoleStatusRequest = {
  status: RoleStatus;
};

/** Roles controller operations also return raw JSON, not the API envelope. */
export function listRoles(): Promise<RoleSummary[]> {
  return apiRequest<RoleSummary[]>("/roles", { responseFormat: "plain" });
}

export function getRole(roleCode: RoleCode | string): Promise<RoleDetail> {
  return apiRequest<RoleDetail>(`/roles/${encodeURIComponent(roleCode)}`, {
    responseFormat: "plain",
  });
}

export async function updateRoleStatus(
  roleCode: RoleCode | string,
  body: UpdateRoleStatusRequest,
): Promise<{ roleCode: string; status: RoleStatus }> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<{ roleCode: string; status: RoleStatus }>(
    `/roles/${encodeURIComponent(roleCode)}/status`,
    {
      method: "PATCH",
      body,
      csrfToken,
      responseFormat: "plain",
    },
  );
}
