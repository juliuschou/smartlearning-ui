"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiRequestError } from "@/lib/api/client";
import {
  changeOwnPassword,
  getLoginSession,
  getOwnProfile,
  logout as logoutRequest,
  updateOwnProfile,
  type OwnProfile,
} from "@/lib/api/auth";

const fieldClassName =
  "w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5";

export default function AdminPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [profilePending, setProfilePending] = useState(false);
  const [passwordPending, setPasswordPending] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [passwordChanged, setPasswordChanged] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      await getLoginSession();
      const ownProfile = await getOwnProfile();
      setLoadError("");
      setProfile(ownProfile);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        router.replace("/login");
        return;
      }
      setLoadError("目前無法確認登入狀態或讀取本人資料，請稍後重試。");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(loadProfile);
  }, [loadProfile]);

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profilePending || !profile) return;
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const phoneValue = String(formData.get("phone") ?? "").trim();
    setProfilePending(true);
    setProfileMessage("");
    try {
      const updated = await updateOwnProfile({ name, phone: phoneValue || null });
      setProfile(updated);
      setProfileMessage("本人資料已更新。");
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        router.replace("/login");
      } else {
        setProfileMessage("資料未能更新，請確認姓名與電話格式後重試。");
      }
    } finally {
      setProfilePending(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordPending) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const currentPassword = String(formData.get("currentPassword") ?? "");
    const newPassword = String(formData.get("newPassword") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setPasswordMessage("新密碼與確認密碼不一致。");
      return;
    }
    if ([...newPassword].length < 8) {
      setPasswordMessage("新密碼至少需要 8 個字元。");
      return;
    }

    setPasswordPending(true);
    setPasswordMessage("");
    try {
      await changeOwnPassword({ currentPassword, newPassword });
      form.reset();
      setPasswordChanged(true);
      setPasswordMessage("密碼已更新，所有登入 Session 已撤銷。請重新登入。");
    } catch (error) {
      if (
        error instanceof ApiRequestError &&
        error.code === "AUTHENTICATION_REQUIRED"
      ) {
        router.replace("/login");
      } else {
        setPasswordMessage(
          error instanceof ApiRequestError &&
            error.code === "CURRENT_PASSWORD_INVALID"
            ? "目前密碼不正確；原密碼仍有效，請重新輸入。"
            : "密碼未能更新，請檢查新密碼政策或稍後重試。",
        );
      }
    } finally {
      setPasswordPending(false);
    }
  }

  async function logout() {
    if (logoutPending) return;
    setLogoutPending(true);
    setLogoutError("");
    try {
      await logoutRequest();
      router.replace("/login");
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        router.replace("/login");
      } else {
        setLogoutError("登出服務暫時無法確認，請重新登入；若仍遇到問題，請聯絡系統管理者。");
      }
    } finally {
      setLogoutPending(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-5xl items-center px-6 py-12">
        <p aria-live="polite">正在確認登入狀態…</p>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="mx-auto flex min-h-screen max-w-5xl items-center px-6 py-12">
        <section className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] p-7">
          <p className="text-[var(--cinnabar)]" role="alert">{loadError}</p>
          <button
            className="mt-4 rounded-md bg-[var(--ink)] px-4 py-2 text-white"
            onClick={() => {
              setLoading(true);
              void loadProfile();
            }}
            type="button"
          >
            重試
          </button>
          <Link className="ui-link ml-4 underline underline-offset-4" href="/login">
            前往登入
          </Link>
        </section>
      </main>
    );
  }

  if (passwordChanged) {
    return (
      <main className="mx-auto flex min-h-screen max-w-5xl items-center px-6 py-12">
        <section className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] p-7">
          <p aria-live="polite" className="text-[var(--pine)]">{passwordMessage}</p>
          <button
            className="mt-5 rounded-md bg-[var(--ink)] px-4 py-2 text-white"
            onClick={() => router.replace("/login")}
            type="button"
          >
            前往重新登入
          </button>
        </section>
      </main>
    );
  }

  if (!profile) return null;

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 py-10 sm:py-14">
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/" className="ui-link text-sm underline underline-offset-4">
            ← 返回入口
          </Link>
          <p className="mt-5 text-sm font-medium text-[var(--pine)]">管理端</p>
          <h1 className="ui-heading mt-1 text-3xl font-semibold">本人帳號</h1>
          <p className="mt-2 text-sm text-[var(--grey)]">
            每項受保護操作仍由後端驗證登入狀態與本人權限。
          </p>
          <div className="mt-3 flex flex-wrap gap-4">
            <Link href="/admin/roles" className="ui-link text-sm underline underline-offset-4">
              前往角色管理
            </Link>
            <Link href="/admin/teachers" className="ui-link text-sm underline underline-offset-4">
              老師維護與管理
            </Link>
          </div>
        </div>
        <button
          className="rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:border-[var(--ink)] disabled:opacity-60"
          disabled={logoutPending}
          onClick={() => void logout()}
          type="button"
        >
          {logoutPending ? "登出中…" : "登出"}
        </button>
      </header>

      {logoutError ? <p className="mb-5 text-sm text-[var(--cinnabar)]" role="alert">{logoutError}</p> : null}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
          <h2 className="ui-heading text-xl font-semibold">個人資料</h2>
          <form className="mt-5 space-y-4" onSubmit={updateProfile}>
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor="profile-email">Email（登入識別）</label>
              <input className={`${fieldClassName} bg-[var(--paper)] text-[var(--grey)]`} id="profile-email" readOnly value={profile.email} />
              <p className="mt-1 text-xs text-[var(--grey)]">Email 變更需要重新驗證；郵件服務尚未核定，目前不可在線上變更。</p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor="profile-name">姓名</label>
              <input className={fieldClassName} id="profile-name" maxLength={100} name="name" required defaultValue={profile.name} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor="profile-phone">聯絡電話</label>
              <input className={fieldClassName} id="profile-phone" maxLength={15} name="phone" placeholder="+886912345678" defaultValue={profile.phone ?? ""} />
              <p className="mt-1 text-xs text-[var(--grey)]">請使用含國碼格式，例如 +886912345678。</p>
            </div>
            {profileMessage ? <p aria-live="polite" className="text-sm text-[var(--grey)]">{profileMessage}</p> : null}
            <button className="rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60" disabled={profilePending} type="submit">
              {profilePending ? "儲存中…" : "儲存資料"}
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
          <h2 className="ui-heading text-xl font-semibold">修改密碼</h2>
          <p className="mt-2 text-sm text-[var(--grey)]">成功後會撤銷此帳號所有登入 Session，需使用新密碼重新登入。</p>
          <form className="mt-5 space-y-4" onSubmit={changePassword}>
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor="current-password">目前密碼</label>
              <input autoComplete="current-password" className={fieldClassName} id="current-password" name="currentPassword" required type="password" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor="new-password">新密碼（至少 8 碼）</label>
              <input autoComplete="new-password" className={fieldClassName} id="new-password" minLength={8} name="newPassword" required type="password" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor="confirm-password">確認新密碼</label>
              <input autoComplete="new-password" className={fieldClassName} id="confirm-password" minLength={8} name="confirmPassword" required type="password" />
            </div>
            {passwordMessage ? <p aria-live="polite" className="text-sm text-[var(--grey)]" role="status">{passwordMessage}</p> : null}
            <button className="rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60" disabled={passwordPending} type="submit">
              {passwordPending ? "更新中…" : "更新密碼"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
