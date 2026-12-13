"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import {
  getRolePermissions,
  listPermissions,
  PERMISSION_MODULE_CATEGORIES,
  replaceRolePermissions,
  type PermissionCatalogEntry,
  type PermissionModuleCategory,
  type RolePermissionMapping,
} from "@/lib/api/permissions";
import { ROLE_CODES, type RoleCode } from "@/lib/api/roles";

const roleNames: Record<RoleCode, string> = {
  SYSTEM_ADMIN: "系統管理者",
  TEACHER: "老師",
};
const buttonClass = "rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:border-[var(--ink)] disabled:cursor-wait disabled:opacity-60";

type PermissionView = PermissionCatalogEntry & {
  assigned: boolean;
  effective: boolean;
};

function loadErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "登入狀態已失效，請重新登入。";
    if (error.status === 403) return "目前帳號沒有查詢角色功能授權的權限。";
    if (error.status === 404) return "指定角色不存在或不是 V1 支援的固定角色。";
    if (error.status === 503) return "權限目錄或角色映射暫時無法取得。這不代表角色沒有權限，請稍後重試。";
  }
  return "目前無法讀取權限資料；未載入完整資料前不能進行異動，請稍後重試。";
}

function saveErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "登入狀態已失效，請重新登入；本次變更未確認成功。";
    if (error.status === 403) return "目前帳號沒有維護角色功能授權的權限。";
    if (error.status === 404) return "指定角色不存在或不是 V1 支援的固定角色，請重新載入。";
    if (error.status === 409) {
      if (/LAST|ADMIN|CORE/i.test(error.code)) {
        return "本次異動會使平台失去最後一位具必要管理能力的系統管理者，已由後端拒絕。請先確認其他有效管理者及其帳號管理、權限維護能力。";
      }
      return "角色權限已變更或提交內容不符合目前規則；未套用本次更新。請重新載入最新映射後再編輯。";
    }
    if (error.status === 400 || error.status === 422) {
      return "提交集合含不存在、重複或目前不可指派的權限，整批未套用。請重新載入權限目錄並修正。";
    }
    if (error.status === 503) return "權限服務暫時無法完成更新；未確認成功，請稍後重新載入狀態。";
  }
  return "權限集合未能更新；請重新載入確認目前狀態後再試。";
}

function buildPermissionView(catalog: PermissionCatalogEntry[], mapping: RolePermissionMapping): PermissionView[] {
  const knownCodes = new Set(catalog.map((entry) => entry.permissionCode));
  const unknownAssigned = mapping.permissions.find((entry) => entry.assigned && !knownCodes.has(entry.permissionCode));
  if (unknownAssigned) throw new Error("Role mapping contains a permission that is missing from the catalog");
  const byCode = new Map(mapping.permissions.map((entry) => [entry.permissionCode, entry]));
  return catalog.map((entry) => {
    const mappingEntry = byCode.get(entry.permissionCode);
    return {
      ...entry,
      assigned: mappingEntry?.assigned ?? false,
      effective: mappingEntry?.effective ?? false,
    };
  });
}

export default function PermissionManagementPage() {
  const router = useRouter();
  const [roleCode, setRoleCode] = useState<RoleCode>(ROLE_CODES[0]);
  const [category, setCategory] = useState<PermissionModuleCategory | "ALL">("ALL");
  const [catalog, setCatalog] = useState<PermissionCatalogEntry[]>([]);
  const [mapping, setMapping] = useState<RolePermissionMapping | null>(null);
  const [draftCodes, setDraftCodes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [pending, setPending] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async (selectedRole: RoleCode = roleCode) => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadError("");
    setSaveError("");
    setSaveMessage("");
    setMapping(null);
    try {
      await getLoginSession();
      const [permissionCatalog, roleMapping] = await Promise.all([
        listPermissions(),
        getRolePermissions(selectedRole),
      ]);
      if (requestId.current !== currentRequest) return;
      if (roleMapping.roleCode !== selectedRole) throw new Error("Role mapping response did not match the selected role");
      const entries = buildPermissionView(permissionCatalog, roleMapping);
      setCatalog(permissionCatalog);
      setMapping(roleMapping);
      setDraftCodes(entries.filter((entry) => entry.assigned && entry.assignable && entry.status === "ENABLED").map((entry) => entry.permissionCode));
    } catch (error) {
      if (requestId.current !== currentRequest) return;
      if (error instanceof ApiRequestError && error.status === 401) {
        setCatalog([]);
        setDraftCodes([]);
        router.replace("/login");
        return;
      }
      if (error instanceof ApiRequestError && error.status === 403) {
        setCatalog([]);
        setDraftCodes([]);
      }
      setLoadError(loadErrorMessage(error));
    } finally {
      if (requestId.current === currentRequest) setLoading(false);
    }
  }, [roleCode, router]);

  useEffect(() => {
    void Promise.resolve().then(() => load(roleCode));
    return () => { requestId.current += 1; };
  }, [load, roleCode]);

  const permissions = useMemo(() => {
    if (!mapping) return [];
    try {
      return buildPermissionView(catalog, mapping);
    } catch {
      return [];
    }
  }, [catalog, mapping]);
  const visiblePermissions = useMemo(
    () => category === "ALL" ? permissions : permissions.filter((permission) => permission.moduleCategory === category),
    [category, permissions],
  );
  const invalidAssignedPermission = permissions.some((permission) => permission.assigned && (!permission.assignable || permission.status !== "ENABLED"));
  const assignedCodes = useMemo(
    () => permissions.filter((permission) => permission.assigned && permission.assignable && permission.status === "ENABLED").map((permission) => permission.permissionCode).sort(),
    [permissions],
  );
  const hasChanges = assignedCodes.join("\u0000") !== [...draftCodes].sort().join("\u0000");

  function togglePermission(permissionCode: string, checked: boolean) {
    setDraftCodes((current) => checked
      ? current.includes(permissionCode) ? current : [...current, permissionCode]
      : current.filter((code) => code !== permissionCode));
    setSaveError("");
    setSaveMessage("");
  }

  async function save() {
    if (!mapping || pending || !hasChanges || mapping.roleStatus !== "ENABLED" || invalidAssignedPermission) return;
    const permissionCodes = [...new Set(draftCodes)].sort();
    if (!window.confirm(`即將以完整權限集合取代「${roleNames[roleCode]}」目前的角色功能對應（${permissionCodes.length} 項）。本次變更全有全無；受影響使用者重新登入後套用，既有 Session 保留登入時權限快照。是否確認儲存？`)) return;

    setPending(true);
    setSaveError("");
    setSaveMessage("");
    try {
      const updated = await replaceRolePermissions(roleCode, { permissionCodes });
      if (updated.roleCode !== roleCode) throw new Error("Updated mapping response did not match the selected role");
      setMapping(updated);
      const updatedView = buildPermissionView(catalog, updated);
      setDraftCodes(updatedView.filter((entry) => entry.assigned && entry.assignable && entry.status === "ENABLED").map((entry) => entry.permissionCode));
      setSaveMessage(`「${roleNames[roleCode]}」完整權限集合已由服務確認更新；一般映射變更於受影響使用者重新登入後套用。`);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setCatalog([]);
        setMapping(null);
        setDraftCodes([]);
        router.replace("/login");
      } else {
        setSaveError(saveErrorMessage(error));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-10 sm:py-14">
      <header className="mb-8">
        <p className="text-sm font-medium text-[var(--pine)]">管理端</p>
        <h1 className="ui-heading mt-1 text-3xl font-semibold">角色與功能對應管理</h1>
        <p className="mt-2 max-w-3xl text-sm text-[var(--grey)]">依模組維護角色的完整讀取／寫入權限集合。前端只提供操作體驗；每項受保護 API 的授權、資源範圍與最後管理者保護均由後端獨立驗證。</p>
      </header>

      <section className="mb-6 rounded-xl border border-[var(--line)] bg-[var(--card)] p-5" aria-label="管理原則">
        <h2 className="ui-heading font-semibold">管理原則</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--grey)]">
          <li>V1 僅支援系統管理者與老師兩個固定角色；本頁不建立角色，也不變更帳號角色指派（M03）。</li>
          <li>SYSTEM_ADMIN 不會自動取得授課權；需授課的管理者須由 M03 另行指派 TEACHER。</li>
          <li>停用或不可指派的權限不可勾選；P1 組織間競賽權限即使列於目錄也不能指派。</li>
          <li>儲存會以完整集合一次取代角色映射；成功後一般權限變更於重新登入後生效，帳號／角色停用仍遵循即時撤權規則。</li>
          <li>多個有效角色採權限聯集，但不取代題庫擁有者、活動主持者及業務狀態檢查。</li>
        </ul>
      </section>

      <section className="mb-6 flex flex-wrap items-end gap-4 rounded-xl border border-[var(--line)] bg-[var(--card)] p-5" aria-label="查詢條件">
        <label className="grid gap-1 text-sm font-medium">指定角色
          <select className="min-w-56 rounded-md border border-[var(--line)] bg-white px-3 py-2" value={roleCode} disabled={pending} onChange={(event) => setRoleCode(event.target.value as RoleCode)}>
            {ROLE_CODES.map((code) => <option key={code} value={code}>{roleNames[code]}（{code}）</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">功能模組
          <select className="min-w-56 rounded-md border border-[var(--line)] bg-white px-3 py-2" value={category} onChange={(event) => setCategory(event.target.value as PermissionModuleCategory | "ALL")}>
            <option value="ALL">全部模組</option>
            {PERMISSION_MODULE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <button className={buttonClass} disabled={loading || pending} onClick={() => void load(roleCode)} type="button">{loading ? "載入中…" : "重新載入"}</button>
      </section>

      {loading && !mapping ? <p aria-live="polite">正在確認登入狀態並載入權限目錄與角色映射…</p> : null}
      {loadError ? <div className="mb-6 rounded-lg border border-[var(--line)] bg-white p-4" role="alert"><p>{loadError}</p><button className={`${buttonClass} mt-3`} onClick={() => void load(roleCode)} type="button">重試</button></div> : null}

      {mapping ? <section className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6" aria-labelledby="mapping-title">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div><h2 id="mapping-title" className="ui-heading text-xl font-semibold">{roleNames[roleCode]}的角色功能對應</h2><p className="mt-1 text-sm text-[var(--grey)]">角色狀態：{mapping.roleStatus === "ENABLED" ? "啟用" : "停用"}；目錄權限 {permissions.length} 項。勾選狀態代表本角色直接授權；有效狀態由服務回覆。</p></div>
          <button className="rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50" disabled={pending || loading || !hasChanges || mapping.roleStatus !== "ENABLED" || invalidAssignedPermission} onClick={() => void save()} type="button">{pending ? "儲存中…" : "儲存完整權限集合"}</button>
        </div>
        {mapping.roleStatus !== "ENABLED" ? <p className="mb-4 border-l-4 border-[var(--garnet)] bg-white p-3 text-sm" role="status">角色目前停用，不能變更授權。請先由 M02 依角色管理規則重新啟用。</p> : null}
        {invalidAssignedPermission ? <p className="mb-4 border-l-4 border-[var(--cinnabar)] bg-white p-3 text-sm" role="alert">目前映射包含目錄中已停用或不可指派的既有授權。為避免完整集合替換時意外遺失或提交無效資料，已停用儲存；請先由後端修復映射或目錄。</p> : null}
        {saveError ? <p className="mb-4 text-sm text-[var(--cinnabar)]" role="alert">{saveError}</p> : null}
        {saveMessage ? <p className="mb-4 text-sm text-[var(--pine)]" role="status">{saveMessage}</p> : null}
        {permissions.length === 0 && !loading ? <p className="py-5 text-sm text-[var(--grey)]">目前篩選條件沒有目錄項目。</p> : <div className="space-y-6">
          {PERMISSION_MODULE_CATEGORIES.filter((item) => category === "ALL" || item === category).map((moduleCategory) => {
            const group = visiblePermissions.filter((permission) => permission.moduleCategory === moduleCategory);
            if (group.length === 0) return null;
            return <section key={moduleCategory} aria-labelledby={`module-${PERMISSION_MODULE_CATEGORIES.indexOf(moduleCategory)}`}>
              <h3 id={`module-${PERMISSION_MODULE_CATEGORIES.indexOf(moduleCategory)}`} className="border-b border-[var(--line)] pb-2 font-semibold">{moduleCategory}</h3>
              <ul className="divide-y divide-[var(--line)]">{group.map((permission) => {
                const canAssign = permission.assignable && permission.status === "ENABLED" && mapping.roleStatus === "ENABLED";
                const checked = draftCodes.includes(permission.permissionCode);
                return <li className="flex flex-wrap items-start gap-3 py-4" key={permission.permissionCode}>
                  <input aria-label={`授權 ${permission.name}`} checked={checked} disabled={!canAssign || pending} className="mt-1 size-4 accent-[var(--pine)]" onChange={(event) => togglePermission(permission.permissionCode, event.target.checked)} type="checkbox" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{permission.name}</span><span className="rounded border border-[var(--line)] px-2 py-0.5 text-xs">{permission.status === "ENABLED" ? "啟用" : "停用"}</span>{permission.assigned ? <span className="rounded bg-[var(--paper)] px-2 py-0.5 text-xs">目前已授權</span> : null}{permission.effective ? <span className="rounded bg-[var(--paper)] px-2 py-0.5 text-xs">目前有效</span> : null}{!permission.assignable ? <span className="rounded border border-dashed border-[var(--line)] px-2 py-0.5 text-xs">不可指派</span> : null}</div>
                    <code className="mt-1 block text-xs text-[var(--grey)]">{permission.permissionCode}</code>
                    <p className="mt-1 text-sm text-[var(--grey)]">{permission.description}</p>
                  </div>
                </li>;
              })}</ul>
            </section>;
          })}
        </div>}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
          <p className="text-sm text-[var(--grey)]">草稿已選 {draftCodes.length} 項；提交時完整取代目前映射，不會部分儲存。管理者能力保護與並行交易由後端原子檢查。</p>
          <button className="rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50" disabled={pending || loading || !hasChanges || mapping.roleStatus !== "ENABLED" || invalidAssignedPermission} onClick={() => void save()} type="button">{pending ? "儲存中…" : "儲存完整權限集合"}</button>
        </div>
      </section> : null}

      <aside className="mt-6 border-t border-[var(--line)] pt-5 text-sm text-[var(--grey)]"><p>授權管理 API 需後端獨立檢查 M04_READ／M04_WRITE；未設定權限的受保護 API 預設拒絕。權限服務或目錄不可用時，本頁不以空清單代表無授權，也不允許未載入完整資料時提交。</p><p className="mt-2">此畫面無法證明後端交易原子性、最後有效管理者併發保護、Session 權限快照或資源擁有者範圍檢查；請依 M04 跨模組驗收契約驗證。</p></aside>
    </main>
  );
}
