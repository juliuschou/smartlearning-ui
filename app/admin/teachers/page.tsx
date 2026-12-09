"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import {
  activateInvitedTeacher,
  createTeacher,
  disableTeacher,
  executeTeacherBatch,
  getTeacher,
  listTeacherActivities,
  listTeachers,
  reactivateTeacher,
  replaceTeacherRoles,
  requestTeacherPasswordReset,
  resendTeacherInvitation,
  updateTeacher,
  type TeacherActivityListResponse,
  type TeacherDetail,
  type TeacherListResponse,
  type TeacherQuery,
  type TeacherBatchOperation,
  type TeacherBatchRequest,
  type TeacherSortField,
  type TeacherStatus,
} from "@/lib/api/accounts";
import type { RoleCode } from "@/lib/api/roles";

const fieldClass = "w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5";
const buttonClass = "rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:border-[var(--ink)] disabled:cursor-wait disabled:opacity-60";
const roles: { code: RoleCode; name: string }[] = [
  { code: "TEACHER", name: "老師" },
  { code: "SYSTEM_ADMIN", name: "系統管理者" },
];
const initialQuery: TeacherQuery = { page: 1, limit: 20, sortBy: "createdAt", sortDirection: "desc" };

function messageFor(error: unknown, operation: string) {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "登入狀態已失效，請重新登入。";
    if (error.status === 403) return "目前帳號沒有執行此操作的權限。";
    if (error.code === "ACCOUNT_NAME_ALREADY_EXISTS") return "帳號名稱已被使用（不分大小寫），請更換後重試。";
    if (error.code === "EMAIL_ALREADY_EXISTS") return "Email 已被其他帳號使用（不分大小寫），請更換後重試。";
    if (error.code === "LAST_EFFECTIVE_SYSTEM_ADMIN_REQUIRED") return "角色未更新：平台須保留至少一位有效系統管理者。";
    if (error.code === "EMAIL_SEND_COOLDOWN" || error.status === 429) return "郵件操作冷卻中，請稍後重試。";
    if (error.status === 409) return "資料狀態或版本已變更，未套用本次操作。請重新載入明細後再試。";
    if (error.status === 503) return "帳號服務暫時無法完成操作，請稍後重試。";
  }
  return `${operation}失敗，請確認資料或稍後重試。`;
}

function validateTeacher(input: { name: string; accountName: string; email: string; phone: string }) {
  const issues: Record<string, string> = {};
  const name = input.name.trim();
  const accountName = input.accountName.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  if ([...name].length < 1 || [...name].length > 100) issues.name = "姓名必填，去除前後空白後須為 1–100 個字。";
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(accountName)) issues.accountName = "帳號名稱須為 3–32 字元，限英文字母、數字及 . _ -。";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) issues.email = "請輸入有效 Email，最長 254 字元。";
  if (phone && !/^\+[1-9][0-9]{1,14}$/.test(phone)) issues.phone = "電話須為 E.164 格式，例如 +886912345678；也可留空。";
  return { issues, value: { name, accountName, email, phone } };
}

export default function TeacherManagementPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState("");
  const [query, setQuery] = useState<TeacherQuery>(initialQuery);
  const [searchInput, setSearchInput] = useState("");
  const [teachers, setTeachers] = useState<TeacherListResponse | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [selected, setSelected] = useState<TeacherDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [createPending, setCreatePending] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createMessage, setCreateMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [editPending, setEditPending] = useState(false);
  const [editError, setEditError] = useState("");
  const [roleCodes, setRoleCodes] = useState<RoleCode[]>([]);
  const [rolePending, setRolePending] = useState(false);
  const [operationPending, setOperationPending] = useState("");
  const [operationMessage, setOperationMessage] = useState("");
  const [operationError, setOperationError] = useState("");
  const [activities, setActivities] = useState<TeacherActivityListResponse | null>(null);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesError, setActivitiesError] = useState("");
  const detailRequestId = useRef(0);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [batchOperation, setBatchOperation] = useState<TeacherBatchOperation>("DISABLE");
  const [batchRoleCodes, setBatchRoleCodes] = useState<RoleCode[]>(["TEACHER"]);
  const [batchPending, setBatchPending] = useState(false);
  const [batchMessage, setBatchMessage] = useState("");
  const [batchError, setBatchError] = useState("");
  const batchRetry = useRef<{ body: TeacherBatchRequest; key: string } | null>(null);

  const loadList = useCallback(async (nextQuery: TeacherQuery) => {
    setSelectedBatchIds([]);
    batchRetry.current = null;
    setListLoading(true);
    setListError("");
    try {
      const result = await listTeachers(nextQuery);
      setTeachers(result);
      setQuery(nextQuery);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setListError(messageFor(error, "載入老師清單"));
    } finally {
      setListLoading(false);
    }
  }, [router]);

  const loadDetail = useCallback(async (accountId: string) => {
    const requestId = ++detailRequestId.current;
    setSelected(null);
    setRoleCodes([]);
    setActivities(null);
    setActivitiesError("");
    setDetailLoading(true);
    setActivitiesLoading(true);
    setDetailError("");
    setOperationError("");
    setOperationMessage("");
    try {
      const detail = await getTeacher(accountId);
      if (requestId !== detailRequestId.current) return;
      setSelected(detail);
      setRoleCodes(detail.roleCodes);
      try {
        const report = await listTeacherActivities(accountId);
        if (requestId === detailRequestId.current) setActivities(report);
      } catch (activityError) {
        if (requestId === detailRequestId.current) {
          setActivitiesError(messageFor(activityError, "載入活動彙總"));
        }
      }
    } catch (error) {
      if (requestId !== detailRequestId.current) return;
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setDetailError(messageFor(error, "載入老師明細"));
    } finally {
      if (requestId === detailRequestId.current) {
        setDetailLoading(false);
        setActivitiesLoading(false);
      }
    }
  }, [router]);

  useEffect(() => {
    let alive = true;
    void getLoginSession().then(() => {
      if (!alive) return;
      setAuthChecked(true);
      void loadList(initialQuery);
    }).catch((error: unknown) => {
      if (!alive) return;
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else {
        setAuthError("目前無法確認登入狀態，因此不會顯示老師管理操作。請重試或返回登入頁。");
        setAuthChecked(true);
      }
    });
    return () => { alive = false; };
  }, [loadList, router]);

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createPending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const { issues, value } = validateTeacher({
      name: String(data.get("name") ?? ""),
      accountName: String(data.get("accountName") ?? ""),
      email: String(data.get("email") ?? ""),
      phone: String(data.get("phone") ?? ""),
    });
    setFieldErrors(issues);
    setCreateError("");
    setCreateMessage("");
    if (Object.keys(issues).length) return;

    setCreatePending(true);
    try {
      const result = await createTeacher({
        name: value.name,
        accountName: value.accountName,
        email: value.email,
        ...(value.phone ? { phone: value.phone } : {}),
      });
      setCreateMessage(`已建立 ${result.name}（${result.email}），狀態為已邀請；邀請效期至 ${new Date(result.inviteExpiresAt).toLocaleString("zh-TW")}。`);
      form.reset();
      setFieldErrors({});
      await loadList(query);
      await loadDetail(result.accountId);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else {
        setCreateError(messageFor(error, "建立老師"));
        if (error instanceof ApiRequestError && error.code === "ACCOUNT_NAME_ALREADY_EXISTS") setFieldErrors((current) => ({ ...current, accountName: messageFor(error, "建立老師") }));
        if (error instanceof ApiRequestError && error.code === "EMAIL_ALREADY_EXISTS") setFieldErrors((current) => ({ ...current, email: messageFor(error, "建立老師") }));
      }
    } finally {
      setCreatePending(false);
    }
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || editPending) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const accountName = String(data.get("accountName") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const errors: Record<string, string> = {};
    if ([...name].length < 1 || [...name].length > 100) errors.name = "姓名須為 1–100 個字。";
    if (!/^[A-Za-z0-9._-]{3,32}$/.test(accountName)) errors.accountName = "帳號名稱格式錯誤。";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Email 格式錯誤。";
    if (phone && !/^\+[1-9][0-9]{1,14}$/.test(phone)) errors.phone = "電話須為 E.164 格式或留空。";
    if (Object.keys(errors).length) {
      setEditError(Object.values(errors).join(" "));
      return;
    }
    setEditPending(true);
    setEditError("");
    setOperationMessage("");
    try {
      const updated = await updateTeacher(selected.accountId, {
        expectedUpdatedAt: selected.updatedAt,
        name,
        accountName,
        email,
        phone: phone || null,
      });
      setSelected(updated);
      setOperationMessage("老師資料已更新。Email 如有變更，完成驗證前可能無法重新登入。");
      await loadList(query);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setEditError(messageFor(error, "更新老師資料"));
    } finally {
      setEditPending(false);
    }
  }

  async function submitRoles(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || rolePending) return;
    if (!roleCodes.length) {
      setOperationError("至少須保留一個角色；後端仍會原子檢查帳號與平台約束。");
      return;
    }
    setRolePending(true);
    setOperationError("");
    setOperationMessage("");
    try {
      await replaceTeacherRoles(selected.accountId, { roleCodes });
      await loadDetail(selected.accountId);
      setOperationMessage(`角色已更新：${roleCodes.map((code) => roles.find((role) => role.code === code)?.name).filter(Boolean).join("、")}。重新登入後生效。`);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setOperationError(messageFor(error, "更新角色"));
    } finally {
      setRolePending(false);
    }
  }

  async function performOperation(kind: "activate" | "reactivate" | "resend" | "reset" | "disable") {
    if (!selected || operationPending) return;
    if (kind === "disable" && !window.confirm("停用後將撤銷登入憑證並結束目前進行中的活動；歷史資料會保留。確定停用此老師？")) return;
    const labels = { activate: "直接啟用", reactivate: "重新啟用", resend: "重發邀請", reset: "發起密碼重設", disable: "停用老師" };
    setOperationPending(kind);
    setOperationError("");
    setOperationMessage("");
    try {
      let successMessage: string;
      if (kind === "activate") {
        await activateInvitedTeacher(selected.accountId);
        successMessage = "帳號已設為使用中；Email 仍未驗證，老師仍須完成 Email 驗證才能登入。";
      } else if (kind === "reactivate") {
        await reactivateTeacher(selected.accountId);
        successMessage = "帳號已重新啟用；先前撤銷的 Session 不會恢復。";
      } else if (kind === "resend") {
        const result = await resendTeacherInvitation(selected.accountId);
        successMessage = `新邀請郵件已排程，效期至 ${new Date(result.inviteExpiresAt).toLocaleString("zh-TW")}；排程不代表郵件已送達。`;
      } else if (kind === "disable") {
        const result = await disableTeacher(selected.accountId);
        successMessage = `老師已停用；已結束 ${result.endedSessionIds.length} 場進行中的活動，歷史資料保留。`;
      } else {
        await requestTeacherPasswordReset(selected.accountId);
        successMessage = "密碼重設請求已受理；符合條件時，系統會寄送重設指示。";
      }
      await loadList(query);
      await loadDetail(selected.accountId);
      setOperationMessage(successMessage);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setOperationError(messageFor(error, labels[kind]));
    } finally {
      setOperationPending("");
    }
  }

  async function loadActivityPage(page: number) {
    if (!selected || activitiesLoading) return;
    setActivitiesLoading(true);
    setActivitiesError("");
    try {
      setActivities(await listTeacherActivities(selected.accountId, { page, limit: activities?.limit ?? 20 }));
    } catch (error) {
      setActivitiesError(messageFor(error, "載入活動彙總"));
    } finally {
      setActivitiesLoading(false);
    }
  }

  async function submitBatch(retry = false) {
    if (batchPending) return;
    let operation = batchRetry.current;
    if (!retry || !operation) {
      if (selectedBatchIds.length === 0) return;
      if (batchOperation === "ASSIGN_ROLES" && batchRoleCodes.length === 0) {
        setBatchError("請至少選擇一個角色。");
        return;
      }
      const body: TeacherBatchRequest = {
        operation: batchOperation,
        items: selectedBatchIds.map((accountId) => ({
          accountId,
          ...(batchOperation === "ASSIGN_ROLES" ? { roleCodes: batchRoleCodes } : {}),
        })),
      };
      if ((batchOperation === "DISABLE" || batchOperation === "RESEND_INVITATION") &&
        !window.confirm(`確定對 ${body.items.length} 位老師執行「${batchOperation}」？`)) return;
      operation = { body, key: window.crypto.randomUUID() };
      batchRetry.current = operation;
    }
    setBatchPending(true);
    setBatchError("");
    setBatchMessage("");
    try {
      const result = await executeTeacherBatch(operation.body, operation.key);
      setBatchMessage(`批次完成：${result.itemCount} 筆已套用。`);
      setSelectedBatchIds([]);
      batchRetry.current = null;
      await loadList(query);
      if (selected) await loadDetail(selected.accountId);
    } catch (error) {
      setBatchError(messageFor(error, "批次管理"));
      // Keep the exact body/key so a network-ambiguous retry replays safely.
    } finally {
      setBatchPending(false);
    }
  }

  function changeSort(sortBy: TeacherSortField) {
    const sortDirection = query.sortBy === sortBy && query.sortDirection === "asc" ? "desc" : "asc";
    void loadList({ ...query, page: 1, sortBy, sortDirection });
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadList({ ...query, page: 1, search: searchInput.trim() || undefined });
  }

  if (!authChecked) return <main className="mx-auto max-w-6xl px-6 py-12"><p aria-live="polite">正在確認登入狀態…</p></main>;
  if (authError) return <main className="mx-auto max-w-6xl px-6 py-12"><p role="alert">{authError}</p><Link className="ui-link mt-4 inline-block underline" href="/login">前往登入</Link></main>;

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-10 sm:py-14">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin" className="ui-link text-sm underline underline-offset-4">← 返回管理端</Link>
          <p className="mt-5 text-sm font-medium text-[var(--pine)]">管理端・M03</p>
          <h1 className="ui-heading mt-1 text-3xl font-semibold">老師維護與管理</h1>
          <p className="mt-2 max-w-3xl text-sm text-[var(--grey)]">清單與異動皆使用後端 API；本頁顯示的控制項不取代後端權限驗證。</p>
        </div>
        <Link href="/" className="ui-link text-sm underline underline-offset-4">回到入口</Link>
      </header>

      <section aria-labelledby="list-heading" className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 id="list-heading" className="ui-heading text-xl font-semibold">老師清單</h2><p className="mt-1 text-sm text-[var(--grey)]">共 {teachers?.totalItems ?? 0} 位；清單依後端分頁與排序結果顯示。</p></div>
          <button className={buttonClass} disabled={listLoading} onClick={() => void loadList(query)} type="button">{listLoading ? "載入中…" : "重新載入"}</button>
        </div>
        <form className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]" onSubmit={submitSearch}>
          <label className="sr-only" htmlFor="teacher-search">搜尋姓名、帳號或 Email</label>
          <input className={fieldClass} id="teacher-search" maxLength={254} onChange={(event) => setSearchInput(event.target.value)} placeholder="搜尋姓名、帳號名稱或 Email" value={searchInput} />
          <label className="sr-only" htmlFor="teacher-status">依狀態篩選</label>
          <select className={fieldClass} id="teacher-status" onChange={(event) => void loadList({ ...query, page: 1, status: (event.target.value || undefined) as TeacherStatus | undefined })} value={query.status ?? ""}>
            <option value="">所有狀態</option><option value="INVITED">已邀請</option><option value="ACTIVE">使用中</option><option value="DISABLED">已停用</option>
          </select>
          <button className={buttonClass} disabled={listLoading} type="submit">搜尋</button>
        </form>
        {listError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{listError}</p> : null}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead><tr className="border-b border-[var(--line)] text-[var(--grey)]">
              {([["name", "姓名"], ["accountName", "帳號名稱"], ["email", "Email"], ["status", "狀態"]] as [TeacherSortField, string][]).map(([field, label]) => <th className="px-3 py-3 font-medium" key={field}><button className="underline-offset-4 hover:underline" onClick={() => changeSort(field)} type="button">{label}{query.sortBy === field ? (query.sortDirection === "asc" ? " ↑" : " ↓") : ""}</button></th>)}
              <th className="px-3 py-3 font-medium">選取</th><th className="px-3 py-3 font-medium">更新時間</th><th className="px-3 py-3 font-medium">操作</th>
            </tr></thead>
            <tbody>
              {teachers?.items.map((teacher) => <tr className="border-b border-[var(--line)] last:border-0" key={teacher.accountId}>
                <td className="px-3 py-3">{teacher.name}</td><td className="px-3 py-3">{teacher.accountName}</td><td className="px-3 py-3">{teacher.email}</td><td className="whitespace-nowrap px-3 py-3">{statusLabel(teacher.status)}</td><td className="px-3 py-3"><input aria-label={`選取 ${teacher.name}`} checked={selectedBatchIds.includes(teacher.accountId)} disabled={batchPending || (selectedBatchIds.length >= 100 && !selectedBatchIds.includes(teacher.accountId))} onChange={(event) => setSelectedBatchIds((current) => event.target.checked ? [...current, teacher.accountId] : current.filter((id) => id !== teacher.accountId))} type="checkbox" /></td><td className="px-3 py-3"><time dateTime={teacher.updatedAt}>{new Date(teacher.updatedAt).toLocaleDateString("zh-TW")}</time></td>
                <td className="px-3 py-3"><div className="flex flex-col items-start gap-1"><button className="ui-link whitespace-nowrap underline underline-offset-4 disabled:opacity-50" disabled={Boolean(operationPending || editPending || rolePending)} onClick={() => void loadDetail(teacher.accountId)} type="button">檢視</button><button className="ui-link whitespace-nowrap underline underline-offset-4 disabled:opacity-50" disabled={Boolean(operationPending || editPending || rolePending)} onClick={() => void loadDetail(teacher.accountId)} type="button">管理</button></div></td>
              </tr>)}
              {!listLoading && teachers?.items.length === 0 ? <tr><td className="px-3 py-8 text-center text-[var(--grey)]" colSpan={7}>沒有符合條件的老師。</td></tr> : null}
              {listLoading && !teachers ? <tr><td className="px-3 py-8 text-center text-[var(--grey)]" colSpan={7}>正在載入老師清單…</td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-3 rounded-md bg-white p-4">
          <label className="text-sm">批次操作<select className={`${fieldClass} mt-1`} value={batchOperation} onChange={(event) => { setBatchOperation(event.target.value as TeacherBatchOperation); batchRetry.current = null; setBatchError(""); setBatchMessage(""); }}>
            <option value="ENABLE">重新啟用</option><option value="DISABLE">停用</option><option value="RESEND_INVITATION">重發邀請</option><option value="ASSIGN_ROLES">指派角色</option>
          </select></label>
          {batchOperation === "ASSIGN_ROLES" ? <fieldset className="flex gap-3 text-sm"><legend className="sr-only">批次指派角色</legend>{roles.map((role) => <label key={role.code} className="flex items-center gap-1"><input checked={batchRoleCodes.includes(role.code)} onChange={(event) => { setBatchRoleCodes((current) => event.target.checked ? [...current, role.code] : current.filter((code) => code !== role.code)); batchRetry.current = null; setBatchError(""); setBatchMessage(""); }} type="checkbox" />{role.name}</label>)}</fieldset> : null}
          <button className={buttonClass} disabled={batchPending || selectedBatchIds.length === 0} onClick={() => void submitBatch()} type="button">{batchPending ? "批次處理中…" : `執行批次（${selectedBatchIds.length}）`}</button>
          {batchRetry.current ? <button className={buttonClass} disabled={batchPending} onClick={() => void submitBatch(true)} type="button">使用相同請求安全重試</button> : null}
          {batchError ? <p className="w-full text-sm text-[var(--cinnabar)]" role="alert">{batchError}；可使用相同請求安全重試。</p> : null}
          {batchMessage ? <p className="w-full text-sm text-[var(--pine)]" role="status">{batchMessage}</p> : null}
          <p className="w-full text-xs text-[var(--grey)]">選取僅套用目前頁面；服務端限制每批 1–100 筆並原子驗證。失敗時不顯示部分成功。</p>
        </div>
        {teachers ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"><span>第 {teachers.page} / {Math.max(teachers.totalPages, 1)} 頁・每頁 {teachers.limit} 筆</span><div className="flex gap-2"><button className={buttonClass} disabled={listLoading || query.page === 1} onClick={() => void loadList({ ...query, page: Math.max(1, (query.page ?? 1) - 1) })} type="button">上一頁</button><button className={buttonClass} disabled={listLoading || !teachers.hasNextPage} onClick={() => void loadList({ ...query, page: (query.page ?? 1) + 1 })} type="button">下一頁</button></div></div> : null}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="create-heading" className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
          <h2 id="create-heading" className="ui-heading text-xl font-semibold">新增老師</h2>
          <p className="mt-2 text-sm text-[var(--grey)]">帳號初始為「已邀請」，後端固定指派「老師」角色。成功回覆不代表邀請郵件已送達。</p>
          <form className="mt-5 space-y-4" noValidate onSubmit={submitCreate}>
            <Field id="teacher-name" label="姓名" error={fieldErrors.name}><input autoComplete="name" className={fieldClass} id="teacher-name" maxLength={100} name="name" required aria-invalid={Boolean(fieldErrors.name)} /></Field>
            <Field id="teacher-account" label="帳號名稱" error={fieldErrors.accountName}><input autoComplete="username" className={fieldClass} id="teacher-account" maxLength={32} name="accountName" required aria-invalid={Boolean(fieldErrors.accountName)} /></Field>
            <Field id="teacher-email" label="Email" error={fieldErrors.email}><input autoComplete="email" className={fieldClass} id="teacher-email" maxLength={254} name="email" required type="email" aria-invalid={Boolean(fieldErrors.email)} /></Field>
            <Field id="teacher-phone" label="聯絡電話（選填，E.164 格式）" error={fieldErrors.phone}><input autoComplete="tel" className={fieldClass} id="teacher-phone" maxLength={16} name="phone" placeholder="+886912345678" type="tel" aria-invalid={Boolean(fieldErrors.phone)} /></Field>
            {createError ? <p role="alert" className="text-sm text-[var(--cinnabar)]">{createError}</p> : null}
            {createMessage ? <p role="status" className="rounded-md border border-[var(--line)] bg-white p-3 text-sm">{createMessage}</p> : null}
            <button className="rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60" disabled={createPending} type="submit">{createPending ? "建立中…" : "建立並寄送邀請"}</button>
          </form>
        </section>

        <section aria-labelledby="detail-heading" className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
          <h2 id="detail-heading" className="ui-heading text-xl font-semibold">老師明細與操作</h2>
          {detailLoading ? <p className="mt-4" aria-live="polite">正在載入老師明細…</p> : null}
          {detailError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{detailError}</p> : null}
          {!selected && !detailLoading ? <p className="mt-4 text-sm text-[var(--grey)]">請從清單選擇老師檢視或管理。</p> : null}
          {selected ? <div className="mt-4 space-y-5">
            <div className="rounded-md bg-white p-4 text-sm"><p className="font-medium">{selected.name}（{selected.accountName}）</p><p>{selected.email}・Email {selected.emailVerified ? "已驗證" : "未驗證"}</p><p>狀態：{statusLabel(selected.status)}・更新時間：{new Date(selected.updatedAt).toLocaleString("zh-TW")}</p><p>角色：{selected.roleCodes.map((code) => roles.find((role) => role.code === code)?.name ?? code).join("、")}</p></div>
            <form className="space-y-3" key={selected.accountId} onSubmit={submitEdit}>
              <h3 className="font-medium">編輯基本資料</h3>
              <label className="block text-sm">姓名<input className={`${fieldClass} mt-1`} defaultValue={selected.name} maxLength={100} name="name" required /></label>
              <label className="block text-sm">帳號名稱<input className={`${fieldClass} mt-1`} defaultValue={selected.accountName} maxLength={32} name="accountName" required /></label>
              <label className="block text-sm">Email<input className={`${fieldClass} mt-1`} defaultValue={selected.email} maxLength={254} name="email" required type="email" /></label>
              <label className="block text-sm">電話（留空清除）<input className={`${fieldClass} mt-1`} defaultValue={selected.phone ?? ""} name="phone" placeholder="+886912345678" /></label>
              {editError ? <p className="text-sm text-[var(--cinnabar)]" role="alert">{editError}</p> : null}
              <button className={buttonClass} disabled={editPending} type="submit">{editPending ? "儲存中…" : "儲存基本資料"}</button>
            </form>
            {selected.status === "DISABLED" ? <p className="border-t border-[var(--line)] pt-4 text-sm text-[var(--grey)]">停用帳號不可調整角色；如符合後端條件，先重新啟用後再管理角色。</p> : <form className="space-y-3 border-t border-[var(--line)] pt-4" onSubmit={submitRoles}>
              <h3 className="font-medium">完整角色集合</h3>
              <fieldset className="space-y-2"><legend className="sr-only">老師角色</legend>{roles.map((role) => <label key={role.code} className="flex items-center gap-2 text-sm"><input checked={roleCodes.includes(role.code)} onChange={(event) => setRoleCodes((current) => event.target.checked ? [...current, role.code] : current.filter((code) => code !== role.code))} type="checkbox" />{role.name}</label>)}</fieldset>
              <button className={buttonClass} disabled={rolePending} type="submit">{rolePending ? "更新中…" : "保存角色集合"}</button>
            </form>}
            <div className="flex flex-wrap gap-2 border-t border-[var(--line)] pt-4">
              {selected.status === "INVITED" ? <button className={buttonClass} disabled={Boolean(operationPending)} onClick={() => void performOperation("activate")} type="button">{operationPending === "activate" ? "啟用中…" : "直接啟用"}</button> : null}
              {selected.status === "DISABLED" ? <button className={buttonClass} disabled={Boolean(operationPending)} onClick={() => void performOperation("reactivate")} type="button">{operationPending === "reactivate" ? "啟用中…" : "重新啟用"}</button> : null}
              {selected.status === "INVITED" ? <button className={buttonClass} disabled={Boolean(operationPending)} onClick={() => void performOperation("resend")} type="button">{operationPending === "resend" ? "排程中…" : "重發邀請"}</button> : null}
              {selected.status !== "DISABLED" ? <button className={buttonClass} disabled={Boolean(operationPending)} onClick={() => void performOperation("reset")} type="button">{operationPending === "reset" ? "送出中…" : "發起密碼重設"}</button> : null}
              {selected.status !== "DISABLED" ? <button className={buttonClass} disabled={Boolean(operationPending)} onClick={() => void performOperation("disable")} type="button">{operationPending === "disable" ? "停用中…" : "停用老師"}</button> : null}
            </div>
            {operationError ? <p className="text-sm text-[var(--cinnabar)]" role="alert">{operationError}</p> : null}
            {operationMessage ? <p className="text-sm text-[var(--pine)]" role="status">{operationMessage}</p> : null}
          </div> : null}
        </section>
      </div>

      {selected ? <section className="mt-6 rounded-xl border border-[var(--line)] bg-[var(--card)] p-6" aria-labelledby="activities-heading">
        <h2 id="activities-heading" className="ui-heading text-lg font-semibold">活動彙總</h2>
        <p className="mt-1 text-sm text-[var(--grey)]">僅顯示彙總統計，不包含個別作答內容、個人分數或排名。</p>
        {activitiesLoading ? <p className="mt-3" aria-live="polite">正在載入活動彙總…</p> : null}
        {activitiesError ? <p className="mt-3 text-sm text-[var(--cinnabar)]" role="alert">{activitiesError}</p> : null}
        {!activitiesLoading && !activitiesError && activities?.items.length === 0 ? <p className="mt-3 text-sm text-[var(--grey)]">目前沒有活動紀錄。</p> : null}
        <ul className="mt-4 grid gap-3 md:grid-cols-2">{activities?.items.map((activity) => <li key={activity.activityId} className="rounded-md bg-white p-4 text-sm">
          <h3 className="font-medium">{activity.title}</h3><p className="mt-1">狀態：{activity.status}・參與人數：{activity.joinedCount}</p>
          <p>整體正確率：{activity.summary.overallCorrectRate === null ? "—" : `${Math.round(activity.summary.overallCorrectRate * 100)}%`}・完成率：{activity.summary.overallCompletionRate === null ? "—" : `${Math.round(activity.summary.overallCompletionRate * 100)}%`}</p>
          <p>文字回饋：{activity.summary.textFeedbackCount}・題目數：{activity.questions.length}</p>
          <ul className="mt-2 space-y-1 border-t border-[var(--line)] pt-2">{activity.questions.map((question) => <li key={question.questionId}>
            第 {question.questionNumber} 題：作答 {question.answeredCount}/{question.eligibleCount}・正確率 {question.correctRate === null ? "—" : `${Math.round(question.correctRate * 100)}%`}
            {question.answerDistribution.length ? <span>・選項分布 {question.answerDistribution.map((option) => `${option.option} ${option.count}`).join("、")}</span> : null}
          </li>)}</ul>
        </li>)}</ul>
        {activities && activities.totalPages > 1 ? <div className="mt-4 flex items-center justify-end gap-2 text-sm"><span>活動第 {activities.page} / {activities.totalPages} 頁</span><button className={buttonClass} disabled={activitiesLoading || activities.page <= 1} onClick={() => void loadActivityPage(activities.page - 1)} type="button">上一頁</button><button className={buttonClass} disabled={activitiesLoading || !activities.hasNextPage} onClick={() => void loadActivityPage(activities.page + 1)} type="button">下一頁</button></div> : null}
      </section> : null}
      <section className="mt-6 rounded-xl border border-dashed border-[var(--line)] bg-white p-6" aria-labelledby="not-supported-heading">
        <h2 id="not-supported-heading" className="ui-heading text-lg font-semibold">資料保留與服務限制</h2>
        <p className="mt-2 text-sm text-[var(--grey)]">本頁不提供永久刪除。M07 尚無控制/作答 handler，因此活動狀態終止後的後續操作拒絕行為仍需跨模組驗收；活動統計僅呈現彙總資料。</p>
      </section>
      <aside className="mt-6 border-t border-[var(--line)] pt-5 text-sm text-[var(--grey)]"><p>每項操作均由服務端逐次驗證權限與資料狀態；角色變更在重新登入後生效。更新使用明細的 `updatedAt` 樂觀鎖，遇到版本衝突須重新載入後再試。</p><p className="mt-2">邀請重發與密碼重設提示只代表後端已排程／受理，不代表郵件已送達或密碼已變更。</p></aside>
    </main>
  );
}

function statusLabel(status: TeacherStatus) {
  return ({ INVITED: "已邀請", ACTIVE: "使用中", DISABLED: "已停用" })[status];
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return <div><label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>{children}{error ? <p id={`${id}-error`} className="mt-1 text-sm text-[var(--cinnabar)]" role="alert">{error}</p> : null}</div>;
}
