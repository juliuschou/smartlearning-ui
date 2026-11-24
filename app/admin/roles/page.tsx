"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import {
  getRole,
  listRoles,
  ROLE_CODES,
  updateRoleStatus,
  type RoleCode,
  type RoleDetail,
  type RoleSummary,
  type RoleStatus,
} from "@/lib/api/roles";

const roleNames: Record<RoleCode, string> = {
  SYSTEM_ADMIN: "系統管理者",
  TEACHER: "老師",
};
const roleClass = "rounded-lg border border-[var(--line)] bg-[var(--card)] p-5";
const buttonClass = "rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:border-[var(--ink)] disabled:cursor-wait disabled:opacity-60";

function statusLabel(status: RoleStatus) {
  return status === "ENABLED" ? "啟用" : "停用";
}

function errorMessage(error: unknown, operation: "load" | "status") {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "登入狀態已失效，請重新登入。";
    if (error.status === 403) return "目前帳號沒有執行此操作的權限。";
    if (error.code === "ROLE_NOT_FOUND") return "角色不存在，清單可能已更新。請重新載入。";
    if (error.code === "ROLE_DISABLE_WOULD_REMOVE_LAST_VALID_ROLE") {
      return "無法停用：至少一個啟用帳號會失去所有有效角色。請先透過 M03 指派其他啟用角色或停用該帳號。";
    }
    if (error.code === "LAST_EFFECTIVE_SYSTEM_ADMIN_REQUIRED") {
      return "無法停用：平台至少須保留一個啟用中的系統管理者。請先透過 M03 完成其他管理者指派。";
    }
    if (error.code === "ROLE_STATUS_RETRY_REQUIRED" || error.status === 409) {
      return "角色狀態或相關帳號已變更，未套用本次操作。請重新載入後再試。";
    }
    if (error.status === 503 || error.code === "ROLE_SERVICE_UNAVAILABLE" || error.code === "ROLE_CATALOG_UNAVAILABLE") {
      return operation === "load"
        ? "角色或功能授權資料暫時無法取得。這不代表角色沒有功能權限，請稍後重試。"
        : "角色服務暫時無法完成狀態更新，請稍後重試。";
    }
  }
  return operation === "load"
    ? "目前無法讀取角色資料，請稍後重試。"
    : "角色狀態未能更新，請稍後重試。";
}

export default function RoleManagementPage() {
  const router = useRouter();
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [selectedCode, setSelectedCode] = useState<RoleCode | null>(null);
  const [detail, setDetail] = useState<RoleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [statusError, setStatusError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [pending, setPending] = useState(false);
  const detailRequestId = useRef(0);
  const catalogRequestId = useRef(0);

  const loadRoles = useCallback(async (): Promise<boolean | null> => {
    const requestId = ++catalogRequestId.current;
    setLoading(true);
    setLoadError("");
    try {
      await getLoginSession();
      const result = await listRoles();
      const fixed = result.filter((role) => ROLE_CODES.includes(role.roleCode));
      if (!ROLE_CODES.every((code) => fixed.some((role) => role.roleCode === code))) {
        throw new Error("Incomplete fixed role catalog");
      }
      if (catalogRequestId.current !== requestId) return null;
      setRoles(fixed);
      return true;
    } catch (error) {
      if (catalogRequestId.current !== requestId) return null;
      if (error instanceof ApiRequestError && error.status === 401) {
        setRoles([]);
        setDetail(null);
        setSelectedCode(null);
        detailRequestId.current += 1;
        router.replace("/login");
        return false;
      }
      if (error instanceof ApiRequestError && error.status === 403) {
        setRoles([]);
        setDetail(null);
        setSelectedCode(null);
        detailRequestId.current += 1;
      }
      setLoadError(errorMessage(error, "load"));
      return false;
    } finally {
      if (catalogRequestId.current === requestId) setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(loadRoles);
  }, [loadRoles]);

  async function selectRole(roleCode: RoleCode) {
    if (pending) return;
    const requestId = ++detailRequestId.current;
    setSelectedCode(roleCode);
    setDetail(null);
    setDetailError("");
    setStatusError("");
    setStatusMessage("");
    setDetailLoading(true);
    try {
      const result = await getRole(roleCode);
      if (detailRequestId.current === requestId) {
        if (result.roleCode === roleCode) {
          setDetail(result);
        } else {
          setDetailError("角色明細回覆與所選角色不一致，請重新載入。");
        }
      }
    } catch (error) {
      if (detailRequestId.current !== requestId) return;
      if (error instanceof ApiRequestError && error.status === 401) {
        setRoles([]);
        setDetail(null);
        setSelectedCode(null);
        detailRequestId.current += 1;
        router.replace("/login");
      } else {
        setDetailError(errorMessage(error, "load"));
      }
    } finally {
      if (detailRequestId.current === requestId) setDetailLoading(false);
    }
  }

  async function changeStatus() {
    if (!detail || pending) return;
    const nextStatus: RoleStatus = detail.status === "ENABLED" ? "DISABLED" : "ENABLED";
    const disabling = nextStatus === "DISABLED";
    const confirmation = disabling
      ? `停用「${detail.name}」？權限將立即失效，受影響的既有 Session／Token 會由後端撤銷；帳號角色指派紀錄保留。`
      : `重新啟用「${detail.name}」？保留的角色指派將納入新登入或重新驗證的權限計算；已撤銷的 Session／Token 不會恢復。`;
    if (!window.confirm(confirmation)) return;

    setPending(true);
    setStatusError("");
    setStatusMessage("");
    try {
      const updated = await updateRoleStatus(detail.roleCode, { status: nextStatus });
      setDetail((current) => current ? { ...current, status: updated.status } : current);
      setRoles((current) => current.map((role) =>
        role.roleCode === updated.roleCode ? { ...role, status: updated.status } : role,
      ));
      setStatusMessage(
        disabling
          ? `已停用「${detail.name}」。後端已處理權限失效與受影響憑證撤銷，帳號角色指派保留。`
          : `已重新啟用「${detail.name}」。保留的指派適用於新登入／重新驗證；已撤銷的憑證不會恢復。`,
      );
      const refreshed = await loadRoles();
      if (refreshed === false) {
        setStatusMessage(`「${detail.name}」狀態更新已由 API 確認；清單刷新失敗，畫面採用狀態更新回覆，請重試載入以確認完整資料。`);
      }
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setRoles([]);
        setDetail(null);
        setSelectedCode(null);
        detailRequestId.current += 1;
        router.replace("/login");
      } else {
        setStatusError(errorMessage(error, "status"));
      }
    } finally {
      setPending(false);
    }
  }

  const selected = roles.find((role) => role.roleCode === selectedCode);

  if (loading && roles.length === 0 && !loadError) {
    return <main className="mx-auto max-w-5xl px-6 py-12"><p aria-live="polite">正在載入角色資料…</p></main>;
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 py-10 sm:py-14">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin" className="ui-link text-sm underline underline-offset-4">← 返回管理端</Link>
          <p className="mt-5 text-sm font-medium text-[var(--pine)]">管理端</p>
          <h1 className="ui-heading mt-1 text-3xl font-semibold">角色管理</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--grey)]">V1 僅包含兩個固定系統角色。清單與明細需 M04 定義的檢視權限；狀態維護亦由後端依權限檢查。前端控制僅改善操作體驗，不是安全邊界。</p>
        </div>
        <Link href="/" className="ui-link text-sm underline underline-offset-4">回到入口</Link>
      </header>

      <section aria-labelledby="roles-heading" className="mb-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="roles-heading" className="ui-heading text-xl font-semibold">系統角色</h2>
            <p className="mt-1 text-sm text-[var(--grey)]">固定列出 SYSTEM_ADMIN 與 TEACHER；不提供搜尋、排序或分頁。</p>
          </div>
          <button className={buttonClass} disabled={loading || pending} onClick={() => void loadRoles()} type="button">{loading ? "載入中…" : "重新載入"}</button>
        </div>

        {loadError ? <div className="mb-4 border-l-4 border-[var(--cinnabar)] bg-white p-4" role="alert"><p>{loadError}</p><button className={`${buttonClass} mt-3`} onClick={() => void loadRoles()} type="button">重試</button></div> : null}

        {!loadError ? <div className="overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--card)]">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <caption className="sr-only">智學互動平台 V1 固定系統角色清單</caption>
            <thead className="bg-white text-[var(--grey)]"><tr><th scope="col" className="p-3 font-medium">角色代碼</th><th scope="col" className="p-3 font-medium">名稱</th><th scope="col" className="p-3 font-medium">說明</th><th scope="col" className="p-3 font-medium">狀態</th><th scope="col" className="p-3 font-medium">系統保留</th><th scope="col" className="p-3 font-medium">明細</th></tr></thead>
            <tbody>{roles.map((role) => <tr className="border-t border-[var(--line)]" key={role.roleCode}>
              <td className="p-3 font-mono text-xs">{role.roleCode}</td><td className="p-3 font-medium">{role.name}</td><td className="max-w-sm p-3">{role.description}</td><td className="p-3"><span className={role.status === "ENABLED" ? "text-[var(--pine)]" : "text-[var(--cinnabar)]"}>{statusLabel(role.status)}</span></td><td className="p-3">{role.isSystemReserved ? "是" : "否"}</td>
              <td className="p-3"><button aria-pressed={selectedCode === role.roleCode} className={`${buttonClass} ${selectedCode === role.roleCode ? "border-[var(--ink)] text-[var(--ink)]" : ""}`} disabled={pending} onClick={() => void selectRole(role.roleCode)} type="button">檢視明細</button></td>
            </tr>)}</tbody>
          </table>
          {roles.length === 0 && !loading ? <p className="p-5 text-sm text-[var(--grey)]">目前沒有可顯示的系統角色。</p> : null}
        </div> : null}
      </section>

      {selectedCode ? <section aria-labelledby="detail-heading" className={roleClass}>
        {detail ? <p className="sr-only" role="status">已載入{detail.name}的角色明細。</p> : null}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h2 id="detail-heading" className="ui-heading text-xl font-semibold">角色明細：{selected?.name ?? roleNames[selectedCode]}</h2><p className="mt-1 text-sm text-[var(--grey)]">角色代碼、名稱與說明為固定資料，不可修改；系統角色不可刪除。</p></div>
          {detail ? <button className={detail.status === "ENABLED" ? "rounded-md bg-[var(--cinnabar)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60" : "rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"} disabled={pending || detailLoading} onClick={() => void changeStatus()} type="button">{pending ? "更新中…" : detail.status === "ENABLED" ? "停用角色" : "重新啟用角色"}</button> : null}
        </div>

        {detailLoading ? <p className="mt-5 text-sm" aria-live="polite">正在載入角色明細與功能權限…</p> : null}
        {detailError ? <div className="mt-5" role="alert"><p className="text-sm text-[var(--cinnabar)]">{detailError}</p><button className={`${buttonClass} mt-3`} onClick={() => void selectRole(selectedCode)} type="button">重試明細</button></div> : null}
        {detail ? <>
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-[var(--grey)]">角色代碼</dt><dd className="font-mono">{detail.roleCode}</dd></div><div><dt className="text-[var(--grey)]">目前狀態</dt><dd>{statusLabel(detail.status)}</dd></div><div className="sm:col-span-2"><dt className="text-[var(--grey)]">說明</dt><dd>{detail.description}</dd></div><div><dt className="text-[var(--grey)]">系統保留</dt><dd>{detail.isSystemReserved ? "是" : "否"}</dd></div></dl>
          <div className="mt-6 border-t border-[var(--line)] pt-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">目前功能權限</h3><p className="text-xs text-[var(--grey)]">由 M04 管理；此處僅供檢視</p></div>
            <ul className="mt-3 divide-y divide-[var(--line)]">{detail.permissions.map((permission) => <li className="py-3" key={permission.permissionCode}><div className="flex flex-wrap justify-between gap-2"><span className="font-medium">{permission.name}</span><span className="text-xs text-[var(--grey)]">{permission.status === "ENABLED" ? "啟用" : "停用"}</span></div><code className="text-xs text-[var(--grey)]">{permission.permissionCode}</code><p className="mt-1 text-sm">{permission.description}</p></li>)}</ul>
          </div>
          <div className="mt-5 border-t border-[var(--line)] pt-5"><h3 className="font-semibold">帳號角色指派</h3><p className="mt-1 text-sm text-[var(--grey)]">新增或移除正式帳號角色由 M03 帳號管理流程維護；本頁不直接異動 USER_ROLE。帳號可同時具有多個角色，SYSTEM_ADMIN 不會自動取得授課能力。角色停用／不存在時不可指派；不得自行升權或移除帳號最後一個有效角色。</p><p className="mt-2 text-sm text-[var(--grey)]">此角色 API 未提供指派帳號清單；請至 M03 檢視帳號指派。一般指派異動於重新登入後生效。</p></div>
          {statusMessage ? <p className="mt-5 text-sm text-[var(--pine)]" role="status">{statusMessage}</p> : null}
          {statusError ? <p className="mt-5 text-sm text-[var(--cinnabar)]" role="alert">{statusError}</p> : null}
        </> : null}
      </section> : <aside className="border-l-4 border-[var(--garnet)] bg-white p-4 text-sm"><p>選擇角色以檢視功能權限摘要。若 M04 授權資料服務無法使用，系統會顯示可重試錯誤，不會以空清單表示沒有權限。</p></aside>}

      <aside className="mt-6 border-t border-[var(--line)] pt-5 text-sm text-[var(--grey)]"><p>停用角色是立即撤權的例外，後端須撤銷受影響的既有 Session／Token 並保留指派。重新啟用不會恢復已撤銷的憑證。</p><p className="mt-2">帳號角色指派、帳號停用與最後管理者保護由 M03／後端原子檢查；實際授權須由後端驗證，非前端選單控制。</p></aside>
    </main>
  );
}
