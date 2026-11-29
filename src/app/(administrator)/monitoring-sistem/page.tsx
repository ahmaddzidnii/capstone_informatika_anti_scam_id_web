"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FaTelegramPlane } from "react-icons/fa";
import {
  LuActivity,
  LuBot,
  LuChevronLeft,
  LuChevronRight,
  LuCircleAlert,
  LuCpu,
  LuDatabase,
  LuExternalLink,
  LuHardDrive,
  LuLoaderCircle,
  LuRefreshCw,
  LuRotateCcw,
  LuSearch,
} from "react-icons/lu";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import {
  formatConfidencePercent,
  formatDateTimeId,
  INPUT_SOURCE_LABEL,
  type InputSourceValue,
  PREDICTION_LABEL_META,
  type PredictionLabelValue,
} from "@/features/admin/constants";
import { useTRPC } from "@/trpc/client";

const PAGE_SIZE = 10;

const SOURCE_FILTER_ITEMS = [
  { value: "semua", label: "Semua Sumber" },
  { value: "WEB_TEXT", label: "Web (Teks)" },
  { value: "WEB_DOCUMENT", label: "Web (Dokumen)" },
  { value: "TELEGRAM_BOT", label: "Telegram Bot" },
];

const LABEL_FILTER_ITEMS = [
  { value: "semua", label: "Semua Hasil" },
  { value: "SCAM", label: "Indikasi Penipuan" },
  { value: "NORMAL", label: "Pesan Normal" },
  { value: "UNCERTAIN", label: "Belum Pasti" },
];

const botChartConfig = {
  count: {
    label: "Jumlah Perintah",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

function StatusPill({
  status,
}: {
  status: "ok" | "mock" | "degraded" | "error" | "unconfigured";
}) {
  if (status === "ok") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      >
        Aktif
      </Badge>
    );
  }
  if (status === "mock") {
    return (
      <Badge
        variant="outline"
        className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
      >
        Mode Mock
      </Badge>
    );
  }
  if (status === "unconfigured") {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        Belum Dikonfigurasi
      </Badge>
    );
  }
  return <Badge variant="destructive">Gangguan</Badge>;
}

export default function MonitoringSistemPage() {
  const trpc = useTRPC();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("semua");
  const [labelFilter, setLabelFilter] = useState("semua");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== debouncedSearch) {
        setDebouncedSearch(searchInput);
        setCurrentPage(1);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  const monitoringQuery = useQuery(
    trpc.admin.getSystemMonitoring.queryOptions({ days: 14 }),
  );

  const checksQuery = useQuery(
    trpc.admin.listChecks.queryOptions({
      page: currentPage,
      pageSize: PAGE_SIZE,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(sourceFilter !== "semua"
        ? { inputSource: sourceFilter as InputSourceValue }
        : {}),
      ...(labelFilter !== "semua"
        ? { predictionLabel: labelFilter as PredictionLabelValue }
        : {}),
    }),
  );

  const healthMutation = useMutation({
    ...trpc.admin.checkServiceHealth.mutationOptions(),
    onSuccess: (res) => {
      toast.add({
        type: "success",
        title: "Pemeriksaan konektivitas selesai",
        description: `Database ${res.database.latencyMs} ms · AI ${res.aiService.status.toUpperCase()}`,
      });
    },
    onError: (err) => {
      toast.add({
        type: "error",
        title: "Gagal menguji konektivitas",
        description: err.message || "Terjadi kesalahan pada pemeriksaan.",
      });
    },
  });

  const monitoring = monitoringQuery.data;
  const isMonitoringLoading = monitoringQuery.isLoading;
  const checksData = checksQuery.data;
  const isChecksLoading = checksQuery.isLoading;
  const activeHealth = healthMutation.data ?? null;

  const totalSourceChecks = (monitoring?.sourceStats ?? []).reduce(
    (sum, s) => sum + s.count,
    0,
  );

  const isFiltered =
    debouncedSearch !== "" ||
    sourceFilter !== "semua" ||
    labelFilter !== "semua";

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header Judul + Uji Konektivitas */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-bold text-2xl tracking-tight sm:text-3xl">
            Monitoring Sistem &amp; Konektivitas
          </h1>
          <p className="text-muted-foreground text-sm">
            Pemantauan latensi layanan AI, status integrasi komponen, trafik
            kanal Web vs Telegram Bot, serta log pemeriksaan.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => healthMutation.mutate()}
          disabled={healthMutation.isPending}
          className="gap-2 self-start sm:self-auto"
        >
          {healthMutation.isPending ? (
            <LuLoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <LuRefreshCw className="h-4 w-4" />
          )}
          Uji Konektivitas Layanan
        </Button>
      </div>

      {monitoringQuery.isError && (
        <Alert variant="destructive">
          <LuCircleAlert className="h-4 w-4" />
          <AlertTitle>Gagal memuat metrik monitoring</AlertTitle>
          <AlertDescription>
            {monitoringQuery.error?.message ??
              "Terjadi kesalahan saat membaca metrik sistem."}
          </AlertDescription>
        </Alert>
      )}

      {/* Bagian 1: Status Konektivitas & Konfigurasi Layanan */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-foreground text-sm">
            1. Status Komponen &amp; Konfigurasi Layanan
          </h2>
          {activeHealth && (
            <span className="text-muted-foreground text-xs">
              Diperiksa pada {formatDateTimeId(activeHealth.checkedAt)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Database */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="flex items-center gap-2 font-medium text-sm">
                <LuDatabase className="h-4 w-4 text-primary" />
                Database
              </CardTitle>
              <StatusPill status={activeHealth?.database.status ?? "ok"} />
            </CardHeader>
            <CardContent className="space-y-1">
              <p className="font-semibold text-sm">PostgreSQL + Prisma</p>
              <p className="text-muted-foreground text-xs">
                {activeHealth
                  ? `${activeHealth.database.detail} (${activeHealth.database.latencyMs} ms)`
                  : "Klik Uji Konektivitas untuk ping DB langsung"}
              </p>
            </CardContent>
          </Card>

          {/* AI Service */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="flex items-center gap-2 font-medium text-sm">
                <LuCpu className="h-4 w-4 text-primary" />
                Layanan AI
              </CardTitle>
              <StatusPill
                status={
                  activeHealth?.aiService.status ??
                  (monitoring?.runtimeConfig.aiMode === "MOCK" ? "mock" : "ok")
                }
              />
            </CardHeader>
            <CardContent className="space-y-1">
              <p className="font-semibold text-sm">
                {monitoring?.runtimeConfig.aiMode === "MOCK"
                  ? "Rule-based Mock AI"
                  : "FastAPI Model Serving"}
              </p>
              <p className="text-muted-foreground text-xs">
                {activeHealth
                  ? `${activeHealth.aiService.detail}${activeHealth.aiService.latencyMs > 0 ? ` (${activeHealth.aiService.latencyMs} ms)` : ""}`
                  : monitoring?.runtimeConfig.aiApiConfigured
                    ? "Endpoint AI_API_URL terkonfigurasi"
                    : "AI_API_URL belum diset"}
              </p>
            </CardContent>
          </Card>

          {/* Telegram Bot */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="flex items-center gap-2 font-medium text-sm">
                <FaTelegramPlane className="h-4 w-4 text-primary" />
                Bot Telegram
              </CardTitle>
              <StatusPill status={activeHealth?.telegram.status ?? "ok"} />
            </CardHeader>
            <CardContent className="space-y-1">
              <p className="font-semibold text-sm capitalize">
                Mode {monitoring?.runtimeConfig.telegramMode ?? "polling"}
              </p>
              <p className="text-muted-foreground text-xs">
                {activeHealth
                  ? activeHealth.telegram.detail
                  : monitoring?.runtimeConfig.telegramWebhookSecretConfigured
                    ? "Webhook secret terkonfigurasi"
                    : "Menggunakan token bot grammY"}
              </p>
            </CardContent>
          </Card>

          {/* S3 Storage */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="flex items-center gap-2 font-medium text-sm">
                <LuHardDrive className="h-4 w-4 text-primary" />
                Storage Bukti
              </CardTitle>
              <StatusPill
                status={
                  activeHealth?.storage.status ??
                  (monitoring?.runtimeConfig.s3Configured
                    ? "ok"
                    : "unconfigured")
                }
              />
            </CardHeader>
            <CardContent className="space-y-1">
              <p className="font-semibold text-sm">S3 Object Storage</p>
              <p className="text-muted-foreground text-xs">
                {activeHealth
                  ? activeHealth.storage.detail
                  : monitoring?.runtimeConfig.s3Configured
                    ? "Signed URL untuk bukti laporan siap"
                    : "Variabel S3 belum diset"}
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Bagian 2: Metrik Latensi & Kanal */}
      <section className="space-y-3">
        <h2 className="font-semibold text-foreground text-sm">
          2. Performa Latensi &amp; Distribusi Kanal (14 Hari Terakhir)
        </h2>

        {isMonitoringLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton
              <Skeleton key={idx} className="h-24 rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Rata-rata Latensi
                </CardTitle>
                <LuActivity className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <p className="font-bold text-3xl tabular-nums">
                  {monitoring?.latencySummary.avgMs ?? 0} ms
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  Dari {monitoring?.latencySummary.sampleCount ?? 0} sampel
                  pemeriksaan
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Persentil 95 (P95)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-bold text-3xl tabular-nums">
                  {monitoring?.latencySummary.p95Ms ?? 0} ms
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  Batas latensi 95% permintaan
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Min / Maks Latensi
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-bold text-2xl tabular-nums">
                  {monitoring?.latencySummary.minMs ?? 0} /{" "}
                  {monitoring?.latencySummary.maxMs ?? 0} ms
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  Rentang respons end-to-end
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="font-medium text-muted-foreground text-sm">
                  Interaksi Bot Telegram
                </CardTitle>
                <LuBot className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <p className="font-bold text-3xl tabular-nums">
                  {(monitoring?.totalBotInteractions ?? 0).toLocaleString(
                    "id-ID",
                  )}
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  Total log perintah bot tercatat
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Breakdown Sumber & Perintah Bot */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="font-semibold text-base">
                Distribusi Sumber &amp; Versi Model AI
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <p className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
                  Kanal Input Pemeriksaan
                </p>
                {(monitoring?.sourceStats ?? []).length === 0 ? (
                  <p className="text-muted-foreground text-xs">
                    Belum ada data pemeriksaan.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {(monitoring?.sourceStats ?? []).map((item) => {
                      const pct =
                        totalSourceChecks > 0
                          ? Math.round((item.count / totalSourceChecks) * 100)
                          : 0;
                      return (
                        <div key={item.inputSource} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium">
                              {INPUT_SOURCE_LABEL[
                                item.inputSource as InputSourceValue
                              ] ?? item.inputSource}
                            </span>
                            <span className="text-muted-foreground tabular-nums">
                              {item.count.toLocaleString("id-ID")} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2 border-t pt-4">
                <p className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
                  Versi Model yang Aktif Dipakai
                </p>
                <div className="flex flex-wrap gap-2">
                  {(monitoring?.modelStats ?? []).map((m) => (
                    <Badge
                      key={m.modelVersion}
                      variant="secondary"
                      className="gap-1.5 font-mono text-xs"
                    >
                      <span>{m.modelVersion}</span>
                      <span className="text-muted-foreground">· {m.count}</span>
                    </Badge>
                  ))}
                  {(monitoring?.modelStats ?? []).length === 0 && (
                    <span className="text-muted-foreground text-xs">
                      Belum ada riwayat model.
                    </span>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-semibold text-base">
                Statistik Perintah Bot Telegram
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isMonitoringLoading ? (
                <Skeleton className="h-[220px] w-full rounded-lg" />
              ) : (monitoring?.botCommandStats ?? []).length === 0 ? (
                <div className="flex h-[220px] items-center justify-center rounded-lg border border-dashed text-center text-muted-foreground text-sm">
                  Belum ada log perintah Bot Telegram.
                </div>
              ) : (
                <ChartContainer
                  config={botChartConfig}
                  className="h-[220px] w-full"
                >
                  <BarChart
                    data={monitoring?.botCommandStats ?? []}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                    <YAxis
                      dataKey="command"
                      type="category"
                      tickLine={false}
                      axisLine={false}
                      width={80}
                      tick={{ fontSize: 12 }}
                    />
                    <XAxis type="number" hide allowDecimals={false} />
                    <ChartTooltip
                      cursor={false}
                      content={<ChartTooltipContent hideLabel />}
                    />
                    <Bar
                      dataKey="count"
                      fill="var(--color-count)"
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

      {/* Bagian 3: Log Pemeriksaan Terbaru */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-foreground text-sm">
            3. Log Pemeriksaan Terbaru ({checksData?.total ?? 0})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <LuSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari pesan / username..."
                className="h-9 pl-9 text-xs"
              />
            </div>

            <Select
              items={SOURCE_FILTER_ITEMS}
              value={sourceFilter}
              onValueChange={(val) => {
                if (val) {
                  setSourceFilter(val);
                  setCurrentPage(1);
                }
              }}
            >
              <SelectTrigger className="h-9 w-full text-xs sm:w-[165px]">
                <SelectValue placeholder="Sumber" />
              </SelectTrigger>
              <SelectContent>
                {SOURCE_FILTER_ITEMS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={LABEL_FILTER_ITEMS}
              value={labelFilter}
              onValueChange={(val) => {
                if (val) {
                  setLabelFilter(val);
                  setCurrentPage(1);
                }
              }}
            >
              <SelectTrigger className="h-9 w-full text-xs sm:w-[175px]">
                <SelectValue placeholder="Hasil AI" />
              </SelectTrigger>
              <SelectContent>
                {LABEL_FILTER_ITEMS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {isFiltered && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedSearch("");
                  setSourceFilter("semua");
                  setLabelFilter("semua");
                  setCurrentPage(1);
                }}
                className="h-9 gap-1 text-muted-foreground text-xs"
              >
                <LuRotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>

        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="whitespace-nowrap">Waktu</TableHead>
                    <TableHead>Sumber</TableHead>
                    <TableHead>Pengguna</TableHead>
                    <TableHead>Ringkasan Konten / File</TableHead>
                    <TableHead>Prediksi AI</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead className="text-right">Latensi</TableHead>
                    <TableHead className="text-right">Detail</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isChecksLoading ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton
                      <TableRow key={idx}>
                        <TableCell colSpan={8}>
                          <Skeleton className="h-8 w-full" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : !checksData || checksData.items.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="h-24 text-center text-muted-foreground text-sm"
                      >
                        Belum ada log pemeriksaan yang sesuai dengan filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    checksData.items.map((item) => {
                      const predMeta =
                        PREDICTION_LABEL_META[
                          item.predictionLabel as PredictionLabelValue
                        ];
                      const actor = item.botInteraction?.telegramUsername
                        ? `@${item.botInteraction.telegramUsername}`
                        : (item.user?.name ?? "Tamu (Guest)");
                      const snippet =
                        item.document?.fileName ??
                        item.content ??
                        "Konten tidak disimpan";

                      return (
                        <TableRow key={item.id}>
                          <TableCell className="whitespace-nowrap text-muted-foreground text-xs">
                            {formatDateTimeId(item.createdAt)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge variant="outline" className="text-[11px]">
                              {INPUT_SOURCE_LABEL[
                                item.inputSource as InputSourceValue
                              ] ?? item.inputSource}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {actor}
                          </TableCell>
                          <TableCell className="max-w-[220px] truncate text-xs">
                            {snippet}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge
                              variant="outline"
                              className={predMeta?.badgeClass}
                            >
                              {predMeta?.shortLabel ?? item.predictionLabel} (
                              {formatConfidencePercent(
                                item.confidenceScore,
                                item.predictionLabel,
                              )}
                              %)
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-muted-foreground text-xs">
                            {item.modelVersion}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right font-mono text-xs tabular-nums">
                            {item.latencyMs !== null
                              ? `${item.latencyMs} ms`
                              : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <Link
                              href={`/checks/${item.id}/results`}
                              target="_blank"
                              className="inline-flex items-center gap-1 font-medium text-primary text-xs hover:underline"
                            >
                              Buka
                              <LuExternalLink className="h-3 w-3" />
                            </Link>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {checksData && checksData.totalPages > 1 && (
              <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                <p className="text-muted-foreground text-xs">
                  Halaman {checksData.page} dari {checksData.totalPages}
                </p>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    disabled={checksData.page <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Halaman sebelumnya"
                  >
                    <LuChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    disabled={checksData.page >= checksData.totalPages}
                    onClick={() =>
                      setCurrentPage((p) =>
                        Math.min(checksData.totalPages, p + 1),
                      )
                    }
                    aria-label="Halaman berikutnya"
                  >
                    <LuChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
