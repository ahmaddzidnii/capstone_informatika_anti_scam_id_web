"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  LuArrowRight,
  LuCircleAlert,
  LuCircleCheck,
  LuCircleHelp,
  LuClock,
  LuFileCheck2,
  LuFileWarning,
  LuInfo,
  LuRefreshCw,
  LuShieldAlert,
  LuTriangleAlert,
} from "react-icons/lu";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatShortDateId,
  SCAM_MODUS_LABEL,
  type ScamModusValue,
} from "@/features/admin/constants";
import { useTRPC } from "@/trpc/client";

const DAY_RANGE_OPTIONS = [
  { value: "7", label: "7 Hari Terakhir" },
  { value: "14", label: "14 Hari Terakhir" },
  { value: "30", label: "30 Hari Terakhir" },
  { value: "90", label: "90 Hari Terakhir" },
];

const TREND_GRANULARITY_OPTIONS = [
  { value: "harian", label: "Harian" },
  { value: "mingguan", label: "Mingguan" },
];

const trendChartConfig = {
  total: {
    label: "Total Pemeriksaan",
    color: "var(--chart-2)",
  },
  scam: {
    label: "Indikasi Penipuan",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

const modusChartConfig = {
  total: {
    label: "Jumlah Laporan",
    color: "var(--primary)",
  },
} satisfies ChartConfig;

function formatPercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

export default function AdminDashboardPage() {
  const trpc = useTRPC();

  const [daysRange, setDaysRange] = useState("14");
  const [trendGranularity, setTrendGranularity] = useState<
    "harian" | "mingguan"
  >("harian");

  const statsQuery = useQuery(
    trpc.admin.getDashboardStats.queryOptions({
      days: Number(daysRange),
    }),
  );

  const stats = statsQuery.data;
  const isLoading = statsQuery.isLoading;
  const isError = statsQuery.isError;

  const {
    totalChecks,
    scamChecks,
    normalChecks,
    uncertainChecks,
    totalReports,
    pendingModeration,
    verifiedScamReports,
    rejectedOrInsufficientReports,
    trendSeries,
    modusSeries,
    historyDaysCount,
  } = useMemo(() => {
    const checkMap = new Map<string, number>();
    for (const item of stats?.checkStats ?? []) {
      checkMap.set(item.label, item.count);
    }

    const scam = checkMap.get("SCAM") ?? 0;
    const normal = checkMap.get("NORMAL") ?? 0;
    const uncertain = checkMap.get("UNCERTAIN") ?? 0;
    const checksTotal = scam + normal + uncertain;

    const reportMap = new Map<string, number>();
    for (const item of stats?.reportStats ?? []) {
      reportMap.set(item.status, item.count);
    }

    const pending =
      (reportMap.get("PENDING") ?? 0) + (reportMap.get("IN_REVIEW") ?? 0);
    const verified = reportMap.get("VERIFIED_SCAM") ?? 0;
    const rejectedOrInsufficient =
      (reportMap.get("REJECTED") ?? 0) +
      (reportMap.get("INSUFFICIENT_EVIDENCE") ?? 0);
    const reportsTotal = pending + verified + rejectedOrInsufficient;

    const rawDaily = stats?.dailyTrend ?? [];
    const rawWeekly = stats?.weeklyTrend ?? [];

    const series =
      trendGranularity === "harian"
        ? rawDaily.map((d) => ({
            label: formatShortDateId(d.date),
            total: d.total,
            scam: d.scam,
          }))
        : rawWeekly.map((w) => ({
            label: `Mgg ${formatShortDateId(w.week)}`,
            total: w.total,
            scam: w.scam,
          }));

    const modus = (stats?.modusStats ?? [])
      .map((m) => ({
        modusKey: m.modus,
        modus: SCAM_MODUS_LABEL[m.modus as ScamModusValue] ?? m.modus,
        total: m.count,
      }))
      .sort((a, b) => b.total - a.total);

    return {
      totalChecks: checksTotal,
      scamChecks: scam,
      normalChecks: normal,
      uncertainChecks: uncertain,
      totalReports: reportsTotal,
      pendingModeration: pending,
      verifiedScamReports: verified,
      rejectedOrInsufficientReports: rejectedOrInsufficient,
      trendSeries: series,
      modusSeries: modus,
      historyDaysCount: stats?.historyDaysCount ?? rawDaily.length,
    };
  }, [stats, trendGranularity]);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header Judul + Kontrol Rentang */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-bold text-2xl tracking-tight sm:text-3xl">
            Dashboard Monitoring Penipuan
          </h1>
          <p className="text-muted-foreground text-sm">
            Statistik pemeriksaan AI, status moderasi laporan, distribusi modus,
            dan tren aktivitas aktual.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Select
            items={DAY_RANGE_OPTIONS}
            value={daysRange}
            onValueChange={(val) => {
              if (val) setDaysRange(val);
            }}
          >
            <SelectTrigger className="h-9 w-[170px] text-xs">
              <SelectValue placeholder="Pilih rentang" />
            </SelectTrigger>
            <SelectContent>
              {DAY_RANGE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-9 w-9"
            disabled={statsQuery.isFetching}
            onClick={() => void statsQuery.refetch()}
            aria-label="Muat ulang statistik"
          >
            <LuRefreshCw
              className={`h-4 w-4 ${statsQuery.isFetching ? "animate-spin" : ""}`}
            />
          </Button>
        </div>
      </div>

      {isError && (
        <Alert variant="destructive">
          <LuCircleAlert className="h-4 w-4" />
          <AlertTitle>Gagal memuat statistik dashboard</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {statsQuery.error?.message ??
                "Terjadi kendala saat mengambil data dari database."}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void statsQuery.refetch()}
            >
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Kelompok 1: Statistik Pemeriksaan (Prediksi AI) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-foreground text-sm">
            1. Statistik Pemeriksaan Pesan &amp; Dokumen (Prediksi AI)
          </h2>
          <Badge variant="outline" className="font-normal text-xs">
            Indikasi Model AI (Bukan Verifikasi Final)
          </Badge>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton placeholders
              <Skeleton key={idx} className="h-28 rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Total Pemeriksaan
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="font-bold text-3xl tabular-nums tracking-tight">
                  {totalChecks.toLocaleString("id-ID")}
                </p>
                <p className="text-muted-foreground text-xs">
                  Seluruh pemeriksaan aktif
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Indikasi Penipuan
                </CardTitle>
                <LuTriangleAlert className="h-4 w-4 text-destructive" />
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="font-bold text-3xl tabular-nums tracking-tight">
                  {scamChecks.toLocaleString("id-ID")}
                </p>
                <p className="text-muted-foreground text-xs">
                  {formatPercent(scamChecks, totalChecks)} dari total
                  pemeriksaan
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Pesan Normal
                </CardTitle>
                <LuCircleCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="font-bold text-3xl tabular-nums tracking-tight">
                  {normalChecks.toLocaleString("id-ID")}
                </p>
                <p className="text-muted-foreground text-xs">
                  {formatPercent(normalChecks, totalChecks)} dari total
                  pemeriksaan
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Belum Dapat Dipastikan
                </CardTitle>
                <LuCircleHelp className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="font-bold text-3xl tabular-nums tracking-tight">
                  {uncertainChecks.toLocaleString("id-ID")}
                </p>
                <p className="text-muted-foreground text-xs">
                  {formatPercent(uncertainChecks, totalChecks)} butuh cek manual
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </section>

      {/* Kelompok 2: Statistik Laporan (Moderasi Admin) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-foreground text-sm">
              2. Statistik Laporan &amp; Moderasi Administrator
            </h2>
            <Badge
              variant="secondary"
              className="font-medium text-[11px] text-foreground"
            >
              AI ≠ Verifikasi Admin
            </Badge>
          </div>

          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 text-primary text-xs"
            nativeButton={false}
            render={
              <Link href="/moderasi-laporan">
                Buka Antrean Moderasi
                <LuArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton placeholders
              <Skeleton key={idx} className="h-28 rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Total Laporan Masuk
                </CardTitle>
                <LuShieldAlert className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="font-bold text-3xl tabular-nums tracking-tight">
                  {totalReports.toLocaleString("id-ID")}
                </p>
                <p className="text-muted-foreground text-xs">
                  Dari Web &amp; Bot Telegram
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Menunggu Moderasi
                </CardTitle>
                <LuClock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="font-bold text-3xl tabular-nums tracking-tight">
                  {pendingModeration.toLocaleString("id-ID")}
                </p>
                <p className="text-muted-foreground text-xs">
                  Status Pending &amp; Sedang Ditinjau
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Terverifikasi Penipuan
                </CardTitle>
                <LuFileCheck2 className="h-4 w-4 text-destructive" />
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="font-bold text-3xl tabular-nums tracking-tight">
                  {verifiedScamReports.toLocaleString("id-ID")}
                </p>
                <p className="text-muted-foreground text-xs">
                  Siap untuk dataset pelatihan AI
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Ditolak / Kurang Bukti
                </CardTitle>
                <LuFileWarning className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="font-bold text-3xl tabular-nums tracking-tight">
                  {rejectedOrInsufficientReports.toLocaleString("id-ID")}
                </p>
                <p className="text-muted-foreground text-xs">
                  Bukan penipuan atau bukti belum cukup
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </section>

      {/* Kelompok 3 & 4: Visualisasi Tren & Statistik Modus */}
      <section className="space-y-3">
        <h2 className="font-semibold text-foreground text-sm">
          3 &amp; 4. Grafik Tren Pemeriksaan dan Distribusi Modus Penipuan
        </h2>

        {!isLoading && historyDaysCount > 0 && historyDaysCount < 7 && (
          <Alert>
            <LuInfo className="h-4 w-4" />
            <AlertTitle>Catatan Data Historis Terbatas</AlertTitle>
            <AlertDescription>
              Saat ini baru tersedia {historyDaysCount} hari data pemeriksaan
              aktif. Grafik di bawah menampilkan statistik aktual tersimpan dan
              belum dapat menyimpulkan tren peningkatan penipuan secara umum.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Grafik Kiri: Tren Pemeriksaan */}
          <Card className="flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-4">
              <div>
                <CardTitle className="font-semibold text-base">
                  Tren Pemeriksaan
                </CardTitle>
                <p className="mt-0.5 text-muted-foreground text-xs">
                  Total pemeriksaan vs terdeteksi indikasi penipuan
                </p>
              </div>

              <Select
                items={TREND_GRANULARITY_OPTIONS}
                value={trendGranularity}
                onValueChange={(val) => {
                  if (val === "harian" || val === "mingguan") {
                    setTrendGranularity(val);
                  }
                }}
              >
                <SelectTrigger className="h-8 w-[125px] text-xs">
                  <SelectValue placeholder="Granularitas" />
                </SelectTrigger>
                <SelectContent>
                  {TREND_GRANULARITY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardHeader>

            <CardContent className="flex-1 pt-2">
              {isLoading ? (
                <Skeleton className="h-[260px] w-full rounded-lg" />
              ) : trendSeries.length === 0 ? (
                <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed text-center text-muted-foreground text-sm">
                  Belum ada data pemeriksaan pada rentang waktu ini.
                </div>
              ) : (
                <ChartContainer
                  config={trendChartConfig}
                  className="h-[260px] w-full"
                >
                  <AreaChart
                    data={trendSeries}
                    margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="fillTotal"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="var(--color-total)"
                          stopOpacity={0.25}
                        />
                        <stop
                          offset="95%"
                          stopColor="var(--color-total)"
                          stopOpacity={0.0}
                        />
                      </linearGradient>
                      <linearGradient id="fillScam" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor="var(--color-scam)"
                          stopOpacity={0.3}
                        />
                        <stop
                          offset="95%"
                          stopColor="var(--color-scam)"
                          stopOpacity={0.0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={40}
                      allowDecimals={false}
                    />
                    <ChartTooltip
                      cursor={false}
                      content={<ChartTooltipContent indicator="line" />}
                    />
                    <Area
                      dataKey="total"
                      type="monotone"
                      fill="url(#fillTotal)"
                      stroke="var(--color-total)"
                      strokeWidth={2}
                    />
                    <Area
                      dataKey="scam"
                      type="monotone"
                      fill="url(#fillScam)"
                      stroke="var(--color-scam)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>

          {/* Grafik Kanan: Statistik Modus Penipuan */}
          <Card className="flex flex-col">
            <CardHeader className="pb-4">
              <CardTitle className="font-semibold text-base">
                Statistik Modus Penipuan (Laporan)
              </CardTitle>
              <p className="mt-0.5 text-muted-foreground text-xs">
                Distribusi kategori modus dari laporan pengguna &amp; hasil
                pelabelan admin
              </p>
            </CardHeader>

            <CardContent className="flex-1 pt-2">
              {isLoading ? (
                <Skeleton className="h-[260px] w-full rounded-lg" />
              ) : modusSeries.length === 0 ? (
                <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed text-center text-muted-foreground text-sm">
                  Belum ada laporan masuk untuk menampilkan statistik modus.
                </div>
              ) : (
                <ChartContainer
                  config={modusChartConfig}
                  className="h-[260px] w-full"
                >
                  <BarChart
                    data={modusSeries}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                    <YAxis
                      dataKey="modus"
                      type="category"
                      tickLine={false}
                      axisLine={false}
                      width={145}
                      tick={{ fontSize: 12 }}
                    />
                    <XAxis type="number" hide allowDecimals={false} />
                    <ChartTooltip
                      cursor={false}
                      content={<ChartTooltipContent hideLabel />}
                    />
                    <Bar
                      dataKey="total"
                      fill="var(--color-total)"
                      radius={[0, 6, 6, 0]}
                      barSize={20}
                    />
                  </BarChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
