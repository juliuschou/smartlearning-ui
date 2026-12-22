"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { resetPassword } from "@/lib/api/auth";

function ResetPasswordForm() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const tokenCaptureAttempted = useRef(false);
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (tokenCaptureAttempted.current) return;
    tokenCaptureAttempted.current = true;

    const resetToken = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    setToken(resetToken);

    // Fragments are not sent to the server; scrub them from browser history immediately.
    if (window.location.search || window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !token) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const newPassword = String(formData.get("password") ?? "");
    const confirmation = String(formData.get("confirmPassword") ?? "");
    if (newPassword.length < 8) {
      setErrorMessage("新密碼至少需要 8 個字元。");
      return;
    }
    if (newPassword !== confirmation) {
      setErrorMessage("兩次輸入的新密碼不一致，請重新確認。");
      return;
    }

    setPending(true);
    setErrorMessage("");
    try {
      await resetPassword({ token, newPassword });
      form.reset();
      setToken("");
      setCompleted(true);
    } catch {
      setErrorMessage("連結可能已失效或目前無法重設密碼，請重新提出重設要求。");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center px-6 py-12">
      <section className="mx-auto w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--card)] p-7 shadow-sm sm:p-9">
        <Link href="/login" className="ui-link text-sm underline underline-offset-4">
          ← 返回登入
        </Link>
        <p className="mt-7 text-sm font-medium text-[var(--pine)]">管理端帳號</p>
        <h1 className="ui-heading mt-2 text-3xl font-semibold">設定新密碼</h1>

        {token === null ? (
          <p className="mt-7 text-sm text-[var(--grey)]" role="status">
            正在檢查重設連結…
          </p>
        ) : completed ? (
          <div className="mt-7 space-y-4" role="status" aria-live="polite">
            <p className="text-sm text-[var(--text)]">密碼已更新，請使用新密碼重新登入。</p>
            <button
              className="w-full rounded-md bg-[var(--ink)] px-4 py-2.5 font-medium text-white transition-colors hover:bg-[var(--ink-deep)]"
              onClick={() => router.replace("/login")}
              type="button"
            >
              前往登入
            </button>
          </div>
        ) : !token ? (
          <div className="mt-7 space-y-4">
            <p className="text-sm text-[var(--grey)]" role="status">
              重設連結無效或缺少必要資訊，請重新提出密碼重設要求。
            </p>
            <Link href="/forgot-password" className="ui-link underline underline-offset-4">
              重新提出要求
            </Link>
          </div>
        ) : (
          <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
            <p className="text-sm text-[var(--grey)]">請設定至少 8 個字元的新密碼。</p>
            <div>
              <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium">
                新密碼（至少 8 碼）
              </label>
              <input
                autoComplete="new-password"
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5"
                id="new-password"
                minLength={8}
                name="password"
                required
                type="password"
              />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-medium">
                確認新密碼
              </label>
              <input
                autoComplete="new-password"
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5"
                id="confirm-password"
                minLength={8}
                name="confirmPassword"
                required
                type="password"
              />
            </div>
            {errorMessage ? (
              <p aria-live="assertive" className="text-sm text-[var(--cinnabar)]" role="alert">
                {errorMessage}
              </p>
            ) : null}
            <button
              className="w-full rounded-md bg-[var(--ink)] px-4 py-2.5 font-medium text-white transition-colors hover:bg-[var(--ink-deep)] disabled:cursor-wait disabled:opacity-60"
              disabled={pending}
              type="submit"
            >
              {pending ? "更新中…" : "更新密碼"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center px-6 py-12">
          <p role="status">載入重設表單…</p>
        </main>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
