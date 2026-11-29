import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { env } from "@/env";
import { checkS3Health, getEvidenceSignedUrl } from "@/lib/s3";
import { adminProcedure, createTRPCRouter } from "@/trpc/init";
import { ScamModusEnum } from "./report";

export const ReportStatusEnum = z.enum([
  "PENDING",
  "IN_REVIEW",
  "VERIFIED_SCAM",
  "INSUFFICIENT_EVIDENCE",
  "REJECTED",
]);

export const InputSourceEnum = z.enum([
  "WEB_TEXT",
  "WEB_DOCUMENT",
  "TELEGRAM_BOT",
]);

export const PredictionLabelEnum = z.enum(["SCAM", "NORMAL", "UNCERTAIN"]);

async function resolveEvidenceUrl(
  keyOrUrl: string | null,
  logger: { warn: (obj: unknown, msg: string) => void },
): Promise<string | null> {
  if (!keyOrUrl) return null;
  if (keyOrUrl.startsWith("http://") || keyOrUrl.startsWith("https://")) {
    return keyOrUrl;
  }

  try {
    return await getEvidenceSignedUrl(keyOrUrl);
  } catch (error) {
    logger.warn(
      { err: error, key: keyOrUrl },
      "Failed to generate signed URL for evidence",
    );
    return null;
  }
}

function getIsoWeekStart(date: Date): string {
  const copy = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = copy.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setUTCDate(copy.getUTCDate() + diff);
  return copy.toISOString().slice(0, 10);
}

export const adminRouter = createTRPCRouter({
  // Antrean laporan masuk untuk moderasi admin
  listReports: adminProcedure
    .input(
      z.object({
        status: ReportStatusEnum.optional(),
        statuses: z.array(ReportStatusEnum).optional(),
        suspectedModus: ScamModusEnum.optional(),
        search: z.string().optional(),
        sortOrder: z.enum(["asc", "desc"]).default("desc"),
        page: z.number().min(1).default(1),
        pageSize: z.number().min(1).max(100).default(20),
      }),
    )
    .query(async ({ ctx, input }) => {
      const where = {
        deletedAt: null,
        ...(input.status
          ? { status: input.status }
          : input.statuses && input.statuses.length > 0
            ? { status: { in: input.statuses } }
            : {}),
        ...(input.suspectedModus
          ? { suspectedModus: input.suspectedModus }
          : {}),
        ...(input.search
          ? {
              content: {
                contains: input.search,
                mode: "insensitive" as const,
              },
            }
          : {}),
      };

      const [total, queueCount, rawItems] = await ctx.prisma.$transaction([
        ctx.prisma.report.count({ where }),
        ctx.prisma.report.count({
          where: {
            deletedAt: null,
            status: { in: ["PENDING", "IN_REVIEW"] },
          },
        }),
        ctx.prisma.report.findMany({
          where,
          skip: (input.page - 1) * input.pageSize,
          take: input.pageSize,
          orderBy: { createdAt: input.sortOrder },
          include: {
            reporter: {
              select: { id: true, name: true, email: true },
            },
            check: {
              select: {
                predictionLabel: true,
                confidenceScore: true,
              },
            },
            document: {
              select: {
                id: true,
                fileName: true,
              },
            },
          },
        }),
      ]);

      const items = await Promise.all(
        rawItems.map(async (item) => ({
          ...item,
          evidenceUrl: await resolveEvidenceUrl(item.evidenceUrl, ctx.logger),
        })),
      );

      return {
        items,
        total,
        queueCount,
        page: input.page,
        totalPages: Math.ceil(total / input.pageSize),
      };
    }),

  // Moderasi status laporan + simpan jejak audit ReportReview
  reviewReport: adminProcedure
    .input(
      z.object({
        reportId: z.string(),
        newStatus: ReportStatusEnum,
        suspectedModus: ScamModusEnum.optional(),
        notes: z.string().max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.prisma.report.findFirst({
        where: { id: input.reportId, deletedAt: null },
      });

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Laporan tidak ditemukan.",
        });
      }

      const [updatedReport] = await ctx.prisma.$transaction([
        ctx.prisma.report.update({
          where: { id: input.reportId },
          data: {
            status: input.newStatus,
            ...(input.suspectedModus
              ? { suspectedModus: input.suspectedModus }
              : {}),
          },
        }),
        ctx.prisma.reportReview.create({
          data: {
            reportId: input.reportId,
            reviewerId: ctx.session.user.id,
            previousStatus: existing.status,
            newStatus: input.newStatus,
            notes: input.notes ?? null,
          },
        }),
      ]);

      ctx.logger.info(
        {
          reportId: input.reportId,
          reviewerId: ctx.session.user.id,
          previousStatus: existing.status,
          newStatus: input.newStatus,
        },
        "Report moderation updated",
      );

      return updatedReport;
    }),

  // Ekspor laporan terverifikasi yang bersih untuk tim AI
  exportCleanDataset: adminProcedure.query(async ({ ctx }) => {
    return ctx.prisma.report.findMany({
      where: {
        deletedAt: null,
        status: { in: ["VERIFIED_SCAM", "REJECTED"] },
      },
      select: {
        id: true,
        content: true,
        platform: true,
        suspectedModus: true,
        status: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
    });
  }),

  // Statistik Dashboard Monitoring Penipuan (4 Kelompok Informasi)
  getDashboardStats: adminProcedure
    .input(
      z.object({
        days: z.number().min(7).max(90).default(14),
      }),
    )
    .query(async ({ ctx, input }) => {
      const sinceDate = new Date();
      sinceDate.setDate(sinceDate.getDate() - input.days);

      const [checkGroups, reportStatusGroups, modusGroups, recentChecks] =
        await Promise.all([
          // Kelompok 1: Statistik Pemeriksaan
          ctx.prisma.check.groupBy({
            by: ["predictionLabel"],
            where: { deletedAt: null },
            _count: { _all: true },
            orderBy: { predictionLabel: "asc" },
          }),
          // Kelompok 2: Statistik Laporan
          ctx.prisma.report.groupBy({
            by: ["status"],
            where: { deletedAt: null },
            _count: { _all: true },
            orderBy: { status: "asc" },
          }),
          // Kelompok 3: Statistik Modus
          ctx.prisma.report.groupBy({
            by: ["suspectedModus"],
            where: { deletedAt: null },
            _count: { _all: true },
            orderBy: { suspectedModus: "asc" },
          }),
          // Kelompok 4: Data grafik tren harian & mingguan
          ctx.prisma.check.findMany({
            where: { deletedAt: null, createdAt: { gte: sinceDate } },
            select: { createdAt: true, predictionLabel: true },
            orderBy: { createdAt: "asc" },
          }),
        ]);

      const trendMap = new Map<
        string,
        { date: string; total: number; scam: number }
      >();
      const weeklyMap = new Map<
        string,
        { week: string; total: number; scam: number }
      >();

      for (const item of recentChecks) {
        const dateKey = item.createdAt.toISOString().slice(0, 10);
        const current = trendMap.get(dateKey) ?? {
          date: dateKey,
          total: 0,
          scam: 0,
        };
        current.total += 1;
        if (item.predictionLabel === "SCAM") current.scam += 1;
        trendMap.set(dateKey, current);

        const weekKey = getIsoWeekStart(item.createdAt);
        const currentWeek = weeklyMap.get(weekKey) ?? {
          week: weekKey,
          total: 0,
          scam: 0,
        };
        currentWeek.total += 1;
        if (item.predictionLabel === "SCAM") currentWeek.scam += 1;
        weeklyMap.set(weekKey, currentWeek);
      }

      return {
        checkStats: checkGroups.map((g) => ({
          label: g.predictionLabel,
          count: g._count._all,
        })),
        reportStats: reportStatusGroups.map((g) => ({
          status: g.status,
          count: g._count._all,
        })),
        modusStats: modusGroups.map((g) => ({
          modus: g.suspectedModus,
          count: g._count._all,
        })),
        dailyTrend: Array.from(trendMap.values()),
        weeklyTrend: Array.from(weeklyMap.values()),
        historyDaysCount: trendMap.size,
      };
    }),

  // Monitoring Sistem: metrik latensi, kanal input, versi model, dan aktivitas bot
  getSystemMonitoring: adminProcedure
    .input(
      z.object({
        days: z.number().min(1).max(90).default(14),
      }),
    )
    .query(async ({ ctx, input }) => {
      const sinceDate = new Date();
      sinceDate.setDate(sinceDate.getDate() - input.days);

      const [
        sourceGroups,
        modelGroups,
        latencyRows,
        botCommandGroups,
        totalBotInteractions,
      ] = await Promise.all([
        ctx.prisma.check.groupBy({
          by: ["inputSource"],
          where: { deletedAt: null },
          _count: { _all: true },
          orderBy: { inputSource: "asc" },
        }),
        ctx.prisma.check.groupBy({
          by: ["modelVersion"],
          where: { deletedAt: null },
          _count: { _all: true },
          orderBy: { modelVersion: "asc" },
        }),
        ctx.prisma.check.findMany({
          where: {
            deletedAt: null,
            latencyMs: { not: null },
            createdAt: { gte: sinceDate },
          },
          select: { latencyMs: true, inputSource: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 500,
        }),
        ctx.prisma.botInteraction.groupBy({
          by: ["command"],
          _count: { _all: true },
          orderBy: { command: "asc" },
        }),
        ctx.prisma.botInteraction.count(),
      ]);

      const latencies = latencyRows
        .map((row) => row.latencyMs)
        .filter((val): val is number => typeof val === "number" && val >= 0)
        .sort((a, b) => a - b);

      const sampleCount = latencies.length;
      const sum = latencies.reduce((acc, val) => acc + val, 0);
      const avgMs = sampleCount > 0 ? Math.round(sum / sampleCount) : 0;
      const p95Index =
        sampleCount > 0
          ? Math.min(sampleCount - 1, Math.floor(sampleCount * 0.95))
          : 0;
      const p95Ms = sampleCount > 0 ? (latencies[p95Index] ?? 0) : 0;
      const minMs = sampleCount > 0 ? (latencies[0] ?? 0) : 0;
      const maxMs = sampleCount > 0 ? (latencies[sampleCount - 1] ?? 0) : 0;

      return {
        latencySummary: {
          sampleCount,
          avgMs,
          p95Ms,
          minMs,
          maxMs,
        },
        sourceStats: sourceGroups.map((g) => ({
          inputSource: g.inputSource,
          count: g._count._all,
        })),
        modelStats: modelGroups.map((g) => ({
          modelVersion: g.modelVersion,
          count: g._count._all,
        })),
        botCommandStats: botCommandGroups.map((g) => ({
          command: g.command,
          count: g._count._all,
        })),
        totalBotInteractions,
        runtimeConfig: {
          aiMode: (env.USE_MOCK_AI ? "MOCK" : "LIVE") as "MOCK" | "LIVE",
          aiApiConfigured: Boolean(env.AI_API_URL),
          telegramMode: env.TELEGRAM_BOT_MODE,
          telegramWebhookSecretConfigured: Boolean(env.TELEGRAM_WEBHOOK_SECRET),
          s3Configured: Boolean(
            process.env.S3_BUCKET_NAME && process.env.S3_ACCESS_KEY_ID,
          ),
        },
      };
    }),

  checkServiceHealth: adminProcedure.query(async ({ ctx }) => {
    // 1. PostgreSQL
    const checkDb = async () => {
      const start = performance.now();
      try {
        await ctx.prisma.$queryRaw`SELECT 1`;
        return {
          status: "ok" as const,
          latencyMs: Math.round(performance.now() - start),
          detail: "PostgreSQL aktif",
        };
      } catch (err) {
        return {
          status: "error" as const,
          latencyMs: Math.round(performance.now() - start),
          detail: err instanceof Error ? err.message : "Gagal terhubung ke DB",
        };
      }
    };

    // 2. FastAPI AI Service (/health)
    const checkAi = async () => {
      if (env.USE_MOCK_AI) {
        return {
          status: "mock" as const,
          latencyMs: 0,
          detail: "Mode Mock AI aktif",
        };
      }
      if (!env.AI_API_URL) {
        return {
          status: "degraded" as const,
          latencyMs: 0,
          detail: "AI_API_URL belum diset",
        };
      }

      const start = performance.now();
      try {
        const res = await fetch(new URL("/health", env.AI_API_URL), {
          headers: env.AI_API_KEY ? { "X-API-Key": env.AI_API_KEY } : undefined,
          signal: AbortSignal.timeout(3000),
        });
        return {
          status: res.ok ? ("ok" as const) : ("degraded" as const),
          latencyMs: Math.round(performance.now() - start),
          detail: `FastAPI HTTP ${res.status}`,
        };
      } catch (err) {
        return {
          status: "degraded" as const,
          latencyMs: Math.round(performance.now() - start),
          detail:
            err instanceof Error ? err.message : "Layanan AI tidak terjangkau",
        };
      }
    };

    // 3. Telegram Bot API (getMe sekalian validasi token asli)
    const checkTelegram = async () => {
      if (!env.TELEGRAM_BOT_TOKEN) {
        return {
          status: "degraded" as const,
          latencyMs: 0,
          mode: env.TELEGRAM_BOT_MODE,
          detail: "TELEGRAM_BOT_TOKEN belum diset",
        };
      }

      const start = performance.now();
      try {
        const res = await fetch(
          `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getMe`,
          { signal: AbortSignal.timeout(3000) },
        );
        const data = (await res.json()) as {
          ok?: boolean;
          result?: { username?: string };
        };
        const latencyMs = Math.round(performance.now() - start);

        if (res.ok && data.ok) {
          return {
            status: "ok" as const,
            latencyMs,
            mode: env.TELEGRAM_BOT_MODE,
            detail: `@${data.result?.username ?? "bot"} · Mode ${env.TELEGRAM_BOT_MODE}`,
          };
        }

        return {
          status: "degraded" as const,
          latencyMs,
          mode: env.TELEGRAM_BOT_MODE,
          detail: `Token ditolak (HTTP ${res.status})`,
        };
      } catch (err) {
        return {
          status: "degraded" as const,
          latencyMs: Math.round(performance.now() - start),
          mode: env.TELEGRAM_BOT_MODE,
          detail:
            err instanceof Error ? err.message : "Telegram API gagal dijangkau",
        };
      }
    };

    const [database, aiService, telegram, storage] = await Promise.all([
      checkDb(),
      checkAi(),
      checkTelegram(),
      checkS3Health(),
    ]);

    return {
      checkedAt: new Date(),
      database,
      aiService,
      telegram,
      storage,
    };
  }),

  // Daftar log pemeriksaan terbaru lintas Web & Bot Telegram
  listChecks: adminProcedure
    .input(
      z.object({
        search: z.string().optional(),
        inputSource: InputSourceEnum.optional(),
        predictionLabel: PredictionLabelEnum.optional(),
        page: z.number().min(1).default(1),
        pageSize: z.number().min(1).max(50).default(15),
      }),
    )
    .query(async ({ ctx, input }) => {
      const where = {
        deletedAt: null,
        ...(input.inputSource ? { inputSource: input.inputSource } : {}),
        ...(input.predictionLabel
          ? { predictionLabel: input.predictionLabel }
          : {}),
        ...(input.search
          ? {
              OR: [
                {
                  content: {
                    contains: input.search,
                    mode: "insensitive" as const,
                  },
                },
                {
                  document: {
                    fileName: {
                      contains: input.search,
                      mode: "insensitive" as const,
                    },
                  },
                },
                {
                  botInteraction: {
                    telegramUsername: {
                      contains: input.search,
                      mode: "insensitive" as const,
                    },
                  },
                },
              ],
            }
          : {}),
      };

      const [total, items] = await ctx.prisma.$transaction([
        ctx.prisma.check.count({ where }),
        ctx.prisma.check.findMany({
          where,
          skip: (input.page - 1) * input.pageSize,
          take: input.pageSize,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            inputSource: true,
            content: true,
            predictionLabel: true,
            confidenceScore: true,
            modelVersion: true,
            latencyMs: true,
            createdAt: true,
            user: {
              select: { id: true, name: true, email: true },
            },
            document: {
              select: { id: true, fileName: true },
            },
            report: {
              select: { id: true, status: true },
            },
            botInteraction: {
              select: { telegramUsername: true, command: true },
            },
          },
        }),
      ]);

      return {
        items,
        total,
        page: input.page,
        totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
      };
    }),

  // Daftar pengguna & kontrol akses administrator
  listUsers: adminProcedure
    .input(
      z.object({
        search: z.string().optional(),
        role: z.enum(["all", "admin", "user"]).default("all"),
        status: z.enum(["all", "active", "banned"]).default("all"),
        page: z.number().min(1).default(1),
        pageSize: z.number().min(1).max(50).default(15),
      }),
    )
    .query(async ({ ctx, input }) => {
      const where = {
        deletedAt: null,
        ...(input.role !== "all" ? { role: input.role } : {}),
        ...(input.status === "banned"
          ? { banned: true }
          : input.status === "active"
            ? { OR: [{ banned: false }, { banned: null }] }
            : {}),
        ...(input.search
          ? {
              OR: [
                {
                  name: {
                    contains: input.search,
                    mode: "insensitive" as const,
                  },
                },
                {
                  email: {
                    contains: input.search,
                    mode: "insensitive" as const,
                  },
                },
              ],
            }
          : {}),
      };

      const [total, items, totalUsers, totalAdmins, totalBanned] =
        await Promise.all([
          ctx.prisma.user.count({ where }),
          ctx.prisma.user.findMany({
            where,
            skip: (input.page - 1) * input.pageSize,
            take: input.pageSize,
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              name: true,
              email: true,
              image: true,
              role: true,
              banned: true,
              banReason: true,
              createdAt: true,
              _count: {
                select: {
                  checks: true,
                  reports: true,
                  reportReviews: true,
                },
              },
            },
          }),
          ctx.prisma.user.count({ where: { deletedAt: null } }),
          ctx.prisma.user.count({ where: { deletedAt: null, role: "admin" } }),
          ctx.prisma.user.count({ where: { deletedAt: null, banned: true } }),
        ]);

      return {
        items,
        total,
        page: input.page,
        totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
        summary: {
          totalUsers,
          totalAdmins,
          totalBanned,
        },
      };
    }),

  // Ubah role pengguna (user <-> admin)
  updateUserRole: adminProcedure
    .input(
      z.object({
        userId: z.string(),
        role: z.enum(["user", "admin"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (ctx.session.user.id === input.userId && input.role !== "admin") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Anda tidak dapat menurunkan role akun sendiri.",
        });
      }

      const existing = await ctx.prisma.user.findFirst({
        where: { id: input.userId, deletedAt: null },
        select: { id: true, role: true },
      });

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Pengguna tidak ditemukan.",
        });
      }

      const updated = await ctx.prisma.user.update({
        where: { id: input.userId },
        data: { role: input.role },
        select: { id: true, name: true, email: true, role: true },
      });

      ctx.logger.info(
        {
          targetUserId: input.userId,
          actorId: ctx.session.user.id,
          newRole: input.role,
        },
        "User role updated by admin",
      );

      return updated;
    }),

  // Batasi / aktifkan kembali akun pengguna dan cabut sesi aktif saat dibatasi
  toggleUserBan: adminProcedure
    .input(
      z.object({
        userId: z.string(),
        banned: z.boolean(),
        banReason: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (ctx.session.user.id === input.userId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Anda tidak dapat membatasi akun Anda sendiri.",
        });
      }

      const existing = await ctx.prisma.user.findFirst({
        where: { id: input.userId, deletedAt: null },
        select: { id: true },
      });

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Pengguna tidak ditemukan.",
        });
      }

      const [updated] = await ctx.prisma.$transaction([
        ctx.prisma.user.update({
          where: { id: input.userId },
          data: {
            banned: input.banned,
            banReason: input.banned ? input.banReason?.trim() || null : null,
          },
          select: {
            id: true,
            name: true,
            email: true,
            banned: true,
            banReason: true,
          },
        }),
        ...(input.banned
          ? [
              ctx.prisma.session.deleteMany({
                where: { userId: input.userId },
              }),
            ]
          : []),
      ]);

      ctx.logger.info(
        {
          targetUserId: input.userId,
          actorId: ctx.session.user.id,
          banned: input.banned,
        },
        "User ban status updated by admin",
      );

      return updated;
    }),
});
