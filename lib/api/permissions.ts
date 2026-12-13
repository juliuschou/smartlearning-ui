import { getCsrfToken } from "./auth";
import { apiRequest } from "./client";
import type { RoleCode, RoleStatus } from "./roles";

export const PERMISSION_MODULE_CATEGORIES = [
  "角色",
  "老師維護",
  "角色與功能對應",
  "題庫",
  "教學活動",
  "即時控制台",
  "即時統計與結果分析",
  "系統設定與營運監控",
  "分組與團隊競賽",
] as const;

export type PermissionModuleCategory = (typeof PERMISSION_MODULE_CATEGORIES)[number];

export type PermissionCatalogEntry = {
  permissionCode: string;
  name: string;
  description: string;
  moduleCategory: PermissionModuleCategory;
  status: RoleStatus;
  assignable: boolean;
};

export type RolePermissionMappingEntry = PermissionCatalogEntry & {
  assigned: boolean;
  effective: boolean;
};

export type RolePermissionMapping = {
  roleCode: RoleCode;
  roleStatus: RoleStatus;
  permissions: RolePermissionMappingEntry[];
};

/** Complete desired permission set; this is replacement, not a delta. */
export type ReplaceRolePermissionsRequest = {
  permissionCodes: string[];
};

export type PermissionQuery = {
  moduleCategory?: PermissionModuleCategory;
};

export function listPermissions(query: PermissionQuery = {}): Promise<PermissionCatalogEntry[]> {
  const params = new URLSearchParams();
  if (query.moduleCategory) params.set("moduleCategory", query.moduleCategory);
  const suffix = params.size ? `?${params.toString()}` : "";
  return apiRequest<PermissionCatalogEntry[]>(`/permissions${suffix}`, { responseFormat: "plain" });
}

export function getRolePermissions(roleCode: RoleCode | string): Promise<RolePermissionMapping> {
  return apiRequest<RolePermissionMapping>(
    `/permissions/roles/${encodeURIComponent(roleCode)}`,
    { responseFormat: "plain" },
  );
}

export async function replaceRolePermissions(
  roleCode: RoleCode | string,
  body: ReplaceRolePermissionsRequest,
): Promise<RolePermissionMapping> {
  const { csrfToken } = await getCsrfToken();
  return apiRequest<RolePermissionMapping>(
    `/permissions/roles/${encodeURIComponent(roleCode)}`,
    { method: "PUT", body, csrfToken, responseFormat: "plain" },
  );
}
