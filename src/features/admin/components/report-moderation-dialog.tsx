"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  LuCheck,
  LuCopy,
  LuExternalLink,
  LuFileText,
  LuHistory,
  LuImageOff,
  LuLoaderCircle,
  LuShieldAlert,
} from "react-icons/lu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
        title: "Status moderasi berhasil diperbarui",
        description: `Laporan #${report?.id.slice(0, 8)} disimpan sebagai ${REPORT_STATUS_META[draftStatus].label}.`,
      });
      onClose();
    },
    onError: (err) => {
      toast.add({
        type: "error",
        title: "Gagal menyimpan moderasi",
        description: err.message || "Terjadi kesalahan saat menyimpan data.",
      });
    },
  });

  const detail = detailQuery.data;
  const activeReport = detail ?? report;

  const evidenceUrl = detail?.evidenceUrl ?? report?.evidenceUrl ?? null;
  const isPdfEvidence = Boolean(
    evidenceUrl && /\.pdf(\?|$)/i.test(evidenceUrl),
  );

  const checkInfo = detail?.check ?? report?.check ?? null;
  const reviews = detail?.reviews ?? [];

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
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 font-bold text-xl">
            <span>Detail Laporan</span>
            {report && (
              <span className="font-mono font-semibold text-base text-muted-foreground">
                #{report.id.slice(0, 8)}
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Tinjau konten, bukti pendukung, dan riwayat audit sebelum menetapkan
            status moderasi final.
          </DialogDescription>
        </DialogHeader>

        {activeReport && (
          <div className="grid grid-cols-1 gap-6 pt-2 md:grid-cols-12">
            {/* Kolom Kiri: Informasi Laporan, Bukti & Audit Trail */}
            <div className="space-y-5 md:col-span-7">
              <div className="space-y-2 rounded-xl border bg-muted/20 p-4">
                <h3 className="font-semibold text-foreground text-sm">
                  Metadata Pelaporan
                </h3>
                <dl className="grid grid-cols-[120px_1fr] gap-y-1.5 text-xs sm:text-sm">
                  <dt className="text-muted-foreground">Pelapor:</dt>
                  <dd className="font-medium">
                    {report?.reporter
                      ? `${report.reporter.name} (${report.reporter.email})`
                      : "Guest / Anonim"}
                  </dd>

                  <dt className="text-muted-foreground">Tanggal Masuk:</dt>
                  <dd className="font-medium">
                    {formatDateTimeId(activeReport.createdAt)}
                  </dd>

                  <dt className="text-muted-foreground">Platform:</dt>
                  <dd className="font-medium">
                    {PLATFORM_LABEL[
                      activeReport.platform as ReportPlatformValue
                    ] ?? activeReport.platform}
                  </dd>

                  <dt className="text-muted-foreground">Modus Saat Ini:</dt>
                  <dd className="font-medium">
                    {SCAM_MODUS_LABEL[
                      activeReport.suspectedModus as ScamModusValue
                    ] ?? activeReport.suspectedModus}
                  </dd>

                  {report?.document && (
                    <>
                      <dt className="text-muted-foreground">Lampiran File:</dt>
                      <dd className="inline-flex items-center gap-1.5 font-medium">
                        <LuFileText className="h-3.5 w-3.5 text-primary" />
                        <span>{report.document.fileName}</span>
                      </dd>
                    </>
                  )}
                </dl>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="font-semibold text-xs">
                    Isi Pesan / Teks yang Dilaporkan
                  </Label>
                  <button
                    type="button"
                    onClick={handleCopyContent}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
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
                <Textarea
                  readOnly
                  value={activeReport.content}
                  className="min-h-[100px] resize-none bg-muted/40 text-xs leading-relaxed sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="font-semibold text-xs">
                  Kronologi dari Pelapor
                </Label>
                <Textarea
                  readOnly
                  value={
                    activeReport.chronology ??
                    "Pelapor tidak menyertakan kronologi tambahan."
                  }
                  className="min-h-[72px] resize-none bg-muted/40 text-xs leading-relaxed sm:text-sm"
                />
              </div>

              {/* Bukti Pendukung (Signed URL S3) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="font-semibold text-xs">
                    Bukti Pendukung
                  </Label>
                  <span className="text-[11px] text-muted-foreground">
                    Akses terbatas admin · tidak dipublikasikan
                  </span>
                </div>

                {detailQuery.isLoading ? (
                  <Skeleton className="h-36 w-full rounded-lg" />
                ) : evidenceUrl ? (
                  isPdfEvidence ? (
                    <div className="flex items-center justify-between rounded-lg border bg-card p-3.5">
                      <div className="flex items-center gap-2.5 text-sm">
                        <LuFileText className="h-5 w-5 text-primary" />
                        <span>Dokumen Bukti (PDF)</span>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        nativeButton={false}
                        render={
                          <a
                            href={evidenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Buka Dokumen
                            <LuExternalLink className="ml-1.5 h-3.5 w-3.5" />
                          </a>
                        }
                      />
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-lg border bg-muted/20">
                      {/* biome-ignore lint/performance/noImgElement: signed S3 URL preview */}
                      <img
                        src={evidenceUrl}
                        alt="Bukti pendukung laporan"
                        className="max-h-64 w-full object-contain"
                      />
                    </div>
                  )
                ) : (
                  <div className="flex h-24 w-full flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 p-4 text-center">
                    <LuImageOff className="mb-1 h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground text-xs">
                      Pelapor tidak melampirkan file bukti pendukung.
                    </span>
                  </div>
                )}
              </div>

              {/* Riwayat Audit Moderasi */}
              <div className="space-y-2 border-t pt-4">
                <h3 className="flex items-center gap-1.5 font-semibold text-foreground text-xs uppercase tracking-wider">
                  <LuHistory className="h-3.5 w-3.5" />
                  Jejak Audit Moderasi ({reviews.length})
                </h3>

                {detailQuery.isLoading ? (
                  <Skeleton className="h-16 w-full rounded-lg" />
                ) : reviews.length === 0 ? (
                  <p className="text-muted-foreground text-xs">
                    Belum ada riwayat peninjauan oleh administrator.
                  </p>
                ) : (
                  <div className="space-y-2">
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
                          className="space-y-1 rounded-lg border bg-card p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">
                              {rev.reviewer?.name ?? "Administrator"}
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
                            <p className="rounded bg-muted/40 px-2.5 py-1.5 text-foreground/90">
                              {rev.notes}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Kolom Kanan: Prediksi Awal AI & Keputusan Moderasi Admin */}
            <div className="flex flex-col justify-between space-y-6 rounded-xl border bg-muted/20 p-4 md:col-span-5">
              <div className="space-y-4">
                <h3 className="font-semibold text-foreground text-sm">
                  Panel Keputusan Administrator
                </h3>

                {/* Prediksi Awal AI (Jika laporan tertaut ke hasil Check) */}
                {checkInfo ? (
                  <div className="space-y-2 rounded-lg border bg-card p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold text-foreground">
                        <LuShieldAlert className="h-4 w-4 text-primary" />
                        Prediksi Awal AI
                      </span>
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
                        (
                        {formatConfidencePercent(
                          checkInfo.confidenceScore,
                          checkInfo.predictionLabel,
                        )}
                        %)
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Prediksi model AI hanya berfungsi sebagai referensi awal
                      dan tidak otomatis menentukan status kebenaran laporan.
                    </p>
                    {report?.id &&
                      "checkId" in activeReport &&
                      activeReport.checkId && (
                        <Link
                          href={`/checks/${activeReport.checkId}/results`}
                          target="_blank"
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          Lihat detail pemeriksaan AI
                          <LuExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed bg-card p-3 text-muted-foreground text-xs">
                    Laporan ini dikirim langsung tanpa pemeriksaan AI sebelumnya
                    (mis. melalui perintah{" "}
                    <code className="font-mono">/lapor</code>).
                  </div>
                )}

                {/* Dropdown Ubah Status */}
                <div className="space-y-1.5">
                  <Label htmlFor="admin-status-select" className="text-xs">
                    Status Moderasi <span className="text-destructive">*</span>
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
                      className="w-full bg-background"
                    >
                      <SelectValue placeholder="Pilih status baru" />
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

                {/* Dropdown Koreksi Modus */}
                <div className="space-y-1.5">
                  <Label htmlFor="admin-modus-select" className="text-xs">
                    Klasifikasi Modus Penipuan
                  </Label>
                  <Select
                    items={SCAM_MODUS_OPTIONS}
                    value={draftModus}
                    disabled={reviewMutation.isPending}
                    onValueChange={(val) => {
                      if (val) setDraftModus(val as ScamModusValue);
                    }}
                  >
                    <SelectTrigger
                      id="admin-modus-select"
                      className="w-full bg-background"
                    >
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

                {/* Catatan Audit */}
                <div className="space-y-1.5">
                  <Label htmlFor="admin-review-notes" className="text-xs">
                    Catatan Verifikasi (Audit Trail)
                  </Label>
                  <Textarea
                    id="admin-review-notes"
                    maxLength={1000}
                    disabled={reviewMutation.isPending}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Tuliskan alasan keputusan moderasi atau catatan kualitas data..."
                    className="min-h-[110px] resize-none bg-background text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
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
                  Simpan Keputusan
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
