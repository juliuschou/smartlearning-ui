"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { getLoginSession } from "@/lib/api/auth";
import {
  copyQuestionSet,
  createQuestion,
  createQuestionSet,
  deleteQuestion,
  getQuestionSet,
  listQuestionSets,
  replaceQuestion,
  replaceQuestionSetTags,
  restoreQuestionSet,
  softDeleteQuestionSet,
  updateQuestionSet,
  type Question,
  type QuestionSetDetail,
  type QuestionSetListResponse,
  type QuestionType,
  type SortDirection,
} from "@/lib/api/question-sets";

const fieldClass = "w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5";
const buttonClass = "rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:border-[var(--ink)] disabled:cursor-wait disabled:opacity-60";
const primaryButtonClass = "rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50";
const dangerButtonClass = "rounded-md border border-[var(--cinnabar)] px-4 py-2 text-sm font-medium text-[var(--cinnabar)] hover:text-white disabled:cursor-wait disabled:opacity-60";

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  SINGLE_CHOICE: "單選",
  MULTIPLE_CHOICE: "多選",
  VOTE: "投票",
  OPEN_TEXT: "開放式文字",
};

const CHOICE_TYPES = new Set<QuestionType>(["SINGLE_CHOICE", "MULTIPLE_CHOICE"]);
const OPTION_QUESTION_TYPES = new Set<QuestionType>(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "VOTE"]);
const PER_PAGE = 20;
const PER_PAGE_MAX = 100;

type SortKey = "updatedDesc" | "updatedAsc" | "nameAsc";

function sortFromKey(key: SortKey): { sortBy: "updatedAt" | "name"; sortDirection: SortDirection } {
  if (key === "nameAsc") return { sortBy: "name", sortDirection: "asc" };
  if (key === "updatedAsc") return { sortBy: "updatedAt", sortDirection: "asc" };
  return { sortBy: "updatedAt", sortDirection: "desc" };
}

function newQuestionDraft(): QuestionDraft {
  return { questionId: null, questionType: "SINGLE_CHOICE", stem: "", optionLines: ["", ""], correctIndexes: [] };
}

type QuestionDraft = {
  questionId: string | null;
  questionType: QuestionType;
  stem: string;
  /** textarea 原始行；保存時才 trim／去空列。 */
  optionLines: string[];
  correctIndexes: number[];
};

/** 題型規則（D03）前端驗證，鏡射後端 question-type-rules。 */
function validateQuestionDraft(input: QuestionDraft): { ok: boolean; errors: Partial<Record<"stem" | "options" | "correct", string>>; normalized: { stem: string; optionTexts: string[]; isCorrect: boolean[] } } {
  const errors: Partial<Record<"stem" | "options" | "correct", string>> = {};
  const stem = input.stem.trim();
  if (!stem) errors.stem = "題幹必填，去除前後空白後不得為空。";

  const optionTexts = input.optionLines.map((line) => line.trim()).filter(Boolean);
  const hasOptions = OPTION_QUESTION_TYPES.has(input.questionType);
  const isChoice = CHOICE_TYPES.has(input.questionType);

  let isCorrect: boolean[] = [];
  if (hasOptions) {
    if (optionTexts.length < 2) errors.options = "至少須有 2 個非空選項（每行一個）。";
    const seen = new Set<string>();
    for (const option of optionTexts) {
      const key = option.toLowerCase();
      if (seen.has(key)) {
        errors.options = "移除首尾空白後，同一題內選項文字不得重複。";
        break;
      }
      seen.add(key);
    }
    isCorrect = optionTexts.map((_, index) => isChoice && input.correctIndexes.includes(index));
    if (isChoice) {
      const correctCount = isCorrect.filter(Boolean).length;
      if (input.questionType === "SINGLE_CHOICE" && correctCount !== 1) {
        errors.correct = "單選題須恰好指定一個正確答案。";
      }
      if (input.questionType === "MULTIPLE_CHOICE" && correctCount < 1) {
        errors.correct = "多選題須指定一個以上正確答案。";
      }
    }
  }

  return { ok: Object.keys(errors).length === 0, errors, normalized: { stem, optionTexts, isCorrect } };
}

function loadErrorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "登入狀態已失效，請重新登入。";
    if (error.status === 403) return "目前帳號沒有查詢題庫的權限。";
    if (error.status === 400) return "搜尋或分頁參數無效，請調整後重試。";
    if (error.status === 503) return "題庫服務暫時無法查詢，請稍後重試。";
  }
  return "目前無法讀取題庫清單，請稍後重試。";
}

function mutationErrorMessage(error: unknown, operation: string) {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return "登入狀態已失效，請重新登入；本次變更未確認成功。";
    if (error.status === 403) return "目前帳號沒有執行此操作的權限。";
    if (error.status === 404) return "題庫不存在或不屬於目前帳號，請重新載入清單。";
    if (error.status === 400 || error.status === 422) {
      return "提交內容不符合欄位或題型規則，整筆未保存；請修正後再試。";
    }
    if (error.status === 503) return "題庫服務暫時無法完成操作；未確認成功，請稍後重試。";
  }
  return `${operation}失敗，請確認資料或稍後重試。`;
}

function questionToDraft(question: Question): QuestionDraft {
  return {
    questionId: question.questionId,
    questionType: question.questionType,
    stem: question.stem,
    optionLines: question.options.map((option) => option.optionText),
    correctIndexes: question.options.flatMap((option, index) => option.isCorrect ? [index] : []),
  };
}

function questionSummary(question: Question) {
  if (question.questionType === "OPEN_TEXT") return "自由輸入文字（不設自動判分正解）";
  const text = question.options.map((option) => option.optionText).join("｜");
  if (question.questionType === "VOTE") return `${text}（不設標準答案）`;
  const correct = question.options.filter((option) => option.isCorrect).map((option) => option.optionText).join("、");
  return `${text} → 正解：${correct}`;
}

export default function QuestionSetsPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [canWrite, setCanWrite] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [filterTopic, setFilterTopic] = useState("");
  const [filterTag, setFilterTag] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("updatedDesc");
  const [showDeleted, setShowDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [list, setList] = useState<QuestionSetListResponse | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [rowPending, setRowPending] = useState("");
  const [rowError, setRowError] = useState("");
  const [rowMessage, setRowMessage] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<QuestionSetDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [setPending, setSetPending] = useState(false);
  const [nameError, setNameError] = useState("");
  const [editorMessage, setEditorMessage] = useState("");
  const [editorError, setEditorError] = useState("");
  const [draft, setDraft] = useState<QuestionDraft | null>(null);
  const [draftErrors, setDraftErrors] = useState<Partial<Record<"stem" | "options" | "correct", string>>>({});
  const [questionPending, setQuestionPending] = useState(false);
  const [formError, setFormError] = useState("");
  const editorRef = useRef<HTMLElement | null>(null);
  const detailRequestId = useRef(0);

  const searchRef = useRef<HTMLInputElement | null>(null);

  /** 刷新篩選選項（僅本人題庫的去重集合）。 */
  function collectFilters(result: QuestionSetListResponse) {
    setTopics((current) => [...new Set([...current, ...result.items.flatMap((item) => item.topic ? [item.topic] : [])])].sort());
    setTags((current) => [...new Set([...current, ...result.items.flatMap((item) => item.tags)])].sort());
  }

  const loadList = useCallback(async (nextPage: number) => {
    setListLoading(true);
    setListError("");
    try {
      const sort = sortFromKey(sortKey);
      const result = await listQuestionSets({
        search: searchRef.current?.value.trim() || undefined,
        topic: filterTopic || undefined,
        tag: filterTag || undefined,
        ...(showDeleted ? { deleted: true } : {}),
        page: nextPage,
        limit: PER_PAGE,
        sortBy: sort.sortBy,
        sortDirection: sort.sortDirection,
      });
      setList(result);
      setPage(nextPage);
      collectFilters(result);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setListError(loadErrorMessage(error));
    } finally {
      setListLoading(false);
    }
    // searchInput 由表單提交／重新載入控制（以 ref 讀取即時值），不納入自動查詢依賴。
  }, [filterTag, filterTopic, router, showDeleted, sortKey]);

  useEffect(() => {
    let alive = true;
    void getLoginSession().then((session) => {
      if (!alive) return;
      setCanWrite(session.permissionCodes.includes("M05_WRITE"));
      setAuthChecked(true);
      void loadList(1);
    }).catch((error: unknown) => {
      if (!alive) return;
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else {
        setListError("目前無法確認登入狀態，因此不會顯示題庫操作。請重試或返回登入頁。");
        setAuthChecked(true);
      }
    });
    return () => { alive = false; };
  }, [loadList, router]);

  const loadDetail = useCallback(async (questionSetId: string) => {
    const requestId = ++detailRequestId.current;
    setSelected(null);
    setDraft(null);
    setDraftErrors({});
    setEditorMessage("");
    setEditorError("");
    setDetailLoading(true);
    setDetailError("");
    try {
      const detail = await getQuestionSet(questionSetId);
      if (requestId !== detailRequestId.current) return;
      setSelected(detail);
    } catch (error) {
      if (requestId !== detailRequestId.current) return;
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setDetailError(mutationErrorMessage(error, "載入題庫明細"));
    } finally {
      if (requestId === detailRequestId.current) setDetailLoading(false);
    }
  }, [router]);

  function openEditor(questionSetId: string) {
    editorRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    void loadDetail(questionSetId);
  }

  async function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadList(1);
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (setPending) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const topic = String(data.get("topic") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    if (!name) {
      setNameError("題庫名稱必填，去除前後空白後不得為空。");
      return;
    }
    setNameError("");
    setSetPending(true);
    setEditorError("");
    try {
      const created = await createQuestionSet({ name, ...(topic ? { topic } : {}), ...(description ? { description } : {}) });
      setCreateOpen(false);
      await loadList(page);
      await loadDetail(created.questionSetId);
      setEditorMessage(`已建立題庫「${created.name}」；可繼續新增題目。`);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else {
        setEditorMessage("");
        setEditorError(mutationErrorMessage(error, "建立題庫"));
      }
    } finally {
      setSetPending(false);
    }
  }

  async function submitDetail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || setPending) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const topic = String(data.get("topic") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    const tagsInput = String(data.get("tags") ?? "").trim().split(/\s+/).filter(Boolean);
    if (!name) {
      setNameError("題庫名稱必填，去除前後空白後不得為空。");
      return;
    }
    setNameError("");
    setSetPending(true);
    setEditorMessage("");
    setEditorError("");
    try {
      const updated = await updateQuestionSet(selected.questionSetId, { name, topic: topic || null, description: description || null });
      const withTags = tagsInput.length ? await replaceQuestionSetTags(selected.questionSetId, { tags: tagsInput }) : updated;
      setSelected(withTags);
      setEditorMessage("題庫資料已更新；已被活動引用仍可維護，既有活動題目快照保持不變。");
      await loadList(page);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setEditorError(mutationErrorMessage(error, "保存題庫"));
    } finally {
      setSetPending(false);
    }
  }

  async function performRowAction(kind: "delete" | "restore" | "copy", questionSetId: string, name: string) {
    if (rowPending) return;
    if (kind === "delete" && !window.confirm(`刪除題庫「${name}」？刪除後自一般清單隱藏，擁有者可復原；既有活動的題目快照與歷史結果不受影響。`)) return;
    setRowPending(`${kind}:${questionSetId}`);
    setRowError("");
    setRowMessage("");
    try {
      let message: string;
      if (kind === "delete") {
        await softDeleteQuestionSet(questionSetId);
        message = `已軟刪除「${name}」：自一般清單隱藏，擁有者可復原；軟刪除資料永久保留。`;
      } else if (kind === "restore") {
        const restored = await restoreQuestionSet(questionSetId);
        message = `已復原「${restored.name}」：恢復一般清單可見性，內容維持刪除前狀態。`;
      } else {
        const copy = await copyQuestionSet(questionSetId);
        message = `已複製「${name}」為獨立副本「${copy.name}」；修改或刪除副本不會改動來源。`;
      }
      await loadList(page);
      if (selected?.questionSetId === questionSetId && kind !== "copy") setSelected(null);
      setRowMessage(message);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else {
        setRowMessage("");
        setRowError(mutationErrorMessage(error, kind === "delete" ? "刪除題庫" : kind === "restore" ? "復原題庫" : "複製題庫"));
      }
    } finally {
      setRowPending("");
    }
  }

  function openNewQuestion() {
    setDraft(newQuestionDraft());
    setDraftErrors({});
    setFormError("");
  }

  async function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !draft || questionPending) return;
    const data = new FormData(event.currentTarget);
    const candidate: QuestionDraft = {
      questionId: draft.questionId,
      questionType: String(data.get("questionType") ?? "SINGLE_CHOICE") as QuestionType,
      stem: String(data.get("stem") ?? ""),
      optionLines: String(data.get("options") ?? "").split("\n"),
      correctIndexes: data.getAll("correct").map((value) => Number(value)).filter((value) => Number.isInteger(value)),
    };
    const validation = validateQuestionDraft(candidate);
    if (!validation.ok) {
      setDraft(candidate);
      setDraftErrors(validation.errors);
      setFormError("拒絕保存：題目內容不符合題型規則，請依欄位提示修正。原有內容保持不變。");
      return;
    }
    setDraft(candidate);
    setDraftErrors({});
    setFormError("");
    setQuestionPending(true);
    setEditorMessage("");
    setEditorError("");
    try {
      const body = {
        stem: validation.normalized.stem,
        questionType: candidate.questionType,
        options: OPTION_QUESTION_TYPES.has(candidate.questionType)
          ? validation.normalized.optionTexts.map((optionText, index) => ({ optionText, isCorrect: validation.normalized.isCorrect[index] }))
          : [],
      };
      const updated = draft.questionId
        ? await replaceQuestion(selected.questionSetId, draft.questionId, body)
        : await createQuestion(selected.questionSetId, body);
      setSelected(updated);
      setDraft(null);
      setEditorMessage(draft.questionId ? "已更新題目；既有活動快照及歷史結果保持不變。" : "已新增題目。");
      await loadList(page);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setEditorError(mutationErrorMessage(error, draft.questionId ? "更新題目" : "新增題目"));
    } finally {
      setQuestionPending(false);
    }
  }

  async function removeQuestion(question: Question) {
    if (!selected || questionPending) return;
    if (!window.confirm("刪除此題目？已被活動引用的題目仍可刪除：僅移除來源題庫內容，既有活動快照及歷史結果保持不變。")) return;
    setQuestionPending(true);
    setEditorMessage("");
    setEditorError("");
    try {
      const updated = await deleteQuestion(selected.questionSetId, question.questionId);
      setSelected(updated);
      setDraft(null);
      setEditorMessage("已刪除題目：僅影響來源題庫，既有活動快照不受影響。");
      await loadList(page);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) router.replace("/login");
      else setEditorError(mutationErrorMessage(error, "刪除題目"));
    } finally {
      setQuestionPending(false);
    }
  }

  if (!authChecked) return <main className="mx-auto max-w-6xl px-6 py-12"><p aria-live="polite">正在確認登入狀態…</p></main>;

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-10 sm:py-14">
      <header className="mb-8">
        <p className="text-sm font-medium text-[var(--pine)]">TEACHER 視角・M05</p>
        <h1 className="ui-heading mt-1 text-3xl font-semibold">題庫管理</h1>
        <p className="mt-2 max-w-3xl text-sm text-[var(--grey)]">建立、維護、分類、搜尋及複製自己的題庫。清單僅顯示本人題庫；每項讀寫均由後端驗證 M05 權限與題庫擁有者。</p>
      </header>

      <section aria-labelledby="list-heading" className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="list-heading" className="ui-heading text-xl font-semibold">我的題庫</h2>
          <div>
            <button className={primaryButtonClass} disabled={!canWrite} title={canWrite ? undefined : "需要 M05_WRITE 權限"} onClick={() => { setCreateOpen((current) => !current); setEditorMessage(""); setEditorError(""); setNameError(""); }} type="button">建立題庫</button>
          </div>
        </div>
        <form className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_11rem_14rem_auto]" onSubmit={submitSearch}>
          <label className="sr-only" htmlFor="qs-search">搜尋名稱、主題或標籤</label>
          <input className={fieldClass} id="qs-search" onChange={(event) => setSearchInput(event.target.value)} placeholder="搜尋名稱／主題／標籤（不分大小寫部分比對）" ref={searchRef} value={searchInput} />
          <label className="sr-only" htmlFor="qs-topic">依主題篩選</label>
          <select className={fieldClass} id="qs-topic" onChange={(event) => setFilterTopic(event.target.value)} value={filterTopic}>
            <option value="">全部主題</option>
            {topics.map((topic) => <option key={topic} value={topic}>{topic}</option>)}
          </select>
          <label className="sr-only" htmlFor="qs-tag">依標籤篩選</label>
          <select className={fieldClass} id="qs-tag" onChange={(event) => setFilterTag(event.target.value)} value={filterTag}>
            <option value="">全部標籤</option>
            {tags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
          </select>
          <label className="sr-only" htmlFor="qs-sort">排序</label>
          <select className={fieldClass} id="qs-sort" onChange={(event) => setSortKey(event.target.value as SortKey)} value={sortKey}>
            <option value="updatedDesc">排序：更新時間（新到舊）</option>
            <option value="updatedAsc">排序：更新時間（舊到新）</option>
            <option value="nameAsc">排序：名稱（不分大小寫升冪）</option>
          </select>
          <button className={buttonClass} disabled={listLoading} type="submit">搜尋</button>
        </form>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-[var(--grey)]">
            <input checked={showDeleted} onChange={(event) => setShowDeleted(event.target.checked)} type="checkbox" /> 顯示已軟刪除（擁有者可復原）
          </label>
          <button className={buttonClass} disabled={listLoading} onClick={() => void loadList(1)} type="button">{listLoading ? "載入中…" : "重新載入"}</button>
        </div>

        {listError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{listError}</p> : null}
        {rowMessage ? <p className="mt-4 text-sm text-[var(--pine)]" role="status">{rowMessage}</p> : null}
        {rowError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{rowError}</p> : null}

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead><tr className="border-b border-[var(--line)] text-[var(--grey)]">
              <th className="px-3 py-3 font-medium">名稱</th><th className="px-3 py-3 font-medium">主題</th><th className="px-3 py-3 font-medium">標籤</th><th className="px-3 py-3 font-medium">題數</th><th className="px-3 py-3 font-medium">更新時間</th><th className="px-3 py-3 font-medium">操作</th>
            </tr></thead>
            <tbody>
              {list?.items.map((item) => <tr className={`border-b border-[var(--line)] last:border-0${item.isDeleted ? " opacity-60" : ""}`} key={item.questionSetId}>
                <td className="px-3 py-3">{item.name}{item.isDeleted ? <span className="ml-2 rounded border border-[var(--line)] px-2 py-0.5 text-xs">已刪除</span> : null}{item.description ? <div className="text-xs text-[var(--grey)]">{item.description}</div> : null}</td>
                <td className="px-3 py-3">{item.topic || "—"}</td>
                <td className="px-3 py-3"><div className="flex flex-wrap gap-1">{item.tags.map((tag) => <span className="rounded border border-[var(--line)] px-2 py-0.5 text-xs" key={tag}>{tag}</span>)}</div></td>
                <td className="px-3 py-3">{item.questionCount}</td>
                <td className="whitespace-nowrap px-3 py-3 text-[var(--grey)]"><time dateTime={item.updatedAt}>{new Date(item.updatedAt).toLocaleString("zh-TW")}</time></td>
                <td className="px-3 py-3"><div className="flex flex-wrap gap-1">
                  {!canWrite && item.isDeleted ? <span className="px-2 py-2 text-xs text-[var(--grey)]">已刪除</span> : null}
                  {item.isDeleted
                    ? canWrite ? <button className={buttonClass} disabled={Boolean(rowPending)} onClick={() => void performRowAction("restore", item.questionSetId, item.name)} type="button">復原</button> : null
                    : <>
                      <button className={buttonClass} disabled={Boolean(rowPending)} onClick={() => openEditor(item.questionSetId)} type="button">維護題目</button>
                      <button className={buttonClass} disabled={Boolean(rowPending)} onClick={() => void performRowAction("copy", item.questionSetId, item.name)} type="button">複製</button>
                      {canWrite ? <button className={dangerButtonClass} disabled={Boolean(rowPending)} onClick={() => void performRowAction("delete", item.questionSetId, item.name)} type="button">刪除</button> : null}
                    </>}
                </div></td>
              </tr>)}
              {!listLoading && list?.items.length === 0 ? <tr><td className="px-3 py-8 text-center text-[var(--grey)]" colSpan={6}>沒有符合條件的題庫。</td></tr> : null}
              {listLoading && !list ? <tr><td className="px-3 py-8 text-center text-[var(--grey)]" colSpan={6}>正在載入題庫清單…</td></tr> : null}
            </tbody>
          </table>
        </div>
        {list ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>共 {list.totalItems} 筆｜第 {list.page}／{Math.max(list.totalPages, 1)} 頁（每頁 {PER_PAGE} 筆，上限 {PER_PAGE_MAX}）</span>
          <div className="flex gap-2">
            <button className={buttonClass} disabled={listLoading || list.page <= 1} onClick={() => void loadList(page - 1)} type="button">上一頁</button>
            <button className={buttonClass} disabled={listLoading || !list.hasNextPage} onClick={() => void loadList(page + 1)} type="button">下一頁</button>
          </div>
        </div> : null}
      </section>

      <section aria-labelledby="editor-heading" className="mt-6 scroll-mt-6 rounded-xl border border-[var(--line)] bg-[var(--card)] p-6" ref={editorRef}>
        <h2 id="editor-heading" className="ui-heading text-xl font-semibold">題庫編輯器</h2>
        <p className="mt-1 text-sm text-[var(--grey)]">從清單選擇「維護題目」檢視內容；或以「建立題庫」新增。</p>
        {detailLoading ? <p aria-live="polite" className="mt-4">正在載入題庫明細…</p> : null}
        {detailError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{detailError}</p> : null}
        {editorError ? <p className="mt-4 text-sm text-[var(--cinnabar)]" role="alert">{editorError}</p> : null}
        {editorMessage ? <p className="mt-4 text-sm text-[var(--pine)]" role="status">{editorMessage}</p> : null}

        {createOpen ? <form className="mt-5 space-y-4 rounded-lg border border-dashed border-[var(--line)] bg-white p-4" noValidate onSubmit={submitCreate}>
          <h3 className="font-medium">建立題庫</h3>
          <Field error={nameError} htmlFor="qs-new-name" label="題庫名稱（必填）"><input className={fieldClass} id="qs-new-name" name="name" /></Field>
          <Field htmlFor="qs-new-topic" label="主題（選填，至多一個）"><input className={fieldClass} id="qs-new-topic" name="topic" /></Field>
          <Field htmlFor="qs-new-desc" label="描述（選填）"><input className={fieldClass} id="qs-new-desc" name="description" /></Field>
          <button className={primaryButtonClass} disabled={setPending} type="submit">{setPending ? "建立中…" : "建立"}</button>
        </form> : null}

        {selected ? <div className="mt-5 space-y-5">
          <p className="rounded-md bg-white p-4 text-sm">維護題庫：<span className="font-medium">{selected.name}</span>・主題：{selected.topic || "—"}・標籤：{selected.tags.join("、") || "（無）"}・{selected.questions.length} 題</p>
          {canWrite ? <form className="space-y-3 rounded-lg border border-[var(--line)] bg-white p-4" key={selected.questionSetId} noValidate onSubmit={submitDetail}>
            <h3 className="font-medium">基本資料與標籤</h3>
            <Field error={nameError} htmlFor="qs-name" label="題庫名稱（必填）"><input className={fieldClass} defaultValue={selected.name} id="qs-name" name="name" /></Field>
            <Field htmlFor="qs-topic" label="主題（選填，至多一個；留空清除）"><input className={fieldClass} defaultValue={selected.topic ?? ""} id="qs-topic" name="topic" /></Field>
            <Field htmlFor="qs-desc" label="描述（選填；留空清除）"><input className={fieldClass} defaultValue={selected.description ?? ""} id="qs-desc" name="description" /></Field>
            <Field htmlFor="qs-tags" label="標籤（本人自訂、僅供本人題庫使用；以空白分隔多個；完整取代）"><input className={fieldClass} defaultValue={selected.tags.join(" ")} id="qs-tags" name="tags" /></Field>
            <button className={buttonClass} disabled={setPending} type="submit">{setPending ? "保存中…" : "保存題庫"}</button>
          </form> : <p className="text-sm text-[var(--grey)]">您不具備題庫維護權限：僅可檢視題庫內容，不可建立、修改或刪除題目。</p>}

          <div className="rounded-lg border border-[var(--line)] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">題目（{selected.questions.length}）</h3>
              {canWrite ? <button className={buttonClass} disabled={questionPending} onClick={openNewQuestion} type="button">新增題目</button> : null}
            </div>
            <p className="mt-2 text-xs text-[var(--grey)]">題型規則：題幹必填；單選恰好 1 個正解；多選 1 個以上正解；投票需至少 2 個選項且不設標準答案；開放式文字不設自動判分正解且不提供選項；單選／多選／投票至少 2 個非空選項且移除首尾空白後不得重複。已被活動引用仍可維護：既有活動快照不變。</p>
            {selected.questions.length === 0 ? <p className="mt-4 text-sm text-[var(--grey)]">此題庫尚無題目。</p> : <table aria-label="題庫題目清單" className="mt-3 w-full min-w-[680px] border-collapse text-left text-sm">
              <thead><tr className="border-b border-[var(--line)] text-[var(--grey)]"><th className="px-2 py-2 font-medium">題幹</th><th className="px-2 py-2 font-medium">題型</th><th className="px-2 py-2 font-medium">選項／正解</th>{canWrite ? <th className="px-2 py-2 font-medium">操作</th> : null}</tr></thead>
              <tbody>{[...selected.questions].sort((a, b) => a.sortOrder - b.sortOrder).map((question) => <tr className="border-b border-[var(--line)] last:border-0" key={question.questionId}>
                <td className="px-2 py-2">{question.stem}</td>
                <td className="whitespace-nowrap px-2 py-2"><span className="inline-block whitespace-nowrap rounded border border-[var(--line)] px-2 py-0.5 text-xs">{QUESTION_TYPE_LABELS[question.questionType]}</span></td>
                <td className="px-2 py-2">{questionSummary(question)}</td>
                {canWrite ? <td className="whitespace-nowrap px-2 py-2"><div className="flex flex-nowrap gap-1">
                  <button className="ui-link whitespace-nowrap underline underline-offset-4 disabled:opacity-50" disabled={questionPending} onClick={() => { setDraft(questionToDraft(question)); setDraftErrors({}); setFormError(""); setEditorMessage(""); }} type="button">編輯</button>
                  <button className="ui-link whitespace-nowrap text-[var(--cinnabar)] underline underline-offset-4 disabled:opacity-50" disabled={questionPending} onClick={() => void removeQuestion(question)} type="button">刪除</button>
                </div></td> : null}
              </tr>)}</tbody>
            </table>}
            {draft ? <form className="mt-4 space-y-3 rounded-lg border border-dashed border-[var(--line)] bg-white p-4" noValidate onSubmit={submitQuestion} aria-label={draft.questionId ? "編輯題目" : "新增題目"}>
              <h3 className="font-medium">{draft.questionId ? "編輯題目" : "新增題目"}</h3>
              <Field htmlFor="qf-type" label="題型（保存後即屬該題型規則）">
                <select className={fieldClass} id="qf-type" name="questionType" value={draft.questionType} onChange={(event) => setDraft({ ...draft, questionType: event.target.value as QuestionType })}>
                  {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((type) => <option key={type} value={type}>{QUESTION_TYPE_LABELS[type]}</option>)}
                </select>
              </Field>
              <Field error={draftErrors.stem} htmlFor="qf-stem" label="題幹（必填）"><input className={fieldClass} defaultValue={draft.stem} id="qf-stem" name="stem" /></Field>
              <Field error={draftErrors.options} htmlFor="qf-options" label="選項（每行一個；單選／多選／投票至少 2 個）">
                {OPTION_QUESTION_TYPES.has(draft.questionType)
                  ? <textarea className={fieldClass} id="qf-options" name="options" onChange={(event) => setDraft({ ...draft, optionLines: event.target.value.split("\n") })} rows={4} value={draft.optionLines.join("\n")} />
                  : <p className="text-sm text-[var(--grey)]">開放式文字題不提供選項。</p>}
              </Field>
              {draft.questionType === "SINGLE_CHOICE" || draft.questionType === "MULTIPLE_CHOICE" ? <fieldset className="space-y-1 text-sm">
                <legend className="font-medium">{draft.questionType === "SINGLE_CHOICE" ? "正確答案（恰好一個）" : "正確答案（一個以上）"}</legend>
                {draft.optionLines.map((line) => line.trim()).filter(Boolean).map((option, index) => (
                  <label className="flex items-center gap-2" key={`${option}-${index}`}>
                    <input defaultChecked={draft.correctIndexes.includes(index)} name="correct" type={draft.questionType === "SINGLE_CHOICE" ? "radio" : "checkbox"} value={index} /> {option}
                  </label>
                ))}
                {draftErrors.correct ? <p className="text-sm text-[var(--cinnabar)]" role="alert">{draftErrors.correct}</p> : null}
              </fieldset> : <p className="text-sm text-[var(--grey)]">{draft.questionType === "VOTE" ? "投票題不設標準答案。" : "開放式文字題不設自動判分正解。"}</p>}
              <div className="flex gap-2">
                <button className={primaryButtonClass} disabled={questionPending} type="submit">{questionPending ? "保存中…" : "確定"}</button>
                <button className={buttonClass} onClick={() => { setDraft(null); setDraftErrors({}); setFormError(""); }} type="button">取消</button>
                <span className="self-center text-xs text-[var(--grey)]">驗證通過才呼叫 API；失敗時原題目內容保持不變。</span>
              </div>
            </form> : null}
            {formError ? <p className="mt-3 text-sm text-[var(--cinnabar)]" role="alert">{formError}</p> : null}
          </div>
        </div> : null}
      </section>

      <aside className="mt-6 border-t border-[var(--line)] pt-5 text-sm text-[var(--grey)]">
        <p>題庫僅限本人查詢、維護及複製（BR-002）；複製為歸屬操作者的獨立副本（副本名稱由後端產生：預設加「（副本）」，同名依序加流水號）。軟刪除資料永久保留，僅擁有者可復原。</p>
        <p className="mt-2">按鈕顯示不是安全邊界：M05_READ／M05_WRITE、CSRF、題庫擁有者、題型規則、活動快照不可變與併發（最後提交者勝）均由後端逐次驗證。</p>
      </aside>
    </main>
  );
}

function Field({ htmlFor, label, error, children }: { htmlFor: string; label: string; error?: string; children: ReactNode }) {
  return <div><label className="mb-1 block text-sm font-medium" htmlFor={htmlFor}>{label}</label>{children}{error ? <p className="mt-1 text-sm text-[var(--cinnabar)]" role="alert">{error}</p> : null}</div>;
}
