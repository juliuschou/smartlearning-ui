import { afterEach, describe, expect, it, vi } from "vitest";
import { API_BASE } from "@/lib/api/client";
import {
  confirmGrouping,
  createActivity,
  createJoinInformation,
  endActivity,
  getActivity,
  listActivities,
  revokeJoinInformation,
  startActivity,
  unlockAndRebuildGrouping,
  updateActivitySettings,
} from "@/lib/api/activities";
import type {
  Activity,
  ActivityDetail,
  RebuildGroupingRequest,
} from "@/lib/api/activities";

afterEach(() => {
  vi.unstubAllGlobals();
});

function response(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const summary: Activity = {
  activityId: "a1",
  title: "期中複習",
  activityDate: null,
  organizer: null,
  status: "NOT_STARTED",
  groupingMode: "INDIVIDUAL",
  leaderboardMode: "NONE",
  scoringEnabled: false,
  anonymousMode: null,
  nicknameEnabled: null,
  modeLocked: false,
  groupingLocked: false,
  questionCount: 5,
  teamCount: 0,
  teamNames: [],
  hasJoinInformation: false,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const detail: ActivityDetail = {
  ...summary,
  joinInformation: {
    gamePin: "123456",
    qrCodePayload: "https://example/join/123456",
    joinUrl: "https://example/join/123456",
    generation: 1,
  },
};

describe("Activities API service", () => {
  it("maps list and detail to the raw OpenAPI endpoints", async () => {
    const list = {
      items: [summary],
      page: 2,
      limit: 10,
      totalItems: 11,
      totalPages: 2,
      hasNextPage: false,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(list))
      .mockResolvedValueOnce(response(detail));
    vi.stubGlobal("fetch", fetchMock);

    expect(await listActivities({ page: 2, limit: 10, status: "IN_PROGRESS" })).toEqual(list);
    expect(await getActivity("a/1")).toEqual(detail);

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${API_BASE}/activities?page=2&limit=10&status=IN_PROGRESS`,
      `${API_BASE}/activities/a%2F1`,
    ]);
  });

  it("list activities applies defaults and skips empty filters", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response({
        items: [],
        page: 1,
        limit: 20,
        totalItems: 0,
        totalPages: 0,
        hasNextPage: false,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await listActivities();
    expect(fetchMock.mock.calls[0][0]).toBe(`${API_BASE}/activities`);
  });

  it("create sends CSRF and Idempotency-Key headers with the body", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(detail, 201));
    vi.stubGlobal("fetch", fetchMock);

    const idempotencyKey = "create-activity-1";
    expect(
      await createActivity({ title: "期中複習", questionSetId: "q1" }, idempotencyKey),
    ).toEqual(detail);

    const [url, init] = fetchMock.mock.calls[1] as unknown as [
      string,
      RequestInit & { headers: Record<string, string> },
    ];
    expect(url).toBe(`${API_BASE}/activities`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "期中複習",
      questionSetId: "q1",
    });
    expect(init.credentials).toBe("include");
    const headers = new Headers(init.headers);
    expect(headers.get("X-CSRF-Token")).toBe("test-token");
    expect(headers.get("Idempotency-Key")).toBe(idempotencyKey);
    expect(headers.get("Origin")).toBeTruthy();
  });

  it("start, end, and settings mutations fetch CSRF first", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response({ ...summary, status: "IN_PROGRESS" }))
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response({ ...summary, status: "ENDED" }))
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response(detail));
    vi.stubGlobal("fetch", fetchMock);

    const started = await startActivity("a1");
    const ended = await endActivity("a1");
    const updated = await updateActivitySettings("a1", {
      leaderboardMode: "TEAM",
      teamNames: ["一隊", "二隊"],
    });

    expect(started.status).toBe("IN_PROGRESS");
    expect(ended.status).toBe("ENDED");
    expect(updated).toEqual(detail);

    const methods = fetchMock.mock.calls
      .filter((_, index) => index % 2 === 1)
      .map(([, init]) => (init as RequestInit).method);
    expect(methods).toEqual(["POST", "POST", "PATCH"]);
    expect(fetchMock.mock.calls[5][0]).toBe(`${API_BASE}/activities/a1/settings`);
    expect(JSON.parse(String((fetchMock.mock.calls[5][1] as RequestInit).body))).toEqual({
      leaderboardMode: "TEAM",
      teamNames: ["一隊", "二隊"],
    });
  });

  it("grouping confirm and unlock-rebuild use the grouping endpoints", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response({ ...summary, groupingLocked: true }))
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(response({ ...summary, groupingLocked: false }));
    vi.stubGlobal("fetch", fetchMock);

    const confirmed = await confirmGrouping("a1");
    const body: RebuildGroupingRequest = {
      groupingMode: "TEAM",
      teamNames: ["A", "B"],
    };
    const rebuilt = await unlockAndRebuildGrouping("a1", body);

    expect(confirmed.groupingLocked).toBe(true);
    expect(rebuilt.groupingLocked).toBe(false);
    expect(fetchMock.mock.calls[1][0]).toBe(`${API_BASE}/activities/a1/grouping/confirm`);
    expect(fetchMock.mock.calls[3][0]).toBe(`${API_BASE}/activities/a1/grouping/unlock-rebuild`);
    expect(JSON.parse(String((fetchMock.mock.calls[3][1] as RequestInit).body))).toEqual({
      groupingMode: "TEAM",
      teamNames: ["A", "B"],
    });
  });

  it("join information create sends an idempotency key and revoke returns no content", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(
        response({
          gamePin: "123456",
          qrCodePayload: "payload",
          joinUrl: "https://example/join/123456",
          generation: 2,
        }),
      )
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const joinInformation = await createJoinInformation("a1", "join-key-1");
    expect(joinInformation.generation).toBe(2);
    await expect(revokeJoinInformation("a1")).resolves.toBeUndefined();

    const joinHeaders = new Headers(
      (fetchMock.mock.calls[1][1] as RequestInit & { headers: Record<string, string> }).headers,
    );
    expect(joinHeaders.get("Idempotency-Key")).toBe("join-key-1");
    expect(fetchMock.mock.calls[3][0]).toBe(
      `${API_BASE}/activities/a1/join-information/revoke`,
    );
    expect((fetchMock.mock.calls[3][1] as RequestInit).method).toBe("POST");
  });

  it("propagates backend errors from the plain error envelope", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ csrfToken: "test-token" }))
      .mockResolvedValueOnce(
        response(
          {
            code: "ACTIVITY_NOT_EDITABLE",
            message: "活動已開始，無法更新設定。",
            blocking: true,
          },
          409,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(updateActivitySettings("a1", { title: "新名稱" })).rejects.toMatchObject({
      code: "ACTIVITY_NOT_EDITABLE",
      status: 409,
    });
  });
});
