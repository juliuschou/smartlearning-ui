"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import {
  createTeacher,
  replaceTeacherRoles,
  type CreateTeacherResponse,
} from "@/lib/api/accounts";
import type { RoleCode } from "@/lib/api/roles";

const fieldClass = "w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5";
const buttonClass = "rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:border-[var(--ink)] disabled:cursor-wait disabled:opacity-60";
const roles: { code: RoleCode; name: string }[] = [
  { code: "TEACHER", name: "老師" },
  { code: "SYSTEM_ADMIN", name: "系統管理者" },
];

function messageFor(error: unknown, operation: "create" | "roles") {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "登入狀態已失效，請重新登入。";
    if (error.status === 403) return "目前帳號沒有執行此操作的權限。";
    if (error.code === "ACCOUNT_NAME_ALREADY_EXISTS") return "帳號名稱已被使用（不分大小寫），請更換後重試。";
    if (error.code === "EMAIL_ALREADY_EXISTS") return "Email 已被其他帳號使用（不分大小寫），請更換後重試。";
    if (error.code === "LAST_EFFECTIVE_SYSTEM_ADMIN_REQUIRED") return "角色未更新：平台須保留至少一位有效系統管理者。";
    if (error.status === 409) return "帳號或角色狀態已變更，未套用本次操作。請確認帳號狀態後再試。";
    if (error.status === 503) return "帳號服務暫時無法完成操作，請稍後重試。";
  }
  return operation === "create" ? "帳號未建立，請檢查資料或稍後重試。" : "角色未更新，請確認帳號識別碼與角色狀態後重試。";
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
  const [createPending, setCreatePending] = useState(false);
  const [rolePending, setRolePending] = useState(false);
  const [createError, setCreateError] = useState("");
  const [roleError, setRoleError] = useState("");
  const [createMessage, setCreateMessage] = useState<CreateTeacherResponse | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [roleCodes, setRoleCodes] = useState<RoleCode[]>(["TEACHER"]);
  const [roleMessage, setRoleMessage] = useState("");

  useEffect(() => {
    let alive = true;
    void getLoginSession().then(() => {
      if (alive) setAuthChecked(true);
    }).catch((error: unknown) => {
      if (!alive) return;
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else {
        setAuthError("目前無法確認登入狀態，因此不會顯示老師管理操作。請重試或返回登入頁。");
        setAuthChecked(true);
      }
    });
    return () => { alive = false; };
  }, [router]);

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
    setCreateMessage(null);
    if (Object.keys(issues).length) return;

    setCreatePending(true);
    try {
      const result = await createTeacher({
        name: value.name,
        accountName: value.accountName,
        email: value.email,
        ...(value.phone ? { phone: value.phone } : {}),
      });
      setCreateMessage(result);
      setRoleCodes(result.roles);
      setRoleMessage("");
      form.reset();
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else {
        setCreateError(messageFor(error, "create"));
        if (error instanceof ApiRequestError && error.code === "ACCOUNT_NAME_ALREADY_EXISTS") {
          setFieldErrors((current) => ({ ...current, accountName: messageFor(error, "create") }));
        } else if (error instanceof ApiRequestError && error.code === "EMAIL_ALREADY_EXISTS") {
          setFieldErrors((current) => ({ ...current, email: messageFor(error, "create") }));
        }
      }
    } finally {
      setCreatePending(false);
    }
  }

  async function submitRoles(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rolePending) return;
    const data = new FormData(event.currentTarget);
    const accountId = String(data.get("accountId") ?? "").trim();
    const accountIdField = event.currentTarget.elements.namedItem("accountId") as HTMLInputElement;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(accountId)) {
      accountIdField.setCustomValidity("請輸入有效的帳號 UUID。");
      accountIdField.reportValidity();
      return;
    }
    accountIdField.setCustomValidity("");
    if (!roleCodes.length) {
      setRoleError("至少須保留一個角色；帳號及平台約束仍由後端原子檢查。 ");
      return;
    }
    setRolePending(true);
    setRoleError("");
    setRoleMessage("");
    try {
      const result = await replaceTeacherRoles(accountId, { roleCodes });
      setRoleMessage(`角色指派已更新：${result.roleCodes.map((code) => roles.find((role) => role.code === code)?.name ?? "").filter(Boolean).join("、")}。重新登入後生效。`);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setRoleError(messageFor(error, "roles"));
    } finally {
      setRolePending(false);
    }
  }

  if (!authChecked) return <main className="mx-auto max-w-5xl px-6 py-12"><p aria-live="polite">正在確認登入狀態…</p></main>;
  if (authError) return <main className="mx-auto max-w-5xl px-6 py-12"><p role="alert">{authError}</p><button className={`${buttonClass} mt-4`} onClick={() => { setAuthError(""); setAuthChecked(false); void getLoginSession().then(() => setAuthChecked(true)).catch((error: unknown) => { if (error instanceof ApiRequestError && error.status === 401) router.replace("/login"); else { setAuthError("目前無法確認登入狀態，因此不會顯示老師管理操作。請重試或返回登入頁。"); setAuthChecked(true); } }); }} type="button">重試</button><Link className="ui-link ml-4 underline underline-offset-4" href="/login">前往登入</Link></main>;

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 py-10 sm:py-14">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin" className="ui-link text-sm underline underline-offset-4">← 返回管理端</Link>
          <p className="mt-5 text-sm font-medium text-[var(--pine)]">管理端・M03</p>
          <h1 className="ui-heading mt-1 text-3xl font-semibold">老師維護與管理</h1>
          <p className="mt-2 max-w-3xl text-sm text-[var(--grey)]">本頁僅開放目前後端契約支持的新增老師與角色指派操作。每項 API 仍由後端逐次驗證登入與權限；前端控制不構成授權邊界。</p>
        </div>
        <Link href="/" className="ui-link text-sm underline underline-offset-4">回到入口</Link>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="create-heading" className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
          <h2 id="create-heading" className="ui-heading text-xl font-semibold">新增老師</h2>
          <p className="mt-2 text-sm text-[var(--grey)]">帳號初始為「已邀請」，後端固定指派「老師」角色。邀請效期依後端回覆顯示；畫面不會取得邀請連結或密碼。</p>
          <form className="mt-5 space-y-4" noValidate onSubmit={submitCreate}>
            <Field id="teacher-name" label="姓名" error={fieldErrors.name}><input autoComplete="name" className={fieldClass} id="teacher-name" maxLength={100} name="name" required aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? "teacher-name-error" : undefined} /></Field>
            <Field id="teacher-account" label="帳號名稱（非登入識別）" error={fieldErrors.accountName}><input autoComplete="username" className={fieldClass} id="teacher-account" maxLength={32} name="accountName" required aria-invalid={Boolean(fieldErrors.accountName)} aria-describedby={fieldErrors.accountName ? "teacher-account-error" : undefined} /></Field>
            <Field id="teacher-email" label="Email（登入識別）" error={fieldErrors.email}><input autoComplete="email" className={fieldClass} id="teacher-email" maxLength={254} name="email" required type="email" aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "teacher-email-error" : undefined} /></Field>
            <Field id="teacher-phone" label="聯絡電話（選填，E.164 格式）" error={fieldErrors.phone}><input autoComplete="tel" className={fieldClass} id="teacher-phone" maxLength={16} name="phone" placeholder="+886912345678" type="tel" aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={fieldErrors.phone ? "teacher-phone-error" : undefined} /></Field>
            {createError ? <p role="alert" className="text-sm text-[var(--cinnabar)]">{createError}</p> : null}
            {createMessage ? <div role="status" className="rounded-md border border-[var(--line)] bg-white p-4 text-sm"><p className="font-medium text-[var(--pine)]">老師帳號已建立（已邀請）</p><p className="mt-1">{createMessage.name}・{createMessage.email}</p><p>角色：老師</p><p>邀請效期至：<time dateTime={createMessage.inviteExpiresAt}>{new Date(createMessage.inviteExpiresAt).toLocaleString("zh-TW")}</time></p><p className="mt-2 text-[var(--grey)]">帳號識別碼：<code>{createMessage.accountId}</code>（可用於下方角色指派；帳號清單 API 尚未提供）</p></div> : null}
            <button className="rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60" disabled={createPending} type="submit">{createPending ? "建立中…" : "建立並寄送邀請"}</button>
          </form>
        </section>

        <section aria-labelledby="roles-heading" className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
          <h2 id="roles-heading" className="ui-heading text-xl font-semibold">指派老師角色</h2>
          <p className="mt-2 text-sm text-[var(--grey)]">後端只提供以完整角色集合更新的操作，尚無老師清單／明細 API。為避免未知既有角色被完整集合覆寫，僅在本次建立教師且已知初始角色為「老師」後，提供該帳號的角色調整；既有帳號管理需待明細 API。</p>
          {createMessage ? <form className="mt-5 space-y-4" onSubmit={submitRoles}>
            <div><label htmlFor="teacher-account-id" className="mb-1 block text-sm font-medium">本次建立的老師帳號識別碼</label><input className={`${fieldClass} bg-[var(--paper)]`} id="teacher-account-id" name="accountId" readOnly required value={createMessage.accountId} /></div>
            <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">完整角色集合（目前已確認：老師）</legend>{roles.map((role) => <label key={role.code} className="flex items-center gap-2 text-sm"><input checked={roleCodes.includes(role.code)} onChange={(event) => setRoleCodes((current) => event.target.checked ? [...current, role.code] : current.filter((code) => code !== role.code))} type="checkbox" />{role.name}</label>)}</fieldset>
            {roleError ? <p role="alert" className="text-sm text-[var(--cinnabar)]">{roleError}</p> : null}
            {roleMessage ? <p role="status" className="text-sm text-[var(--pine)]">{roleMessage}</p> : null}
            <button className={buttonClass} disabled={rolePending} type="submit">{rolePending ? "更新中…" : "保存完整角色集合"}</button>
          </form> : <p className="mt-5 rounded-md border border-dashed border-[var(--line)] p-4 text-sm text-[var(--grey)]">完成新增老師後，才可調整該新帳號角色。既有老師角色請勿以未知狀態直接送出完整集合。</p>}
        </section>
      </div>

      <section className="mt-6 rounded-xl border border-dashed border-[var(--line)] bg-white p-6" aria-labelledby="unavailable-heading">
        <h2 id="unavailable-heading" className="ui-heading text-xl font-semibold">尚待後端 API 的管理功能</h2>
        <p className="mt-2 text-sm text-[var(--grey)]">依 M03 驗收規格，清單／搜尋／分頁排序、編輯、啟停用、重發邀請、管理者發起密碼重設、活動彙總報表及批次管理皆需要專屬服務端 API。目前前端契約未提供上述讀取或異動操作，本頁不以原型 seed 或瀏覽器狀態模擬成功結果。</p>
      </section>
      <aside className="mt-6 border-t border-[var(--line)] pt-5 text-sm text-[var(--grey)]"><p>使用者角色及資料由服務端判定。角色異動成功後需重新登入生效；後端不得指派停用角色，且會拒絕空集合、停用帳號角色異動、最後角色／最後有效系統管理者移除及自我升權。</p><p className="mt-2">邀請 Email 實際送達仍依後端 outbox 設定與寄送流程；建立回應不含邀請 Token 或密碼。此頁成功提示只代表 API 成功回覆，不單獨證明郵件送達。</p></aside>
    </main>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return <div><label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>{children}{error ? <p id={`${id}-error`} className="mt-1 text-sm text-[var(--cinnabar)]" role="alert">{error}</p> : null}</div>;
}
