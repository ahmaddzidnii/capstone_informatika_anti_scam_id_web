import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestCaller } from "../helpers/mock-context";

describe("adminRouter (Admin Panel extensions)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("menolak akses getSystemMonitoring, listChecks, dan listUsers untuk user non-admin", async () => {
    const { caller } = createTestCaller({ role: "user", userId: "u-1" });

    await expect(
      caller.admin.getSystemMonitoring({ days: 14 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(caller.admin.listChecks({})).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    await expect(caller.admin.listUsers({})).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("getDashboardStats juga menghasilkan weeklyTrend & historyDaysCount secara kompatibel", async () => {
    const { caller, mockPrisma } = createTestCaller({ role: "admin" });

    mockPrisma.check.groupBy.mockResolvedValueOnce([
      { predictionLabel: "SCAM", _count: { _all: 3 } },
    ]);
    mockPrisma.report.groupBy
      .mockResolvedValueOnce([{ status: "PENDING", _count: { _all: 1 } }])
      .mockResolvedValueOnce([
        { suspectedModus: "FAKE_PRIZE", _count: { _all: 1 } },
      ]);
    mockPrisma.check.findMany.mockResolvedValueOnce([
      { createdAt: new Date("2026-11-23T08:00:00Z"), predictionLabel: "SCAM" },
      {
        createdAt: new Date("2026-11-24T10:00:00Z"),
        predictionLabel: "NORMAL",
      },
    ]);

    const stats = await caller.admin.getDashboardStats({ days: 14 });

    expect(stats.dailyTrend).toHaveLength(2);
    expect(stats.weeklyTrend).toEqual([
      { week: "2026-11-23", total: 2, scam: 1 },
    ]);
    expect(stats.historyDaysCount).toBe(2);
  });

  it("getSystemMonitoring menghitung rata-rata & p95 latensi serta distribusi sumber", async () => {
    const { caller, mockPrisma } = createTestCaller({ role: "admin" });

    mockPrisma.check.groupBy
      .mockResolvedValueOnce([
        { inputSource: "WEB_TEXT", _count: { _all: 8 } },
        { inputSource: "TELEGRAM_BOT", _count: { _all: 4 } },
      ])
      .mockResolvedValueOnce([
        { modelVersion: "tfidf-logreg-v1.0", _count: { _all: 12 } },
      ]);

    mockPrisma.check.findMany.mockResolvedValueOnce([
      {
        latencyMs: 100,
        inputSource: "WEB_TEXT",
        createdAt: new Date("2026-11-28T10:00:00Z"),
      },
      {
        latencyMs: 200,
        inputSource: "WEB_TEXT",
        createdAt: new Date("2026-11-28T10:01:00Z"),
      },
      {
        latencyMs: 300,
        inputSource: "TELEGRAM_BOT",
        createdAt: new Date("2026-11-28T10:02:00Z"),
      },
      {
        latencyMs: 400,
        inputSource: "TELEGRAM_BOT",
        createdAt: new Date("2026-11-28T10:03:00Z"),
      },
    ]);

    mockPrisma.botInteraction.groupBy.mockResolvedValueOnce([
      { command: "/cek", _count: { _all: 4 } },
    ]);
    mockPrisma.botInteraction.count.mockResolvedValueOnce(10);

    const res = await caller.admin.getSystemMonitoring({ days: 14 });

    expect(res.latencySummary).toEqual({
      sampleCount: 4,
      avgMs: 250,
      p95Ms: 400,
      minMs: 100,
      maxMs: 400,
    });
    expect(res.totalBotInteractions).toBe(10);
    expect(res.sourceStats).toHaveLength(2);
  });

  it("listUsers mengembalikan daftar terpaginasi dan ringkasan peran", async () => {
    const { caller, mockPrisma } = createTestCaller({ role: "admin" });

    mockPrisma.user.count
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);
    mockPrisma.user.findMany.mockResolvedValueOnce([
      {
        id: "u-2",
        name: "Budi",
        email: "budi@example.com",
        image: null,
        role: "user",
        banned: false,
        banReason: null,
        createdAt: new Date(),
        _count: { checks: 3, reports: 1, reportReviews: 0 },
      },
    ]);

    const res = await caller.admin.listUsers({ page: 1, pageSize: 10 });

    expect(res.total).toBe(1);
    expect(res.items[0]?.email).toBe("budi@example.com");
    expect(res.summary).toEqual({
      totalUsers: 5,
      totalAdmins: 2,
      totalBanned: 1,
    });
  });

  it("updateUserRole menolak penurunan role akun sendiri dan berhasil untuk user lain", async () => {
    const { caller, mockPrisma } = createTestCaller({
      role: "admin",
      userId: "admin-self",
    });

    await expect(
      caller.admin.updateUserRole({ userId: "admin-self", role: "user" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    mockPrisma.user.findFirst.mockResolvedValueOnce({
      id: "u-target",
      role: "user",
    });
    mockPrisma.user.update.mockResolvedValueOnce({
      id: "u-target",
      name: "Target",
      email: "target@example.com",
      role: "admin",
    });

    const updated = await caller.admin.updateUserRole({
      userId: "u-target",
      role: "admin",
    });

    expect(updated.role).toBe("admin");
  });

  it("toggleUserBan menolak ban diri sendiri dan mencabut sesi saat membatasi user lain", async () => {
    const { caller, mockPrisma } = createTestCaller({
      role: "admin",
      userId: "admin-self",
    });

    await expect(
      caller.admin.toggleUserBan({
        userId: "admin-self",
        banned: true,
        banReason: "test",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    mockPrisma.user.findFirst.mockResolvedValueOnce({ id: "u-spam" });
    mockPrisma.user.update.mockResolvedValueOnce({
      id: "u-spam",
      name: "Spammer",
      email: "spam@example.com",
      banned: true,
      banReason: "Laporan palsu",
    });
    mockPrisma.session.deleteMany.mockResolvedValueOnce({ count: 2 });

    const banned = await caller.admin.toggleUserBan({
      userId: "u-spam",
      banned: true,
      banReason: "Laporan palsu",
    });

    expect(banned.banned).toBe(true);
    expect(mockPrisma.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u-spam" },
    });
  });
});
