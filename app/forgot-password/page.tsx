"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { requestPasswordReset } from "@/lib/api/auth";

export default function ForgotPasswordPage() {
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "").trim();
    setPending(true);
    setErrorMessage("");

    try {
      await requestPasswordReset({ email });
      form.reset();
      setSubmitted(true);
    } catch {
      setErrorMessage("目前無法處理重設要求，請稍後重試。");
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
        <h1 className="ui-heading mt-2 text-3xl font-semibold">忘記密碼</h1>
        <p className="mt-3 text-sm text-[var(--grey)]">
          輸入帳號 Email。若此帳號可使用密碼重設，系統將寄送後續說明。
        </p>

        {submitted ? (
          <div className="mt-7 space-y-4" role="status" aria-live="polite">
            <p className="text-sm text-[var(--text)]">
              如果此 Email 可用，您將收到密碼重設說明。若未收到，請稍後再試。
            </p>
            <Link href="/login" className="ui-link inline-block underline underline-offset-4">
              返回登入
            </Link>
          </div>
        ) : (
          <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="reset-email" className="mb-1.5 block text-sm font-medium">
                Email
              </label>
              <input
                autoComplete="email"
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5"
                id="reset-email"
                maxLength={254}
                name="email"
                required
                type="email"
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
              {pending ? "送出中…" : "送出重設要求"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
