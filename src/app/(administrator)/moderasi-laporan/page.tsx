"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  LuChevronLeft,
  LuChevronRight,
  LuCircleAlert,
  LuDatabase,
  LuFileText,
  LuRotateCcw,
  LuSearch,
} from "react-icons/lu";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

const STATUS_FILTER_ITEMS = [
  { value: "semua", label: "Semua Status" },
  ...REPORT_STATUS_OPTIONS,
];

const MODUS_FILTER_ITEMS = [
  { value: "semua", label: "Semua Modus" },
  ...SCAM_MODUS_OPTIONS,
];

function ModerasiLaporanContent() {
  const trpc = useTRPC();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const [searchInput, setSearchInput] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<string>("semua");
  const [modusFilter, setModusFilter] = useState<string>("semua");
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedReport, setSelectedReport] =
    useState<ReportListSummary | null>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);

  useEffect(() => {
    setSearchInput(initialQuery);
    setDebouncedSearch(initialQuery);
    setCurrentPage(1);
  }, [initialQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== debouncedSearch) {
        setDebouncedSearch(searchInput);
        setCurrentPage(1);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  const listQuery = useQuery(
    trpc.admin.listReports.queryOptions({
      page: currentPage,
      pageSize: PAGE_SIZE,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(statusFilter !== "semua"
        ? { status: statusFilter as ReportStatusValue }
        : {}),
      ...(modusFilter !== "semua"
        ? { suspectedModus: modusFilter as ScamModusValue }
        : {}),
    }),
  );

  const data = listQuery.data;
  const isLoading = listQuery.isLoading;
  const isError = listQuery.isError;

  const isFiltered =
    debouncedSearch !== "" ||
    statusFilter !== "semua" ||
    modusFilter !== "semua";

  function handleResetFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setStatusFilter("semua");
    setModusFilter("semua");
    setCurrentPage(1);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Judul + Tombol Ekspor Dataset */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-bold text-2xl tracking-tight sm:text-3xl">
            Moderasi Laporan Masuk
          </h1>
          <p className="text-muted-foreground text-sm">
            Verifikasi laporan masyarakat sebelum digunakan sebagai statistik
            resmi maupun pembaruan dataset AI.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => setIsExportOpen(true)}
          className="gap-2 self-start sm:self-auto"
        >
          <LuDatabase className="h-4 w-4 text-primary" />
          Ekspor Dataset AI
        </Button>
      </div>

      {isError && (
        <Alert variant="destructive">
          <LuCircleAlert className="h-4 w-4" />
          <AlertTitle>Gagal memuat antrean laporan</AlertTitle>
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
              Muat Ulang
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 sm:min-w-[240px] sm:max-w-xs">
          <LuSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari isi pesan laporan..."
            className="pl-9"
          />
        </div>

        <Select
          items={STATUS_FILTER_ITEMS}
          value={statusFilter}
          onValueChange={(val) => {
            if (val) {
              setStatusFilter(val);
              setCurrentPage(1);
            }
          }}
        >
          <SelectTrigger className="w-full sm:w-[220px]">
            <SelectValue placeholder="Filter Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTER_ITEMS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          items={MODUS_FILTER_ITEMS}
          value={modusFilter}
          onValueChange={(val) => {
            if (val) {
              setModusFilter(val);
              setCurrentPage(1);
            }
          }}
        >
          <SelectTrigger className="w-full sm:w-[220px]">
            <SelectValue placeholder="Filter Modus" />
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
            className="gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <LuRotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      {/* Tabel Laporan Masuk */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="font-semibold text-base">
            Antrean Laporan ({data?.total ?? 0})
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Pelapor</TableHead>
                  <TableHead>Platform &amp; Modus</TableHead>
                  <TableHead>Cuplikan Pesan</TableHead>
                  <TableHead>Prediksi Awal AI</TableHead>
                  <TableHead className="whitespace-nowrap">Tanggal</TableHead>
                  <TableHead>Status Moderasi</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton rows
                    <TableRow key={idx}>
                      <TableCell>
                        <Skeleton className="h-4 w-28" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-32" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-48" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-24 rounded-full" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-24" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-32 rounded-full" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-8 w-24" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : !data || data.items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-28 text-center text-muted-foreground text-sm"
                    >
                      Tidak ada laporan yang sesuai dengan filter saat ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.items.map((item) => {
                    const statusMeta =
                      REPORT_STATUS_META[item.status as ReportStatusValue];
                    const predMeta = item.check
                      ? PREDICTION_LABEL_META[
                          item.check.predictionLabel as PredictionLabelValue
                        ]
                      : null;

                    return (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-nowrap">
                          <div className="font-medium text-sm">
                            {item.reporter?.name ?? "Guest / Anonim"}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {item.reporter?.email ?? `#${item.id.slice(0, 8)}`}
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <div className="font-medium text-xs">
                            {PLATFORM_LABEL[
                              item.platform as ReportPlatformValue
                            ] ?? item.platform}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {SCAM_MODUS_LABEL[
                              item.suspectedModus as ScamModusValue
                            ] ?? item.suspectedModus}
                          </div>
                        </TableCell>

                        <TableCell className="max-w-[240px]">
                          <p className="truncate text-muted-foreground text-sm">
                            {item.content}
                          </p>
                          {item.document && (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-primary">
                              <LuFileText className="h-3 w-3" />
                              {item.document.fileName}
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          {item.check && predMeta ? (
                            <Badge
                              variant="outline"
                              className={predMeta.badgeClass}
                            >
                              {predMeta.shortLabel} (
                              {formatConfidencePercent(
                                item.check.confidenceScore,
                                item.check.predictionLabel,
                              )}
                              %)
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-xs">
                              Manual / Tanpa AI
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-muted-foreground text-xs">
                          {formatDateTimeId(item.createdAt)}
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <Badge
                            variant={statusMeta?.variant ?? "outline"}
                            className={statusMeta?.badgeClass}
                          >
                            {statusMeta?.label ?? item.status}
                          </Badge>
                        </TableCell>

                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setSelectedReport(item as ReportListSummary)
                            }
                          >
                            Tinjau Detail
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
            <div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
              <p className="text-muted-foreground text-xs">
                Halaman {data.page} dari {data.totalPages} ({data.total} total
                laporan)
              </p>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={data.page <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Halaman sebelumnya"
                >
                  <LuChevronLeft className="h-4 w-4" />
                </Button>

                {Array.from(
                  { length: data.totalPages },
                  (_, idx) => idx + 1,
                ).map((pageNum) => (
                  <Button
                    key={pageNum}
                    variant={data.page === pageNum ? "default" : "outline"}
                    size="sm"
                    className="h-8 w-8 p-0 text-xs"
                    onClick={() => setCurrentPage(pageNum)}
                  >
                    {pageNum}
                  </Button>
                ))}

                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={data.page >= data.totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(data.totalPages, p + 1))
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

      {/* Modal Detail & Moderasi */}
      <ReportModerationDialog
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
      />

      {/* Modal Ekspor Dataset Bersih AI */}
      <DatasetExportDialog open={isExportOpen} onOpenChange={setIsExportOpen} />
    </div>
  );
}

export default function ModerasiLaporanPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <ModerasiLaporanContent />
    </Suspense>
  );
}
