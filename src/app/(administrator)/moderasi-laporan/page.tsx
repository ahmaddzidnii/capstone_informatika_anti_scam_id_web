"use client";

import { useQuery } from "@tanstack/react-query";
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
  LuCircleAlert,
  LuDownload,
  LuFileText,
  LuRotateCcw,
  LuSearch,
} from "react-icons/lu";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { DatasetExportDialog } from "@/features/admin/components/dataset-export-dialog";
import {
  type ReportListSummary,
  ReportModerationDialog,
} from "@/features/admin/components/report-moderation-dialog";
import {
  formatConfidencePercent,
  formatDateTimeId,
  PLATFORM_LABEL,
  PREDICTION_LABEL_META,
  type PredictionLabelValue,
  REPORT_STATUS_META,
  REPORT_STATUS_OPTIONS,
  type ReportPlatformValue,
  type ReportStatusValue,
  SCAM_MODUS_LABEL,
  SCAM_MODUS_OPTIONS,
  type ScamModusValue,
} from "@/features/admin/constants";
import { useTRPC } from "@/trpc/client";

const PAGE_SIZE = 10;

const QUEUE_STATUSES: ReportStatusValue[] = ["PENDING", "IN_REVIEW"];
const ARCHIVE_STATUSES: ReportStatusValue[] = [
  "VERIFIED_SCAM",
  "REJECTED",
  "INSUFFICIENT_EVIDENCE",
];

const QUEUE_FILTER_ITEMS = [
  { value: "semua", label: "Semua Antrean" },
  ...REPORT_STATUS_OPTIONS.filter((opt) =>
    QUEUE_STATUSES.includes(opt.value as ReportStatusValue),
  ),
];

const ARCHIVE_FILTER_ITEMS = [
  { value: "semua", label: "Semua Riwayat" },
  ...REPORT_STATUS_OPTIONS.filter((opt) =>
    ARCHIVE_STATUSES.includes(opt.value as ReportStatusValue),
  ),
];

const MODUS_FILTER_ITEMS = [
  { value: "semua", label: "Semua Modus" },
  ...SCAM_MODUS_OPTIONS,
];

const PREDICTION_DOT_COLOR: Record<PredictionLabelValue, string> = {
  SCAM: "bg-red-500",
  NORMAL: "bg-emerald-500",
  UNCERTAIN: "bg-amber-500",
};

const REPORT_STATUS_DOT_COLOR: Record<ReportStatusValue, string> = {
  PENDING: "bg-amber-500",
  IN_REVIEW: "bg-blue-500",
  VERIFIED_SCAM: "bg-red-500",
  REJECTED: "bg-emerald-500",
  INSUFFICIENT_EVIDENCE: "bg-muted-foreground",
};

function ModerasiLaporanContent() {
  const trpc = useTRPC();

  const [{ tab, q, status, modus, page }, setQuery] = useQueryStates(
    {
      tab: parseAsStringLiteral(["antrean", "selesai"]).withDefault("antrean"),
      q: parseAsString.withDefault(""),
      status: parseAsString.withDefault("semua"),
      modus: parseAsString.withDefault("semua"),
      page: parseAsInteger.withDefault(1),
    },
    { history: "replace" },
  );

  const [searchInput, setSearchInput] = useState(q);
  const [selectedReport, setSelectedReport] =
    useState<ReportListSummary | null>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);

  const isQueueTab = tab === "antrean";
  const activeGroupStatuses = isQueueTab ? QUEUE_STATUSES : ARCHIVE_STATUSES;
  const activeStatusFilterItems = isQueueTab
    ? QUEUE_FILTER_ITEMS
    : ARCHIVE_FILTER_ITEMS;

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

  const listQuery = useQuery(
    trpc.admin.listReports.queryOptions({
      page,
      pageSize: PAGE_SIZE,
      sortOrder: isQueueTab ? "asc" : "desc",
      ...(q.trim() ? { search: q.trim() } : {}),
      ...(status !== "semua"
        ? { status: status as ReportStatusValue }
        : { statuses: activeGroupStatuses }),
      ...(modus !== "semua" ? { suspectedModus: modus as ScamModusValue } : {}),
    }),
  );

  const data = listQuery.data;
  const isLoading = listQuery.isLoading;
  const isError = listQuery.isError;

  const isFiltered = q !== "" || status !== "semua" || modus !== "semua";

  function handleTabChange(nextTab: "antrean" | "selesai") {
    if (nextTab === tab) return;
    void setQuery({
      tab: nextTab === "antrean" ? null : nextTab,
      status: null,
      page: null,
    });
  }

  function handleResetFilters() {
    setSearchInput("");
    void setQuery({
      q: null,
      status: null,
      modus: null,
      page: null,
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-bold text-2xl tracking-tight sm:text-3xl">
          Moderasi Laporan
        </h1>

        <Button
          type="button"
          variant="outline"
          onClick={() => setIsExportOpen(true)}
          className="gap-2 self-start sm:self-auto"
        >
          <LuDownload className="h-4 w-4" />
          Ekspor Dataset
        </Button>
      </div>

      {isError && (
        <Alert variant="destructive">
          <LuCircleAlert className="h-4 w-4" />
          <AlertTitle>Gagal memuat laporan</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {listQuery.error?.message ??
                "Terjadi kesalahan saat mengambil daftar laporan."}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void listQuery.refetch()}
            >
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Tabel Laporan */}
      <section className="overflow-hidden rounded-xl border bg-card">
        {/* Tabs Navigasi */}
        <div
          role="tablist"
          aria-label="Kategori moderasi laporan"
          className="flex items-center gap-6 border-b px-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isQueueTab}
            onClick={() => handleTabChange("antrean")}
            className={`-mb-px flex items-center gap-2 border-b-2 py-3.5 font-medium text-sm transition-colors ${
              isQueueTab
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>Perlu Ditinjau</span>
            <Badge
              variant={isQueueTab ? "default" : "secondary"}
              className="h-5 px-1.5 text-[11px] tabular-nums"
            >
              {data?.queueCount ?? 0}
            </Badge>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={!isQueueTab}
            onClick={() => handleTabChange("selesai")}
            className={`-mb-px flex items-center gap-2 border-b-2 py-3.5 font-medium text-sm transition-colors ${
              !isQueueTab
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>Selesai</span>
            {!isQueueTab && typeof data?.total === "number" && (
              <Badge
                variant="secondary"
                className="h-5 px-1.5 text-[11px] tabular-nums"
              >
                {data.total}
              </Badge>
            )}
          </button>
        </div>

        {/* Toolbar Filter */}
        <div className="flex flex-col gap-3 border-b bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-xs">
            {isQueueTab
              ? "Diurutkan dari laporan yang paling lama menunggu."
              : "Arsip laporan yang sudah memiliki keputusan moderasi."}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <LuSearch className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari pesan laporan..."
                className="h-8 bg-background pl-8 text-xs"
              />
            </div>

            <Select
              items={activeStatusFilterItems}
              value={status}
              onValueChange={(val) => {
                if (val) {
                  void setQuery({ status: val, page: 1 });
                }
              }}
            >
              <SelectTrigger className="h-8 w-full bg-background text-xs sm:w-[175px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                {activeStatusFilterItems.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={MODUS_FILTER_ITEMS}
              value={modus}
              onValueChange={(val) => {
                if (val) {
                  void setQuery({ modus: val, page: 1 });
                }
              }}
            >
              <SelectTrigger className="h-8 w-full bg-background text-xs sm:w-[175px]">
                <SelectValue placeholder="Modus" />
              </SelectTrigger>
              <SelectContent>
                {MODUS_FILTER_ITEMS.map((opt) => (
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

        {/* Tabel */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="pl-4">Pelapor</TableHead>
                <TableHead>Platform &amp; Modus</TableHead>
                <TableHead>Pesan</TableHead>
                <TableHead>Hasil AI</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="whitespace-nowrap">Tanggal</TableHead>
                <TableHead className="pr-4 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton
                  <TableRow key={idx}>
                    <TableCell colSpan={7} className="px-4">
                      <Skeleton className="h-9 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : !data || data.items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-28 text-center text-muted-foreground text-sm"
                  >
                    {isQueueTab && !isFiltered
                      ? "Semua laporan sudah ditinjau."
                      : "Tidak ada laporan yang cocok."}
                  </TableCell>
                </TableRow>
              ) : (
                data.items.map((item) => {
                  const statusKey = item.status as ReportStatusValue;
                  const statusMeta = REPORT_STATUS_META[statusKey];
                  const predKey = item.check
                    ?.predictionLabel as PredictionLabelValue;
                  const predMeta = item.check
                    ? PREDICTION_LABEL_META[predKey]
                    : null;
                  const isAnonymous = !item.reporter?.name;

                  return (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap pl-4">
                        <div
                          className={
                            isAnonymous
                              ? "text-muted-foreground text-xs"
                              : "font-medium text-xs"
                          }
                        >
                          {item.reporter?.name ?? "Pengguna Anonim"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {item.reporter?.email ?? `#${item.id.slice(0, 8)}`}
                        </div>
                      </TableCell>

                      <TableCell className="max-w-[160px]">
                        <div className="truncate font-medium text-xs">
                          {PLATFORM_LABEL[
                            item.platform as ReportPlatformValue
                          ] ?? item.platform}
                        </div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {SCAM_MODUS_LABEL[
                            item.suspectedModus as ScamModusValue
                          ] ?? item.suspectedModus}
                        </div>
                      </TableCell>

                      <TableCell className="max-w-[210px]">
                        <p className="truncate text-xs">{item.content}</p>
                        {item.document && (
                          <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-primary">
                            <LuFileText className="h-3 w-3 shrink-0" />
                            <span className="max-w-[170px] truncate">
                              {item.document.fileName}
                            </span>
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        {item.check && predMeta ? (
                          <div className="flex items-center gap-2 text-xs">
                            <span
                              className={`size-2 shrink-0 rounded-full ${
                                PREDICTION_DOT_COLOR[predKey] ??
                                "bg-muted-foreground"
                              }`}
                            />
                            <span className="font-medium text-foreground">
                              {predMeta.shortLabel}
                            </span>
                            <span className="text-muted-foreground tabular-nums">
                              {formatConfidencePercent(
                                item.check.confidenceScore,
                                item.check.predictionLabel,
                              )}
                              %
                            </span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground text-xs">
                            Manual
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={`size-2 shrink-0 rounded-full ${
                              REPORT_STATUS_DOT_COLOR[statusKey] ??
                              "bg-muted-foreground"
                            }`}
                          />
                          <span>{statusMeta?.label ?? item.status}</span>
                        </div>
                      </TableCell>

                      <TableCell className="whitespace-nowrap text-muted-foreground text-xs tabular-nums">
                        {formatDateTimeId(item.createdAt)}
                      </TableCell>

                      <TableCell className="whitespace-nowrap pr-4 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          onClick={() =>
                            setSelectedReport(item as ReportListSummary)
                          }
                        >
                          {isQueueTab ? "Tinjau" : "Detail"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-4 py-3">
            <p className="text-muted-foreground text-xs">
              Halaman {data.page} dari {data.totalPages}
            </p>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={data.page <= 1}
                onClick={() => void setQuery({ page: Math.max(1, page - 1) })}
                aria-label="Halaman sebelumnya"
              >
                <LuChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={data.page >= data.totalPages}
                onClick={() =>
                  void setQuery({ page: Math.min(data.totalPages, page + 1) })
                }
                aria-label="Halaman berikutnya"
              >
                <LuChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </section>

      <ReportModerationDialog
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
      />

      <DatasetExportDialog open={isExportOpen} onOpenChange={setIsExportOpen} />
    </div>
  );
}

export default function ModerasiLaporanPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-6">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <ModerasiLaporanContent />
    </Suspense>
  );
}
