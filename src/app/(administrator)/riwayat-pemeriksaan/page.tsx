"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { Suspense, useEffect, useState } from "react";
import {
  LuChevronLeft,
  LuChevronRight,
  LuExternalLink,
  LuLoaderCircle,
  LuRefreshCw,
  LuRotateCcw,
  LuSearch,
} from "react-icons/lu";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  XAxis,
  YAxis,
} from "recharts";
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
  type InputSourceValue,
  PREDICTION_LABEL_META,
  type PredictionLabelValue,
} from "@/features/admin/constants";
import { useTRPC } from "@/trpc/client";

const PAGE_SIZE = 10;

const SOURCE_VALUES = [
  "semua",
  "WEB_TEXT",
  "WEB_DOCUMENT",
  "TELEGRAM_BOT",
] as const;

const LABEL_VALUES = ["semua", "SCAM", "NORMAL", "UNCERTAIN"] as const;

const SOURCE_LABELS: Record<InputSourceValue, string> = {
  WEB_TEXT: "Cek Teks via Web",
  WEB_DOCUMENT: "Cek Dokumen via Web",
  TELEGRAM_BOT: "Bot Telegram",
};

const SOURCE_FILTER_ITEMS = [
  { value: "semua", label: "Semua Sumber" },
  { value: "WEB_TEXT", label: SOURCE_LABELS.WEB_TEXT },
  { value: "WEB_DOCUMENT", label: SOURCE_LABELS.WEB_DOCUMENT },
  { value: "TELEGRAM_BOT", label: SOURCE_LABELS.TELEGRAM_BOT },
];

const LABEL_FILTER_ITEMS = [
  { value: "semua", label: "Semua Hasil" },
  { value: "SCAM", label: "Indikasi Penipuan" },
  { value: "NORMAL", label: "Pesan Normal" },
  { value: "UNCERTAIN", label: "Belum Pasti" },
];

const PREDICTION_DOT_COLOR: Record<PredictionLabelValue, string> = {
  SCAM: "bg-red-500",
  NORMAL: "bg-emerald-500",
  UNCERTAIN: "bg-amber-500",
};

const botChartConfig = {
  count: {
    label: "Jumlah",
    color: "var(--primary)",
  },
} satisfies ChartConfig;

function RiwayatPemeriksaanContent() {
  const trpc = useTRPC();

  const [{ q, sumber, hasil, page }, setQuery] = useQueryStates(
    {
      q: parseAsString.withDefault(""),
      sumber: parseAsStringLiteral(SOURCE_VALUES).withDefault("semua"),
      hasil: parseAsStringLiteral(LABEL_VALUES).withDefault("semua"),
      page: parseAsInteger.withDefault(1),
    },
    { history: "replace" },
  );

  const [searchInput, setSearchInput] = useState(q);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== q) {
        void setQuery({ q: searchInput || null, page: 1 });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, q, setQuery]);

  const monitoringQuery = useQuery(
    trpc.admin.getSystemMonitoring.queryOptions({ days: 14 }),
  );

  const checksQuery = useQuery(
    trpc.admin.listChecks.queryOptions({
      page,
      pageSize: PAGE_SIZE,
      ...(q.trim() ? { search: q.trim() } : {}),
      ...(sumber !== "semua" ? { inputSource: sumber } : {}),
      ...(hasil !== "semua" ? { predictionLabel: hasil } : {}),
    }),
  );

  const monitoring = monitoringQuery.data;
  const isMonitoringLoading = monitoringQuery.isLoading;

  const checks = checksQuery.data;
  const isChecksLoading = checksQuery.isLoading;

  const isRefreshing = monitoringQuery.isFetching || checksQuery.isFetching;

  async function handleRefresh() {
    const [monitoringRes, checksRes] = await Promise.all([
      monitoringQuery.refetch(),
      checksQuery.refetch(),
    ]);

    if (monitoringRes.isSuccess && checksRes.isSuccess) {
      toast.add({
        type: "success",
        title: "Data riwayat diperbarui",
      });
    } else {
      toast.add({
        type: "error",
        title: "Gagal memperbarui data",
      });
    }
  }

  const totalSourceChecks = (monitoring?.sourceStats ?? []).reduce(
    (sum, item) => sum + item.count,
    0,
  );

  const isFiltered = q !== "" || sumber !== "semua" || hasil !== "semua";

  function handleResetFilters() {
    setSearchInput("");
    void setQuery({
      q: null,
      sumber: null,
      hasil: null,
      page: null,
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-bold text-2xl tracking-tight sm:text-3xl">
            Riwayat Pemeriksaan
          </h1>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="gap-2 self-start sm:self-auto"
        >
          {isRefreshing ? (
            <LuLoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <LuRefreshCw className="h-4 w-4" />
          )}
          Refresh
        </Button>
      </div>

      {/* Ringkasan Sumber & Perintah Bot */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-3">
            <CardTitle className="font-semibold text-sm">
              Sumber Pemeriksaan
            </CardTitle>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-6">
            {isMonitoringLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : (monitoring?.sourceStats ?? []).length === 0 ? (
              <p className="py-6 text-center text-muted-foreground text-xs">
                Belum ada data pemeriksaan.
              </p>
            ) : (
              <div className="space-y-3">
                {(monitoring?.sourceStats ?? []).map((item) => {
                  const pct =
                    totalSourceChecks > 0
                      ? Math.round((item.count / totalSourceChecks) * 100)
                      : 0;
                  const label =
                    SOURCE_LABELS[item.inputSource as InputSourceValue] ??
                    item.inputSource;

                  return (
                    <div key={item.inputSource} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{label}</span>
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3.5">
              <span className="text-muted-foreground text-xs">Model aktif</span>
              <div className="flex flex-wrap gap-1.5">
                {(monitoring?.modelStats ?? []).length === 0 ? (
                  <span className="text-muted-foreground text-xs">—</span>
                ) : (
                  monitoring?.modelStats.map((model) => (
                    <Badge
                      key={model.modelVersion}
                      variant="secondary"
                      className="font-mono text-[11px]"
                    >
                      {model.modelVersion} · {model.count}
                    </Badge>
                  ))
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-3">
            <CardTitle className="font-semibold text-sm">
              Perintah Bot Telegram
            </CardTitle>
          </CardHeader>

          <CardContent>
            {isMonitoringLoading ? (
              <Skeleton className="h-[210px] w-full rounded-lg" />
            ) : (monitoring?.botCommandStats ?? []).length === 0 ? (
              <div className="flex h-[210px] items-center justify-center text-muted-foreground text-xs">
                Belum ada log perintah bot.
              </div>
            ) : (
              <ChartContainer
                config={botChartConfig}
                className="h-[210px] w-full"
              >
                <BarChart
                  data={monitoring?.botCommandStats ?? []}
                  layout="vertical"
                  margin={{ top: 4, right: 32, left: 4, bottom: 4 }}
                >
                  <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                  <YAxis
                    dataKey="command"
                    type="category"
                    tickLine={false}
                    axisLine={false}
                    width={72}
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
                    radius={[0, 4, 4, 0]}
                    barSize={18}
                  >
                    <LabelList
                      dataKey="count"
                      position="right"
                      className="fill-muted-foreground font-mono text-xs"
                    />
                  </Bar>
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Tabel Riwayat Pemeriksaan */}
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold text-base">Daftar Pemeriksaan</h2>
            <Badge variant="secondary" className="tabular-nums">
              {checks?.total ?? 0}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <LuSearch className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari pesan atau pengguna..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            <Select
              items={SOURCE_FILTER_ITEMS}
              value={sumber}
              onValueChange={(val) => {
                if (val) {
                  void setQuery({
                    sumber: val as (typeof SOURCE_VALUES)[number],
                    page: 1,
                  });
                }
              }}
            >
              <SelectTrigger className="h-8 w-full text-xs sm:w-[150px]">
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
              value={hasil}
              onValueChange={(val) => {
                if (val) {
                  void setQuery({
                    hasil: val as (typeof LABEL_VALUES)[number],
                    page: 1,
                  });
                }
              }}
            >
              <SelectTrigger className="h-8 w-full text-xs sm:w-[160px]">
                <SelectValue placeholder="Hasil" />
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
                onClick={handleResetFilters}
                className="h-8 gap-1 px-2 text-muted-foreground text-xs"
              >
                <LuRotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="w-[155px] pl-4">Waktu</TableHead>
                <TableHead>Pengguna</TableHead>
                <TableHead>Pesan / Dokumen</TableHead>
                <TableHead>Hasil</TableHead>
                <TableHead className="text-right">Latensi</TableHead>
                <TableHead className="w-[52px] pr-4" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isChecksLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton
                  <TableRow key={idx}>
                    <TableCell colSpan={6} className="px-4">
                      <Skeleton className="h-8 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : !checks || checks.items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="h-28 text-center text-muted-foreground text-sm"
                  >
                    Tidak ada data yang cocok.
                  </TableCell>
                </TableRow>
              ) : (
                checks.items.map((item) => {
                  const predictionMeta =
                    PREDICTION_LABEL_META[
                      item.predictionLabel as PredictionLabelValue
                    ];

                  const contentSnippet =
                    item.document?.fileName ?? item.content ?? "Tanpa konten";
                  const isAnonymous =
                    !item.botInteraction?.telegramUsername && !item.user?.name;
                  const actorName = item.botInteraction?.telegramUsername
                    ? `@${item.botInteraction.telegramUsername}`
                    : (item.user?.name ?? "Pengguna Anonim");
                  const sourceLabel =
                    SOURCE_LABELS[item.inputSource as InputSourceValue] ??
                    item.inputSource;

                  return (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap pl-4 text-muted-foreground text-xs tabular-nums">
                        {formatDateTimeId(item.createdAt)}
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <div className="flex flex-col">
                          <span
                            className={
                              isAnonymous
                                ? "text-muted-foreground text-xs"
                                : "font-medium text-xs"
                            }
                          >
                            {actorName}
                          </span>
                          <span className="text-[11px] text-muted-foreground/80">
                            {sourceLabel}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[280px] truncate text-xs">
                        {contentSnippet}
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={`size-2 shrink-0 rounded-full ${
                              PREDICTION_DOT_COLOR[
                                item.predictionLabel as PredictionLabelValue
                              ] ?? "bg-muted-foreground"
                            }`}
                          />
                          <span className="font-medium text-foreground">
                            {predictionMeta?.shortLabel ?? item.predictionLabel}
                          </span>
                          <span className="text-muted-foreground tabular-nums">
                            {formatConfidencePercent(
                              item.confidenceScore,
                              item.predictionLabel,
                            )}
                            %
                          </span>
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-nowrap text-right font-mono text-muted-foreground text-xs tabular-nums">
                        {item.latencyMs !== null ? `${item.latencyMs} ms` : "—"}
                      </TableCell>

                      <TableCell className="pr-4 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          nativeButton={false}
                          render={
                            <Link
                              href={`/checks/${item.id}/results`}
                              target="_blank"
                              aria-label="Lihat detail pemeriksaan"
                            >
                              <LuExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          }
                        />
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {checks && checks.totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-4 py-3">
            <p className="text-muted-foreground text-xs">
              Halaman {checks.page} dari {checks.totalPages}
            </p>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={checks.page <= 1}
                onClick={() => void setQuery({ page: Math.max(1, page - 1) })}
                aria-label="Halaman sebelumnya"
              >
                <LuChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={checks.page >= checks.totalPages}
                onClick={() =>
                  void setQuery({ page: Math.min(checks.totalPages, page + 1) })
                }
                aria-label="Halaman berikutnya"
              >
                <LuChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export default function RiwayatPemeriksaanPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-8">
          <Skeleton className="h-9 w-64" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
          <Skeleton className="h-96 rounded-xl" />
        </div>
      }
    >
      <RiwayatPemeriksaanContent />
    </Suspense>
  );
}
