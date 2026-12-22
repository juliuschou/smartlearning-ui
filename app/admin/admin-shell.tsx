"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession, logout } from "@/lib/api/auth";

// 選單顯示以 READ 權限為準（頁面本身仍以後端 API 驗證為權威）。
const navigationItems = [
  { href: "/admin/activities", label: "教學活動管理", requiredPermission: "M06_READ" },
  { href: "/admin/question-sets", label: "題庫管理", requiredPermission: "M05_READ" },
  { href: "/admin/teachers", label: "老師維護與管理", requiredPermission: "M03_READ" },
  { href: "/admin/permissions", label: "角色與功能對應管理", requiredPermission: "M04_READ" },
  { href: "/admin/roles", label: "角色管理", requiredPermission: "M02_READ" },
  { href: "/admin", label: "個人資料與帳號安全", requiredPermission: null },
] as const;

function isCurrentRoute(pathname: string, href: string) {
  return href === "/admin"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

export default function AdminShell({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();
  const router = useRouter();
  const [permissionCodes, setPermissionCodes] = useState<string[] | null>(null);
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getLoginSession()
      .then((session) => {
        if (!cancelled) setPermissionCodes(session.permissionCodes);
      })
      .catch(() => {
        // 取不到快照時僅顯示不需權限的項目；頁面仍由後端驗證把關。
        if (!cancelled) setPermissionCodes([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleNavigationItems = navigationItems.filter(
    (item) =>
      item.requiredPermission === null ||
      (permissionCodes?.includes(item.requiredPermission) ?? false),
  );

  async function handleLogout() {
    if (logoutPending) return;
    setLogoutPending(true);
    setLogoutError("");
    try {
      await logout();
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

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="admin-brand" href="/admin">智學互動平台</Link>
        <nav aria-label="管理端主要導覽" className="admin-nav">
          {visibleNavigationItems.map((item) => {
            const current = isCurrentRoute(pathname, item.href);
            return <Link
              aria-current={current ? "page" : undefined}
              className={`admin-nav-link${current ? " is-current" : ""}`}
              href={item.href}
              key={item.href}
            >{item.label}</Link>;
          })}
          <span aria-disabled="true" className="admin-nav-link admin-nav-unavailable">
            系統設定與營運監控 <span className="admin-p1-tag">P1</span>
          </span>
        </nav>
        <div className="admin-sidebar-footer">
          <p className="admin-sidebar-identity">管理端</p>
          {logoutError ? <p className="admin-logout-error" role="alert">{logoutError}</p> : null}
          <button className="admin-logout-button" disabled={logoutPending} onClick={() => void handleLogout()} type="button">
            {logoutPending ? "登出中…" : "登出"}
          </button>
        </div>
      </aside>
      <div className="admin-content">
        <a className="admin-skip-link" href="#admin-main">跳至主要內容</a>
        <div id="admin-main" tabIndex={-1}>{children}</div>
      </div>
    </div>
  );
}
