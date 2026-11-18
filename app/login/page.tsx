"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { login } from "@/lib/api/auth";

export default function LoginPage() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    setPending(true);
    setErrorMessage("");

    try {
      await login({ email, password });
      form.reset();
      router.replace("/admin");
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setErrorMessage("Email 或密碼不正確，或帳號目前無法登入。");
      } else {
        setErrorMessage("登入服務暫時無法使用，請稍後重試。");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center px-6 py-12">
      <section className="mx-auto w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--card)] p-7 shadow-sm sm:p-9">
        <Link href="/" className="ui-link text-sm underline underline-offset-4">
          ← 返回入口
        </Link>
        <p className="mt-7 text-sm font-medium text-[var(--pine)]">管理端</p>
        <h1 className="ui-heading mt-2 text-3xl font-semibold">登入</h1>
        <p className="mt-3 text-sm text-[var(--grey)]">
          僅供已啟用的系統管理者與老師使用。學員請從學員端入口加入活動。
        </p>

        <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
              Email（登入識別）
            </label>
            <input
              autoComplete="username"
              className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5"
              id="email"
              maxLength={254}
              name="email"
              required
              type="email"
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-sm font-medium"
            >
              密碼（最低 8 碼）
            </label>
            <input
              autoComplete="current-password"
              className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5"
              id="password"
              name="password"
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
            {pending ? "登入中…" : "登入"}
          </button>
        </form>

        <aside className="mt-6 rounded-md border border-[var(--line)] bg-[var(--paper)] p-3 text-sm text-[var(--grey)]">
          <p className="font-medium text-[var(--text)]">忘記密碼？</p>
          <p className="mt-1">
            後端已提供密碼重設 API；線上寄送須先完成郵件服務設定，本頁目前未提供操作。請聯絡系統管理者。
          </p>
        </aside>
      </section>
    </main>
  );
}
