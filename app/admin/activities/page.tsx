"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import {
  listQuestionSets,
  type QuestionSetListResponse,
  type QuestionSetSummary,
} from "@/lib/api/question-sets";
import {
  createActivity,
  createJoinInformation,
  endActivity,
  getActivity,
  listActivities,
  revokeJoinInformation,
  startActivity,
  unlockAndRebuildGrouping,
  updateActivitySettings,
  confirmGrouping,
  type Activity,
  type ActivityDetail,
  type ActivityListResponse,
  type ActivityStatus,
  type GroupingMode,
  type LeaderboardMode,
  type RebuildGroupingRequest,
  type UpdateActivitySettingsRequest,
} from "@/lib/api/activities";

const fieldClass = "w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5";
const buttonClass = "rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:border-[var(--ink)] disabled:cursor-wait disabled:opacity-60";
const primaryButtonClass = "rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50";
const dangerButtonClass = "rounded-md border border-[var(--cinnabar)] px-4 py-2 text-sm font-medium text-[var(--cinnabar)] hover:text-white disabled:cursor-wait disabled:opacity-60";

const PER_PAGE = 20;
const PER_PAGE_MAX = 100;

export const STATUS_LABELS: Record<ActivityStatus, string> = {
  NOT_STARTED: "尚未開始",
  IN_PROGRESS: "進行中",
  ENDED: "已結束（歷史活動）",
};

const GROUPING_MODE_LABELS: Record<GroupingMode, string> = {
  INDIVIDUAL: "INDIVIDUAL（不分組，預設）",
  TEAM: "TEAM（分組）",
};

const LEADERBOARD_MODE_LABELS: Record<LeaderboardMode, string> = {
  NONE: "NONE（不啟用，預設）",
  INDIVIDUAL: "INDIVIDUAL（個人排行榜，僅不分組）",
  TEAM: "TEAM（隊伍排行榜，僅分組）",
};

/** D04 相容組合：INDIVIDUAL 只配 NONE／INDIVIDUAL；TEAM 只配 NONE／TEAM。 */
export function isCompatibleMode(groupingMode: GroupingMode, leaderboardMode: LeaderboardMode): boolean {
  return groupingMode === "INDIVIDUAL"
    ? leaderboardMode === "NONE" || leaderboardMode === "INDIVIDUAL"
    : leaderboardMode === "NONE" || leaderboardMode === "TEAM";
}

type StatusFilter = "ALL" | ActivityStatus;

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `act-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

function loadErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "登入狀態已失效，請重新登入。";
    if (error.status === 403) return "目前帳號沒有查詢活動的權限。";
    if (error.status === 503) return "活動服務暫時無法查詢，請稍後重試。";
  }
  return "目前無法讀取活動清單，請稍後重試。";
}

function mutationErrorMessage(error: unknown, operation: string) {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "登入狀態已失效，請重新登入；本次變更未確認成功。";
    if (error.status === 403) return "目前帳號沒有執行此操作的權限，或非該活動主持者。";
    if (error.status === 404) return "活動不存在或不屬於目前帳號，請重新載入清單。";
    if (error.status === 409) {
      const code = error.code ?? "";
      // 後端現行錯誤碼為 M06_*；其餘為舊版別名，保留相容。
      if (code === "M06_IDEMPOTENCY_KEY_CONFLICT") return "相同識別碼已用於不同的活動請求；請重新整理後再試。";
      if (code === "INCOMPATIBLE_MODE" || code === "M06_MODE_COMBINATION_INVALID") return "模式組合不支援：INDIVIDUAL 只能配 NONE／INDIVIDUAL；TEAM 只能配 NONE／TEAM。活動原有設定保持不變。";
      if (code === "M06_ACTIVITY_STATE_CONFLICT" || code === "MODE_LOCKED" || code === "GROUPING_LOCKED" || code === "ACTIVITY_NOT_EDITABLE") return "活動目前狀態不允許此異動：已結束、分組已確認，或首道計分題已開放後不得解鎖、重建或變更模式；活動原有資料保持不變。";
      if (code === "JOIN_INFORMATION_CONFLICT") return "加入資訊異動衝突，請重新整理後再試。";
      return "活動目前狀態不允許此操作；沒有執行任何部分變更。";
    }
    if (error.status === 400 || error.status === 422) {
      const code = error.code ?? "";
      if (code === "M06_TEAM_NAMES_INVALID") return "隊伍設定不正確：TEAM 模式需 2 至 10 個不重複且非空白的隊名；整筆未保存。";
      if (code === "M06_MODE_COMBINATION_INVALID") return "模式組合不支援：INDIVIDUAL 只能配 NONE／INDIVIDUAL；TEAM 只能配 NONE／TEAM。活動原有設定保持不變。";
      return "提交內容不符合欄位或契約規則，整筆未保存；請修正後再試。";
    }
    if (error.status === 503) return "活動服務暫時無法完成操作；未確認成功，請稍後重試。";
  }
  return `${operation}失敗，請確認資料或稍後重試。`;
}

export default function ActivitiesPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [canWrite, setCanWrite] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<ActivityListResponse | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [rowPending, setRowPending] = useState("");
  const [rowMessage, setRowMessage] = useState("");
  const [rowError, setRowError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [questionSets, setQuestionSets] = useState<QuestionSetSummary[]>([]);
  const [questionSetsError, setQuestionSetsError] = useState("");
  const [nameError, setNameError] = useState("");
  const [setPending, setSetPending] = useState(false);
  const [editorMessage, setEditorMessage] = useState("");
  const [editorError, setEditorError] = useState("");

  const [selected, setSelected] = useState<ActivityDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [settingsPending, setSettingsPending] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsMessage, setSettingsMessage] = useState("");
  const [groupingError, setGroupingError] = useState("");
  const [joinPending, setJoinPending] = useState("");
  /** 表單目前選取的 grouping_mode；切換到 TEAM 時需即時顯示隊名欄位。 */
  const [formGroupingMode, setFormGroupingMode] = useState<GroupingMode>("INDIVIDUAL");
  const detailRequestId = useRef(0);

  const loadList = useCallback(async (nextPage: number, nextFilter: StatusFilter) => {
    setListLoading(true);
    setListError("");
    try {
      const result = await listActivities({
        page: nextPage,
        limit: PER_PAGE,
        ...(nextFilter === "ALL" ? {} : { status: nextFilter }),
      });
      setList(result);
      setPage(nextPage);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setListError(loadErrorMessage(error));
    } finally {
      setListLoading(false);
    }
  }, [router]);

  const loadDetail = useCallback(async (activityId: string) => {
    const requestId = ++detailRequestId.current;
    setDetailLoading(true);
    setSettingsError("");
    setSettingsMessage("");
    setGroupingError("");
    try {
      const detail = await getActivity(activityId);
      if (requestId !== detailRequestId.current) return;
      setSelected(detail);
      setFormGroupingMode(detail.groupingMode);
    } catch (error) {
      if (requestId !== detailRequestId.current) return;
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setSettingsError(mutationErrorMessage(error, "載入活動明細"));
    } finally {
      if (requestId === detailRequestId.current) setDetailLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let alive = true;
    void getLoginSession().then((session) => {
      if (!alive) return;
      const writable = session.permissionCodes.includes("M06_WRITE");
      setCanWrite(writable);
      setAuthChecked(true);
      void loadList(1, "ALL");
    }).catch((error: unknown) => {
      if (!alive) return;
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else {
        setListError("目前無法確認登入狀態，因此不會顯示活動操作。請重試或返回登入頁。");
        setAuthChecked(true);
      }
    });
    return () => { alive = false; };
  }, [loadList, router]);

  /** 建立活動前載入本人題庫（僅供選用；清單即為後端授權範圍）。 */
  async function openCreate() {
    setCreateOpen((current) => {
      if (current) return current;
      void (async () => {
        setQuestionSetsError("");
        try {
          const result: QuestionSetListResponse = await listQuestionSets({ page: 1, limit: PER_PAGE_MAX, sortBy: "name", sortDirection: "asc" });
          setQuestionSets(result.items.filter((item) => !item.isDeleted));
          if (result.totalItems > result.limit + (result.page - 1) * result.limit) {
            setQuestionSetsError("題庫清單超過一頁，僅列出前 100 筆；選項可能不完整。");
          }
        } catch (error) {
          if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
          else setQuestionSetsError(mutationErrorMessage(error, "載入題庫清單"));
        }
      })();
      return true;
    });
    setEditorMessage("");
    setEditorError("");
    setNameError("");
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (setPending) return;
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    const activityDate = String(data.get("activityDate") ?? "").trim();
    const organizer = String(data.get("organizer") ?? "").trim();
    const questionSetId = String(data.get("questionSetId") ?? "");
    if (!title) {
      setNameError("活動名稱必填，去除前後空白後不得為空。");
      return;
    }
    if (!questionSetId) {
      setEditorError("請選擇一個本人題庫；建立活動時即以交易保存該題庫的題目快照（未選題庫前不會送出請求）。");
      return;
    }
    setNameError("");
    setEditorError("");
    setSetPending(true);
    try {
      const created = await createActivity({
        title,
        ...(activityDate ? { activityDate } : {}),
        ...(organizer ? { organizer } : {}),
        questionSetId,
      }, generateIdempotencyKey());
      setCreateOpen(false);
      setEditorMessage(`已建立活動「${created.title}」，並保存題目快照（SESSION_QUESTION）；模式預設 ${created.groupingMode} + ${created.leaderboardMode}，如需調整請開啟活動設定。`);
      await loadList(1, statusFilter);
      await loadDetail(created.activityId);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setEditorError(mutationErrorMessage(error, "建立活動"));
    } finally {
      setSetPending(false);
    }
  }

  async function performRowAction(activity: Activity, action: "start" | "end") {
    if (rowPending) return;
    if (action === "end" && !window.confirm(`結束活動「${activity.title}」？\n結束後不可恢復；加入與互動即停止，結果保留（歷史活動）。重複結束視為冪等成功。`)) return;
    setRowPending(`${activity.activityId}:${action}`);
    setRowMessage("");
    setRowError("");
    try {
      const updated = action === "start" ? await startActivity(activity.activityId) : await endActivity(activity.activityId);
      setRowMessage(action === "start" ? `活動已開始：${updated.title}` : `活動已結束（不可恢復；重複結束為冪等成功）：${updated.title}`);
      await loadList(page, statusFilter);
      if (selected?.activityId === activity.activityId) await loadDetail(selected.activityId);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setRowError(mutationErrorMessage(error, action === "start" ? "開始活動" : "結束活動"));
    } finally {
      setRowPending("");
    }
  }

  async function submitSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || settingsPending) return;
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    const organizer = String(data.get("organizer") ?? "").trim();
    const groupingMode = String(data.get("groupingMode") ?? selected.groupingMode) as GroupingMode;
    const leaderboardMode = String(data.get("leaderboardMode") ?? selected.leaderboardMode) as LeaderboardMode;
    if (!title) {
      setSettingsError("活動名稱必填，去除前後空白後不得為空。");
      return;
    }
    if (!isCompatibleMode(groupingMode, leaderboardMode)) {
      setSettingsError("模式組合不支援：INDIVIDUAL 只能配 NONE／INDIVIDUAL；TEAM 只能配 NONE／TEAM。活動原有設定保持不變。");
      return;
    }
    const teamNames = String(data.get("teamNames") ?? "")
      .split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const teamNamesChanged = teamNames.length > 0 && (
      teamNames.length !== selected.teamNames.length ||
      teamNames.some((name, index) => name !== selected.teamNames[index])
    );
    if (groupingMode === "TEAM" && teamNames.length === 0) {
      setSettingsError("切換為 TEAM 分組時必須提供 2 至 10 個不重複的隊名；本次未保存。");
      return;
    }
    if (groupingMode === "TEAM" && selected.groupingLocked && selected.teamCount > 0 && teamNamesChanged) {
      setSettingsError("TEAM 分組已確認：變更前請使用「解鎖／重建分組」流程；本次未保存。");
      return;
    }
    setSettingsError("");
    setSettingsMessage("");
    setSettingsPending(true);
    try {
      const body: UpdateActivitySettingsRequest = {
        title,
        organizer: organizer || null,
        ...(groupingMode !== selected.groupingMode ? { groupingMode } : {}),
        ...(leaderboardMode !== selected.leaderboardMode ? { leaderboardMode } : {}),
        // 後端以 teamNames 為隊伍組成的唯一來源；只在實際變更時送出。
        ...(groupingMode === "TEAM" && teamNamesChanged ? { teamNames } : {}),
      };
      const updated = await updateActivitySettings(selected.activityId, body);
      setSelected(updated);
      setFormGroupingMode(updated.groupingMode);
      setSettingsMessage(`活動設定已保存。模式：${updated.groupingMode} + ${updated.leaderboardMode}${updated.modeLocked ? "（已鎖定至活動結束；不得解鎖／重建）" : ""}。個人／團隊排行榜仍須由老師依 M07 規則公布後才對學員顯示。`);
      await loadList(page, statusFilter);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setSettingsError(mutationErrorMessage(error, "保存活動設定"));
    } finally {
      setSettingsPending(false);
    }
  }

  async function confirmGroupingAction() {
    if (!selected || settingsPending) return;
    if (!window.confirm("確認分組？\n確認後即鎖定隊伍安排及 grouping_mode／leaderboard_mode；首道計分題開放前，僅可經明確解鎖／重建流程調整。")) return;
    setGroupingError("");
    setSettingsPending(true);
    try {
      const updated = await confirmGrouping(selected.activityId);
      setSelected(updated);
      setFormGroupingMode(updated.groupingMode);
      setSettingsMessage("已確認分組：隊伍安排與模式即時鎖定。首道計分題開放後不得解鎖／重建，需另開活動才能變更。");
      await loadList(page, statusFilter);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setGroupingError(mutationErrorMessage(error, "確認分組"));
    } finally {
      setSettingsPending(false);
    }
  }

  async function unlockRebuildAction() {
    if (!selected || settingsPending) return;
    if (!window.confirm("解鎖並重建分組？\n將原子解除原分組鎖定；既有題目資格快照與已結算分數不受影響。新安排重新進入已確認鎖定狀態。")) return;
    setGroupingError("");
    setSettingsPending(true);
    const body: RebuildGroupingRequest = {};
    try {
      const updated = await unlockAndRebuildGrouping(selected.activityId, body);
      setSelected(updated);
      setFormGroupingMode(updated.groupingMode);
      setSettingsMessage("已解鎖並重建分組；請確認新的隊伍安排。首道計分題開放前可用此流程調整，開放後不得解鎖／重建。");
      await loadList(page, statusFilter);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setGroupingError(mutationErrorMessage(error, "解鎖／重建分組"));
    } finally {
      setSettingsPending(false);
    }
  }

  async function joinInformationAction(activityId: string, action: "create" | "rotate" | "revoke") {
    if (joinPending) return;
    // create 在後端同樣會作廢既有的一組，因此只要已有加入資訊就必須先確認。
    if (!window.confirm(action === "create"
      ? "產生加入資訊？"
      : action === "rotate"
        ? "輪替加入資訊？確認後舊 Game PIN／QR Code／活動連結整組一併失效，不可分別撤銷。"
        : "撤銷加入資訊？確認後整組加入資訊失效且無法復原。")) return;
    setJoinPending(`${activityId}:${action}`);
    setRowMessage("");
    setRowError("");
    try {
      if (action === "revoke") {
        await revokeJoinInformation(activityId);
        setRowMessage("已撤銷加入資訊；整組 PIN／QR Code／活動連結失效。");
        await loadDetail(activityId);
      } else {
        const info = await createJoinInformation(activityId, generateIdempotencyKey());
        setRowMessage(action === "rotate"
          ? `已輪替加入資訊（第 ${info.generation} 組）：Game PIN ${info.gamePin}；舊 PIN／QR Code／活動連結一併失效。`
          : `已產生加入資訊（第 ${info.generation} 組）：Game PIN ${info.gamePin}。`);
        await loadDetail(activityId);
      }
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setRowError(mutationErrorMessage(error, "管理加入資訊"));
    } finally {
      setJoinPending("");
    }
  }

  const groupingSelectable = Boolean(selected && canWrite && !selected.modeLocked);

  if (!authChecked) return <main className="mx-auto max-w-6xl px-6 py-12"><p aria-live="polite">正在確認登入狀態…</p></main>;

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-10 sm:py-14">
      <header className="mb-8">
        <p className="text-sm font-medium text-[var(--pine)]">TEACHER 視角・M06</p>
        <h1 className="ui-heading mt-1 text-3xl font-semibold">教學活動管理</h1>
        <p className="mt-2 max-w-3xl text-sm text-[var(--grey)]">建立、設定、查詢及結束自己的教學活動。老師僅能查詢及維護自己主持的活動；模式相容性（INDIVIDUAL 配 NONE／INDIVIDUAL、TEAM 配 NONE／TEAM）、題目快照不可變與併發均由後端逐次驗證。</p>
      </header>

      <section aria-labelledby="list-heading" className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="list-heading" className="ui-heading text-xl font-semibold">我的活動</h2>
          <button className={primaryButtonClass} disabled={!canWrite} onClick={() => void openCreate()} title={canWrite ? undefined : "需要 M06_WRITE 權限"} type="button">建立教學活動</button>
        </div>

        <div aria-label="活動狀態篩選" className="mt-5 flex flex-wrap gap-2" role="group">
          {(["ALL", "NOT_STARTED", "IN_PROGRESS", "ENDED"] as const).map((filter) => {
            const label = filter === "ALL" ? "全部" : STATUS_LABELS[filter];
            return <button
              aria-pressed={statusFilter === filter}
              className={buttonClass}
              key={filter}
              onClick={() => { setStatusFilter(filter); void loadList(1, filter); }}
              type="button"
            >{label}</button>;
          })}
        </div>

        {listError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{listError}</p> : null}
        {rowMessage ? <p className="mt-4 text-sm text-[var(--pine)]" role="status">{rowMessage}</p> : null}
        {rowError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{rowError}</p> : null}

        <table aria-label="活動清單" className="mt-4 w-full min-w-[760px] border-collapse text-left text-sm">
          <thead><tr className="border-b border-[var(--line)] text-[var(--grey)]">
            <th className="px-3 py-3 font-medium">名稱</th><th className="px-3 py-3 font-medium">狀態</th><th className="px-3 py-3 font-medium">模式</th><th className="px-3 py-3 font-medium">日期／主辦單位</th><th className="px-3 py-3 font-medium">操作</th>
          </tr></thead>
          <tbody>
            {list?.items.map((item) => <tr className="border-b border-[var(--line)] last:border-0" key={item.activityId}>
              <td className="px-3 py-3">{item.title}</td>
              <td className="whitespace-nowrap px-3 py-3">{STATUS_LABELS[item.status]}</td>
              <td className="whitespace-nowrap px-3 py-3 text-xs text-[var(--grey)]">
                {item.groupingMode} + {item.leaderboardMode}
                {item.modeLocked ? <span className="ml-1 rounded border border-[var(--line)] px-2 py-0.5">模式已鎖定</span> : null}
              </td>
              <td className="px-3 py-3 text-xs text-[var(--grey)]">{item.activityDate ?? "—"}／{item.organizer ?? "—"}</td>
              <td className="px-3 py-3"><div className="flex flex-wrap gap-1">
                <button className={buttonClass} disabled={detailLoading} onClick={() => void loadDetail(item.activityId)} type="button">活動設定</button>
                {canWrite && item.status !== "ENDED" ? <>
                  <button className={primaryButtonClass} disabled={Boolean(rowPending)} onClick={() => void performRowAction(item, "start")} title={item.status === "IN_PROGRESS" ? "已開始；重複開始會由後端驗證" : undefined} type="button">開始活動</button>
                  <button className={dangerButtonClass} disabled={Boolean(rowPending)} onClick={() => void performRowAction(item, "end")} type="button">結束活動</button>
                  <button className={buttonClass} disabled={Boolean(rowPending) || joinPending !== ""} onClick={() => void joinInformationAction(item.activityId, item.hasJoinInformation ? "rotate" : "create")} type="button">{item.hasJoinInformation ? "輪替加入資訊" : "產生加入資訊"}</button>
                </> : null}
              </div></td>
            </tr>)}
            {!listLoading && list?.items.length === 0 ? <tr><td className="px-3 py-8 text-center text-[var(--grey)]" colSpan={5}>沒有符合條件的活動。已結束活動不可恢復，加入資訊亦已失效。</td></tr> : null}
            {listLoading && !list ? <tr><td className="px-3 py-8 text-center text-[var(--grey)]" colSpan={5}>正在載入活動清單…</td></tr> : null}
          </tbody>
        </table>
        {detailLoading ? <p aria-live="polite" className="mt-3">正在載入活動明細…</p> : null}
        {list ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>共 {list.totalItems} 筆｜第 {list.page}／{Math.max(list.totalPages, 1)} 頁（預設建立時間新到舊；每頁 {PER_PAGE} 筆，上限 {PER_PAGE_MAX}）</span>
          <div className="flex gap-2">
            <button className={buttonClass} disabled={listLoading || list.page <= 1} onClick={() => void loadList(Math.max(list.page - 1, 1), statusFilter)} type="button">上一頁</button>
            <button className={buttonClass} disabled={listLoading || !list.hasNextPage} onClick={() => void loadList(list.page + 1, statusFilter)} type="button">下一頁</button>
          </div>
        </div> : null}
      </section>

      {selected ? <section aria-labelledby="detail-heading" className="mt-6 rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
        <h2 id="detail-heading" className="ui-heading text-xl font-semibold">活動設定：{selected.title}</h2>
        <p className="mt-1 text-sm text-[var(--grey)]">
          狀態：{STATUS_LABELS[selected.status]}｜{selected.questionCount} 題（已保存快照）｜grouping_mode <code>{selected.groupingMode}</code>｜leaderboard_mode <code>{selected.leaderboardMode}</code>
          {selected.groupingLocked ? "｜分組已確認" : ""}
          {selected.modeLocked ? "｜模式已鎖定至活動結束" : ""}
        </p>

        {editorMessage ? <p className="mt-4 text-sm text-[var(--pine)]" role="status">{editorMessage}</p> : null}
        {editorError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{editorError}</p> : null}

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <form aria-label="活動基本資料與模式" className="space-y-3 rounded-lg border border-[var(--line)] bg-white p-4" key={selected.activityId} noValidate onSubmit={submitSettings}>
            <h3 className="font-medium">基本資料與模式</h3>
            <Field error={nameError} htmlFor="act-title" label="活動名稱（必填）"><input className={fieldClass} defaultValue={selected.title} id="act-title" name="title" /></Field>
            <Field htmlFor="act-organizer" label="主辦單位（選填；留空清除）"><input className={fieldClass} defaultValue={selected.organizer ?? ""} id="act-organizer" name="organizer" /></Field>
            <Field htmlFor="act-gm" label="分組模式（grouping_mode）">
              <select className={fieldClass} disabled={!groupingSelectable} id="act-gm" name="groupingMode" onChange={(event) => setFormGroupingMode(event.currentTarget.value as GroupingMode)} value={formGroupingMode}>
                {(Object.keys(GROUPING_MODE_LABELS) as GroupingMode[]).map((mode) => <option key={mode} value={mode}>{GROUPING_MODE_LABELS[mode]}</option>)}
              </select>
            </Field>
            <Field htmlFor="act-lm" label="排行榜模式（leaderboard_mode）">
              <select className={fieldClass} defaultValue={selected.leaderboardMode} disabled={!groupingSelectable} id="act-lm" name="leaderboardMode">
                {(Object.keys(LEADERBOARD_MODE_LABELS) as LeaderboardMode[]).map((mode) => <option key={mode} value={mode}>{LEADERBOARD_MODE_LABELS[mode]}</option>)}
              </select>
            </Field>
            <p className="text-xs text-[var(--grey)]">允許組合僅 INDIVIDUAL＋NONE／INDIVIDUAL，與 TEAM＋NONE／TEAM；首道計分題開放時未鎖定模式將原子鎖定至活動結束。{formGroupingMode === "TEAM" ? "下方為分組參數（僅 TEAM 適用）。" : ""}</p>
            {formGroupingMode === "TEAM" ? <div>
              <Field htmlFor="act-teamnames" label={`隊名（每行一個；活動內不得重複；目前 ${selected.teamCount} 隊）`}>
                <textarea className={fieldClass} defaultValue={selected.teamNames.join("\n")} disabled={!groupingSelectable || (selected.groupingLocked && selected.status === "ENDED")} id="act-teamnames" name="teamNames" rows={3} />
              </Field>
              <div className="mt-3 flex flex-wrap gap-2">
                {selected.groupingLocked
                  ? <button className={dangerButtonClass} disabled={!groupingSelectable || settingsPending || selected.status === "ENDED"} onClick={() => void unlockRebuildAction()} type="button">解鎖／重建分組</button>
                  : <button className={buttonClass} disabled={!groupingSelectable || settingsPending} onClick={() => void confirmGroupingAction()} type="button">確認分組（即鎖定隊伍與模式）</button>}
              </div>
            </div> : null}
            {groupingError ? <p className="text-sm text-[var(--cinnabar)]" role="alert">{groupingError}</p> : null}
            {canWrite
              ? <button className={primaryButtonClass} disabled={settingsPending} type="submit">{settingsPending ? "保存中…" : "保存活動設定"}</button>
              : <p className="text-sm text-[var(--grey)]">您不具備活動管理權限（M06_WRITE）：僅可檢視。</p>}
            {settingsError ? <p className="text-sm text-[var(--cinnabar)]" role="alert">{settingsError}</p> : null}
            {settingsMessage ? <p className="text-sm text-[var(--pine)]" role="status">{settingsMessage}</p> : null}
          </form>

          <div className="space-y-3 rounded-lg border border-[var(--line)] bg-white p-4">
            <h3 className="font-medium">加入資訊</h3>
            {selected.joinInformation ? <>
              <dl className="space-y-2 text-sm">
                <div className="flex items-baseline gap-3"><dt className="text-[var(--grey)]">Game PIN</dt><dd className="text-2xl font-semibold tracking-[0.2em]">{selected.joinInformation.gamePin}</dd></div>
                <div className="flex flex-wrap items-baseline gap-3"><dt className="text-[var(--grey)]">活動連結</dt><dd><code className="break-all">{selected.joinInformation.joinUrl}</code></dd></div>
                <div className="flex flex-wrap items-baseline gap-3"><dt className="text-[var(--grey)]">QR Code 內容</dt><dd><code className="break-all text-xs">{selected.joinInformation.qrCodePayload}</code></dd></div>
                <div className="flex flex-wrap items-baseline gap-3"><dt className="text-[var(--grey)]">第幾組</dt><dd>{selected.joinInformation.generation}</dd></div>
              </dl>
              <p className="text-xs text-[var(--grey)]">PIN 為 6 位數字、允許前導 0，全平台仍允許加入活動間唯一；三種入口指向同一加入流程，僅在活動允許加入期間有效。輪替／撤銷時整組一併失效，不分別撤銷 QR Code 或連結。</p>
              {canWrite ? <div className="flex flex-wrap gap-2">
                <button className={dangerButtonClass} disabled={joinPending !== "" || selected.status === "ENDED"} onClick={() => void joinInformationAction(selected.activityId, "rotate")} type="button">輪替加入資訊</button>
                <button className={dangerButtonClass} disabled={joinPending !== "" || selected.status === "ENDED"} onClick={() => void joinInformationAction(selected.activityId, "revoke")} type="button">撤銷加入資訊</button>
              </div> : null}
            </> : <p className="text-sm text-[var(--grey)]">尚未產生加入資訊。{selected.status === "ENDED" ? "活動已結束：不得再產生可用加入資訊。" : "對尚未結束的活動，按清單列上「產生加入資訊」即可由後端建立 PIN／QR Code／連結。"}</p>}
          </div>
        </div>
      </section> : null}

      {createOpen ? <section aria-labelledby="create-heading" className="mt-6 rounded-xl border border-dashed border-[var(--line)] bg-[var(--card)] p-6">
        <h2 id="create-heading" className="ui-heading text-xl font-semibold">建立教學活動</h2>
        <p className="mt-1 text-sm text-[var(--grey)]">建立時系統以交易保存所選題庫的題目快照（SESSION_QUESTION）：來源題庫事後修改或刪除，不影響本活動歷史題目與結果；要使用更新題目須另建活動。</p>
        {questionSetsError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{questionSetsError}</p> : null}
        {editorError ? <p className="mt-2 text-sm text-[var(--cinnabar)]" role="alert">{editorError}</p> : null}
        <form aria-label="建立活動表單" className="mt-4 space-y-4 rounded-lg bg-white p-4" noValidate onSubmit={submitCreate}>
          <Field error={nameError} htmlFor="act-new-title" label="活動名稱（必填）"><input className={fieldClass} id="act-new-title" name="title" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field htmlFor="act-new-date" label="活動日期（選填）"><input className={fieldClass} id="act-new-date" name="activityDate" placeholder="2026-12-25" type="date" /></Field>
            <Field htmlFor="act-new-org" label="主辦單位（選填）"><input className={fieldClass} id="act-new-org" name="organizer" /></Field>
          </div>
          <Field htmlFor="act-new-qs" label="選擇題庫（僅本人可存取；建立時保存題目快照）">
            <select className={fieldClass} id="act-new-qs" name="questionSetId">
              <option value="">請選擇…</option>
              {questionSets.map((questionSet) => <option key={questionSet.questionSetId} value={questionSet.questionSetId}>{questionSet.name}（{questionSet.questionCount} 題）</option>)}
            </select>
          </Field>
          <p className="text-xs text-[var(--grey)]">新活動預設 grouping_mode=INDIVIDUAL、leaderboard_mode=NONE；不分組不建立任何隊伍資料。如需 TEAM 分組或排行榜，請於建立後在活動設定調整（相容組合由後端驗證）。</p>
          <div className="flex items-center gap-2">
            <button className={primaryButtonClass} disabled={setPending} type="submit">{setPending ? "建立中…" : "建立活動"}</button>
            <button className={buttonClass} onClick={() => setCreateOpen(false)} type="button">取消</button>
            <span className="text-xs text-[var(--grey)]">建立失敗時不留下部分活動；可重試（每次附新的 Idempotency-Key）。</span>
          </div>
        </form>
      </section> : null}

      <aside className="mt-6 border-t border-[var(--line)] pt-5 text-sm text-[var(--grey)]">
        <p>活動僅歸屬主持老師（BR-002）；已結束活動不可恢復，重複結束視為冪等成功。TEAM 分組確認即鎖定隊伍與模式；首道計分題開放後任何模式均不得解鎖／重建或變更，必要變更須另開活動。</p>
        <p className="mt-2">按鈕顯示不是安全邊界：M06_READ／M06_WRITE、CSRF、活動主持者、模式相容性、活動狀態與併發（分組確認／解鎖／開題原子轉換）均由後端逐次驗證。</p>
      </aside>
    </main>
  );
}

function Field({ htmlFor, label, error, children }: { htmlFor: string; label: string; error?: string; children: ReactNode }) {
  return <div><label className="mb-1 block text-sm font-medium" htmlFor={htmlFor}>{label}</label>{children}{error ? <p className="mt-1 text-sm text-[var(--cinnabar)]" role="alert">{error}</p> : null}</div>;
}
