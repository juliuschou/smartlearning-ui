"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { activateTeacherInvitation } from "@/lib/api/auth";
import { ApiRequestError } from "@/lib/api/client";

function activationErrorMessage(error: unknown): string {
  const status = error instanceof ApiRequestError ? error.status : undefined;
  switch (status) {
    case 400:
      return "無法使用此邀請連結或密碼不符合規則。請確認密碼，或聯絡管理員取得新連結。";
    case 403:
      return "無法驗證這次請求，請再試一次。";
    case 503:
      return "啟用服務暫時無法使用，請稍後再試。";
    default:
      return "無法確認啟用結果。請先嘗試登入，若無法登入再回此頁重試。";
  }
}

export default function InvitePage() {
  const [token, setToken] = useState<string | null>(null);
  const captured = useRef(false);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (captured.current) return;
    captured.current = true;
    const tokens = new URLSearchParams(window.location.hash.slice(1)).getAll("token");
    if (window.location.hash || window.location.search) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
    const invitationToken = tokens[0] ?? "";
    setToken(tokens.length === 1 && /^[A-Za-z0-9_-]{40,64}$/.test(invitationToken) ? invitationToken : "");
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || submitting.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const newPassword = String(data.get("password") ?? "");
    if ([...newPassword].length < 8 || new TextEncoder().encode(newPassword).length > 1024) {
      setErrorMessage("新密碼至少需要 8 個字元，且不得超過 1024 UTF-8 bytes。");
      return;
    }
    if (newPassword !== data.get("confirmPassword")) {
      setErrorMessage("兩次輸入的新密碼不一致，請重新確認。");
      return;
    }

    submitting.current = true;
    setPending(true);
    setErrorMessage("");
    try {
      await activateTeacherInvitation({ token, newPassword });
      form.reset();
      setToken("");
      setCompleted(true);
    } catch (error) {
      setErrorMessage(activationErrorMessage(error));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center px-6 py-12">
      <section className="mx-auto w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--card)] p-7 shadow-sm sm:p-9">
        <h1 className="ui-heading text-3xl font-semibold">啟用老師帳號</h1>
        {token === null ? (
          <p className="mt-7 text-sm text-[var(--grey)]" role="status">正在檢查邀請連結…</p>
        ) : completed ? (
          <p className="mt-7 text-sm" role="status">老師帳號已啟用，請使用新密碼登入。</p>
        ) : !token ? (
          <p className="mt-7 text-sm" role="status">邀請連結無效或缺少必要資訊，請從原始邀請連結重新開啟，或聯絡管理員。</p>
        ) : (
          <form className="mt-7 space-y-5" method="post" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium">新密碼（至少 8 個字元）</label>
              <input autoComplete="new-password" className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5" id="new-password" name="password" required type="password" />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-medium">確認新密碼</label>
              <input autoComplete="new-password" className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5" id="confirm-password" name="confirmPassword" required type="password" />
            </div>
            {errorMessage && <p className="text-sm text-[var(--cinnabar)]" role="alert">{errorMessage}</p>}
            <button className="w-full rounded-md bg-[var(--ink)] px-4 py-2.5 font-medium text-white hover:bg-[var(--ink-deep)] disabled:opacity-60" disabled={pending} type="submit">
              {pending ? "啟用中…" : "啟用帳號"}
            </button>
          </form>
        )}
        <Link href="/login" className="ui-link mt-5 inline-block text-sm underline underline-offset-4">前往登入</Link>
      </section>
    </main>
  );
}
