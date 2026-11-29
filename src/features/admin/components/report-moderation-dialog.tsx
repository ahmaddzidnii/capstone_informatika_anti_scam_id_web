"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  LuCheck,
  LuCopy,
  LuDownload,
  LuExternalLink,
  LuFile,
  LuFileArchive,
  LuFileImage,
  LuFileSpreadsheet,
  LuFileText,
  LuLoaderCircle,
} from "react-icons/lu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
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

export interface ReportListSummary {
  id: string;
  content: string;
  platform: ReportPlatformValue;
  suspectedModus: ScamModusValue;
  chronology: string | null;
  evidenceUrl: string | null;
  status: ReportStatusValue;
  createdAt: Date | string;
  updatedAt: Date | string;
  reporter: { id: string; name: string; email: string } | null;
  check: {
    predictionLabel: PredictionLabelValue;
    confidenceScore: number;
  } | null;
  document: {
    id: string;
    fileName: string;
  } | null;
}

interface ReportModerationDialogProps {
  report: ReportListSummary | null;
  onClose: () => void;
}

const BROWSER_VIEWABLE_EXTS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "pdf",
  "txt",
]);

function canPreviewInBrowser(ext: string) {
  return BROWSER_VIEWABLE_EXTS.has(ext.toLowerCase());
}

function getFileVisual(ext: string) {
  const normalized = ext.toLowerCase();

  if (["jpg", "jpeg", "png", "webp", "gif", "heic"].includes(normalized)) {
    return {
      icon: LuFileImage,
      bg: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    };
  }
  if (normalized === "pdf") {
    return {
      icon: LuFileText,
      bg: "bg-red-500/10 text-red-600 dark:text-red-400",
    };
  }
  if (["doc", "docx", "txt", "rtf"].includes(normalized)) {
    return {
      icon: LuFileText,
      bg: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    };
  }
  if (["xls", "xlsx", "csv"].includes(normalized)) {
    return {
      icon: LuFileSpreadsheet,
      bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    };
  }
  if (["zip", "rar", "7z"].includes(normalized)) {
    return {
      icon: LuFileArchive,
      bg: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    };
  }

  return {
    icon: LuFile,
    bg: "bg-muted text-muted-foreground",
  };
}

// Bersihkan nama file kalau isinya masih berupa S3 key (timestamp-uuid)
function formatDisplayFileName(rawName: string, index: number) {
  const isGeneratedKey = /^\d{10,}-[0-9a-f-]{20,}/i.test(rawName);
  if (!isGeneratedKey) return rawName;

  const ext = rawName.includes(".") ? rawName.split(".").pop() : "";
  return ext
    ? `Bukti_Laporan_${index + 1}.${ext}`
    : `Bukti_Laporan_${index + 1}`;
}

export function ReportModerationDialog({
  report,
  onClose,
}: ReportModerationDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const [draftStatus, setDraftStatus] = useState<ReportStatusValue>("PENDING");
  const [draftModus, setDraftModus] = useState<ScamModusValue>("OTHER");
  const [notes, setNotes] = useState("");
  const [copied, setCopied] = useState(false);

  const detailQuery = useQuery({
    ...trpc.report.getById.queryOptions({ id: report?.id ?? "" }),
    enabled: Boolean(report?.id),
  });

  useEffect(() => {
    if (report) {
      setDraftStatus(report.status);
      setDraftModus(report.suspectedModus);
      setNotes("");
    }
  }, [report]);

  const reviewMutation = useMutation({
    ...trpc.admin.reviewReport.mutationOptions(),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trpc.admin.listReports.queryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.admin.getDashboardStats.queryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.admin.exportCleanDataset.queryKey(),
        }),
        ...(report?.id
          ? [
              queryClient.invalidateQueries({
                queryKey: trpc.report.getById.queryKey({ id: report.id }),
              }),
            ]
          : []),
      ]);

      toast.add({
        type: "success",
        title: "Moderasi disimpan",
        description: `Laporan #${report?.id.slice(0, 8)} diperbarui ke ${REPORT_STATUS_META[draftStatus].label}.`,
      });
      onClose();
    },
    onError: (err) => {
      toast.add({
        type: "error",
        title: "Gagal menyimpan",
        description: err.message || "Terjadi kesalahan saat menyimpan data.",
      });
    },
  });

  const detail = detailQuery.data;
  const activeReport = detail ?? report;

  const evidenceUrl = detail?.evidenceUrl ?? report?.evidenceUrl ?? null;

  const checkInfo = detail?.check ?? report?.check ?? null;
  const reviews = detail?.reviews ?? [];
  const currentStatusMeta = activeReport
    ? REPORT_STATUS_META[activeReport.status as ReportStatusValue]
    : null;

  async function handleCopyContent() {
    if (!activeReport?.content) return;
    await navigator.clipboard.writeText(activeReport.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleSave() {
    if (!report) return;

    reviewMutation.mutate({
      reportId: report.id,
      newStatus: draftStatus,
      suspectedModus: draftModus,
      notes: notes.trim() || undefined,
    });
  }

  return (
    <Dialog
      open={Boolean(report)}
      onOpenChange={(open) => {
        if (!open && !reviewMutation.isPending) onClose();
      }}
    >
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4">
          <DialogTitle className="flex flex-wrap items-center gap-2.5 font-semibold text-lg tracking-tight">
            <span>Laporan</span>
            {report && (
              <span className="font-mono font-normal text-muted-foreground text-sm">
                #{report.id.slice(0, 8)}
              </span>
            )}
            {currentStatusMeta && (
              <Badge variant="outline" className="font-medium text-xs">
                {currentStatusMeta.label}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        {activeReport && (
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
              {/* Kolom Kiri: Konten & Bukti */}
              <div className="space-y-6 md:col-span-7">
                <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-xs sm:text-sm">
                  <dt className="text-muted-foreground">Pelapor</dt>
                  <dd className="break-words font-medium text-foreground">
                    {report?.reporter
                      ? `${report.reporter.name} · ${report.reporter.email}`
                      : "Anonim"}
                  </dd>

                  <dt className="text-muted-foreground">Waktu masuk</dt>
                  <dd className="text-foreground">
                    {formatDateTimeId(activeReport.createdAt)}
                  </dd>

                  <dt className="text-muted-foreground">Platform</dt>
                  <dd className="text-foreground">
                    {PLATFORM_LABEL[
                      activeReport.platform as ReportPlatformValue
                    ] ?? activeReport.platform}
                  </dd>

                  <dt className="text-muted-foreground">Modus awal</dt>
                  <dd className="text-foreground">
                    {SCAM_MODUS_LABEL[
                      activeReport.suspectedModus as ScamModusValue
                    ] ?? activeReport.suspectedModus}
                  </dd>

                  {report?.document && (
                    <>
                      <dt className="text-muted-foreground">Dokumen</dt>
                      <dd className="inline-flex items-center gap-1.5 break-all text-foreground">
                        <LuFileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span>{report.document.fileName}</span>
                      </dd>
                    </>
                  )}
                </dl>

                <div className="space-y-2 border-t pt-5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-muted-foreground text-xs">
                      Pesan yang dilaporkan
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyContent}
                      className="inline-flex items-center gap-1 text-muted-foreground text-xs transition-colors hover:text-foreground"
                    >
                      {copied ? (
                        <>
                          <LuCheck className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="text-emerald-600">Tersalin</span>
                        </>
                      ) : (
                        <>
                          <LuCopy className="h-3.5 w-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3.5 text-foreground text-xs leading-relaxed sm:text-sm">
                    {activeReport.content}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block font-medium text-muted-foreground text-xs">
                    Kronologi
                  </span>
                  {activeReport.chronology ? (
                    <p className="whitespace-pre-wrap text-foreground/90 text-xs leading-relaxed sm:text-sm">
                      {activeReport.chronology}
                    </p>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      Tidak ada kronologi tambahan.
                    </p>
                  )}
                </div>

                <div className="space-y-2 border-t pt-5">
                  <div className="flex items-baseline justify-between">
                    <span className="font-medium text-muted-foreground text-xs">
                      Lampiran bukti
                    </span>
                  </div>

                  {detailQuery.isLoading ? (
                    <Skeleton className="h-14 w-full rounded-md" />
                  ) : evidenceUrl ? (
                    <ul className="divide-y rounded-lg border">
                      {(Array.isArray(evidenceUrl)
                        ? evidenceUrl
                        : [evidenceUrl]
                      ).map((url, idx) => {
                        const cleanPath = url.split("?")[0] ?? "";
                        const rawName = decodeURIComponent(
                          cleanPath.split("/").pop() || `lampiran-${idx + 1}`,
                        );
                        const ext = rawName.includes(".")
                          ? (rawName.split(".").pop()?.toUpperCase() ?? "FILE")
                          : "FILE";

                        const displayName = formatDisplayFileName(rawName, idx);

                        const { icon: FileIcon, bg } = getFileVisual(ext);

                        const isViewable = canPreviewInBrowser(ext);

                        return (
                          <li
                            key={url}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-muted/30"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              {/* Kotak icon ala Google Drive */}
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${bg}`}
                              >
                                <FileIcon className="h-4.5 w-4.5" />
                              </div>

                              <div className="min-w-0">
                                <p className="truncate font-medium text-foreground text-xs sm:text-sm">
                                  {displayName}
                                </p>
                                <p className="font-medium text-[11px] text-muted-foreground tracking-wide">
                                  {ext}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {isViewable && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  nativeButton={false}
                                  render={
                                    <a
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      <LuExternalLink className="mr-1.5 h-3.5 w-3.5" />
                                      Lihat
                                    </a>
                                  }
                                />
                              )}

                              <Button
                                size="sm"
                                variant="outline"
                                nativeButton={false}
                                render={
                                  <a
                                    href={url}
                                    download={displayName}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <LuDownload className="mr-1.5 h-3.5 w-3.5" />
                                    Unduh
                                  </a>
                                }
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      Tidak ada lampiran bukti.
                    </p>
                  )}
                </div>

                <div className="space-y-3 border-t pt-5">
                  <span className="block font-medium text-muted-foreground text-xs">
                    Riwayat moderasi ({reviews.length})
                  </span>

                  {detailQuery.isLoading ? (
                    <Skeleton className="h-14 w-full rounded-md" />
                  ) : reviews.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      Belum ada riwayat peninjauan.
                    </p>
                  ) : (
                    <div className="divide-y rounded-md border">
                      {reviews.map((rev) => {
                        const prevLabel =
                          REPORT_STATUS_META[
                            rev.previousStatus as ReportStatusValue
                          ]?.label ?? rev.previousStatus;
                        const nextLabel =
                          REPORT_STATUS_META[rev.newStatus as ReportStatusValue]
                            ?.label ?? rev.newStatus;

                        return (
                          <div
                            key={rev.id}
                            className="space-y-1 px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium text-foreground">
                                {rev.reviewer?.name ?? "Admin"}
                              </span>
                              <span className="text-muted-foreground">
                                {formatDateTimeId(rev.createdAt)}
                              </span>
                            </div>
                            <p className="text-muted-foreground">
                              {prevLabel} →{" "}
                              <span className="font-medium text-foreground">
                                {nextLabel}
                              </span>
                            </p>
                            {rev.notes && (
                              <p className="pt-0.5 text-foreground/85">
                                “{rev.notes}”
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Kolom Kanan: Keputusan Moderasi */}
              <div className="md:col-span-5 md:pl-6">
                <div className="space-y-4 md:sticky md:top-0">
                  <div className="space-y-2 border-b pb-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-muted-foreground text-xs">
                        Deteksi AI
                      </span>
                      {checkInfo ? (
                        <Badge
                          variant="outline"
                          className={
                            PREDICTION_LABEL_META[
                              checkInfo.predictionLabel as PredictionLabelValue
                            ]?.badgeClass
                          }
                        >
                          {PREDICTION_LABEL_META[
                            checkInfo.predictionLabel as PredictionLabelValue
                          ]?.label ?? checkInfo.predictionLabel}{" "}
                          ·{" "}
                          {formatConfidencePercent(
                            checkInfo.confidenceScore,
                            checkInfo.predictionLabel,
                          )}
                          %
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          Manual (<code className="font-mono">/lapor</code>)
                        </span>
                      )}
                    </div>

                    {checkInfo &&
                      report?.id &&
                      "checkId" in activeReport &&
                      activeReport.checkId && (
                        <Link
                          href={`/checks/${activeReport.checkId}/results`}
                          target="_blank"
                          className="inline-flex items-center gap-1 font-medium text-primary text-xs hover:underline"
                        >
                          Lihat hasil analisis AI
                          <LuExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="admin-status-select" className="text-xs">
                      Status moderasi
                    </Label>
                    <Select
                      items={REPORT_STATUS_OPTIONS}
                      value={draftStatus}
                      disabled={reviewMutation.isPending}
                      onValueChange={(val) => {
                        if (val) setDraftStatus(val as ReportStatusValue);
                      }}
                    >
                      <SelectTrigger
                        id="admin-status-select"
                        className="w-full"
                      >
                        <SelectValue placeholder="Pilih status" />
                      </SelectTrigger>
                      <SelectContent>
                        {REPORT_STATUS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="admin-modus-select" className="text-xs">
                      Kategori modus
                    </Label>
                    <Select
                      items={SCAM_MODUS_OPTIONS}
                      value={draftModus}
                      disabled={reviewMutation.isPending}
                      onValueChange={(val) => {
                        if (val) setDraftModus(val as ScamModusValue);
                      }}
                    >
                      <SelectTrigger id="admin-modus-select" className="w-full">
                        <SelectValue placeholder="Pilih modus" />
                      </SelectTrigger>
                      <SelectContent>
                        {SCAM_MODUS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="admin-review-notes" className="text-xs">
                      Catatan moderasi{" "}
                      <span className="font-normal text-muted-foreground">
                        (opsional)
                      </span>
                    </Label>
                    <Textarea
                      id="admin-review-notes"
                      maxLength={1000}
                      disabled={reviewMutation.isPending}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Tambahkan alasan atau konteks keputusan..."
                      className="min-h-[120px] resize-none text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="shrink-0 flex-col-reverse gap-2 border-t px-6 py-3.5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={reviewMutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="button"
            disabled={reviewMutation.isPending}
            onClick={handleSave}
          >
            {reviewMutation.isPending && (
              <LuLoaderCircle className="mr-2 h-4 w-4 animate-spin" />
            )}
            Simpan keputusan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
