"use client";

import { useQuery } from "@tanstack/react-query";
import {
  LuDatabase,
  LuDownload,
  LuFileJson,
  LuFileSpreadsheet,
  LuInfo,
} from "react-icons/lu";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  exportRecordsToCsv,
  exportRecordsToJson,
  formatDateTimeId,
  PLATFORM_LABEL,
  REPORT_STATUS_META,
  type ReportPlatformValue,
  type ReportStatusValue,
  SCAM_MODUS_LABEL,
  type ScamModusValue,
} from "@/features/admin/constants";
import { useTRPC } from "@/trpc/client";

interface DatasetExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DatasetExportDialog({
  open,
  onOpenChange,
}: DatasetExportDialogProps) {
  const trpc = useTRPC();

  const datasetQuery = useQuery({
    ...trpc.admin.exportCleanDataset.queryOptions(),
    enabled: open,
  });

  const rows = datasetQuery.data ?? [];
  const verifiedCount = rows.filter((r) => r.status === "VERIFIED_SCAM").length;
  const rejectedCount = rows.filter((r) => r.status === "REJECTED").length;

  function buildExportPayload() {
    return rows.map((row) => ({
      id: row.id,
      text: row.content,
      label: row.status === "VERIFIED_SCAM" ? "SCAM" : "NORMAL",
      moderation_status: row.status,
      platform: row.platform,
      suspected_modus: row.suspectedModus,
      updated_at: new Date(row.updatedAt).toISOString(),
    }));
  }

  function handleExportCsv() {
    if (rows.length === 0) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    exportRecordsToCsv(
      buildExportPayload(),
      `antiscamid-clean-dataset-${dateStamp}.csv`,
    );
    toast.add({
      type: "success",
      title: "Dataset CSV berhasil diunduh",
      description: `${rows.length} data laporan terverifikasi telah diekspor.`,
    });
  }

  function handleExportJson() {
    if (rows.length === 0) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    exportRecordsToJson(
      buildExportPayload(),
      `antiscamid-clean-dataset-${dateStamp}.json`,
    );
    toast.add({
      type: "success",
      title: "Dataset JSON berhasil diunduh",
      description: `${rows.length} data laporan terverifikasi telah diekspor.`,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-bold text-xl">
            <LuDatabase className="h-5 w-5 text-primary" />
            Ekspor Dataset Bersih untuk Tim AI
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Mengunduh laporan yang telah dimoderasi administrator untuk
            kebutuhan evaluasi dan retraining model klasifikasi.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <Alert>
            <LuInfo className="h-4 w-4" />
            <AlertTitle>Prinsip Pemisahan Prediksi AI &amp; Dataset</AlertTitle>
            <AlertDescription>
              Hanya laporan dengan status final{" "}
              <strong>Terverifikasi Penipuan</strong> dan{" "}
              <strong>Ditolak (Normal)</strong> yang disertakan. Laporan yang
              masih menunggu verifikasi atau belum cukup bukti tidak diekspor.
            </AlertDescription>
          </Alert>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border bg-card p-3">
              <p className="text-muted-foreground text-xs">Total Data Siap</p>
              <p className="mt-1 font-bold text-2xl tabular-nums">
                {datasetQuery.isLoading ? "—" : rows.length}
              </p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <p className="text-muted-foreground text-xs">
                Terverifikasi Penipuan
              </p>
              <p className="mt-1 font-bold text-2xl text-destructive tabular-nums">
                {datasetQuery.isLoading ? "—" : verifiedCount}
              </p>
            </div>
            <div className="rounded-lg border bg-card p-3">
              <p className="text-muted-foreground text-xs">Ditolak (Normal)</p>
              <p className="mt-1 font-bold text-2xl text-emerald-600 tabular-nums dark:text-emerald-400">
                {datasetQuery.isLoading ? "—" : rejectedCount}
              </p>
            </div>
          </div>

          {datasetQuery.isLoading ? (
            <Skeleton className="h-48 w-full rounded-lg" />
          ) : rows.length === 0 ? (
            <div className="flex h-36 items-center justify-center rounded-lg border border-dashed text-center text-muted-foreground text-sm">
              Belum ada laporan berstatus Terverifikasi Penipuan atau Ditolak
              untuk diekspor.
            </div>
          ) : (
            <div className="space-y-2">
              <p className="font-medium text-muted-foreground text-xs">
                Pratinjau {Math.min(5, rows.length)} data terbaru:
              </p>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead>Cuplikan Teks</TableHead>
                      <TableHead>Platform</TableHead>
                      <TableHead>Modus</TableHead>
                      <TableHead>Label Final</TableHead>
                      <TableHead className="whitespace-nowrap">
                        Diperbarui
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(0, 5).map((item) => {
                      const statusMeta =
                        REPORT_STATUS_META[item.status as ReportStatusValue];
                      return (
                        <TableRow key={item.id}>
                          <TableCell className="max-w-[260px] truncate text-xs">
                            {item.content}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {PLATFORM_LABEL[
                              item.platform as ReportPlatformValue
                            ] ?? item.platform}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {SCAM_MODUS_LABEL[
                              item.suspectedModus as ScamModusValue
                            ] ?? item.suspectedModus}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge
                              variant={statusMeta?.variant ?? "outline"}
                              className={statusMeta?.badgeClass}
                            >
                              {statusMeta?.label ?? item.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground text-xs">
                            {formatDateTimeId(item.updatedAt)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={rows.length === 0}
              onClick={handleExportJson}
              className="gap-2"
            >
              <LuFileJson className="h-4 w-4" />
              Unduh JSON
            </Button>
            <Button
              type="button"
              disabled={rows.length === 0}
              onClick={handleExportCsv}
              className="gap-2"
            >
              <LuFileSpreadsheet className="h-4 w-4" />
              <LuDownload className="h-3.5 w-3.5" />
              Unduh CSV
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
