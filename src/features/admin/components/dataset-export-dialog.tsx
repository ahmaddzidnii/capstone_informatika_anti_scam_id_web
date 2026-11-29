"use client";

import { useQuery } from "@tanstack/react-query";
import { LuDownload, LuFileJson, LuFileSpreadsheet } from "react-icons/lu";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { toast } from "@/components/ui/toast";
import {
  exportRecordsToCsv,
  exportRecordsToJson,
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
            Ekspor Dataset
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Mengunduh laporan yang telah dimoderasi administrator untuk
            kebutuhan evaluasi dan retraining model klasifikasi.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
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

          <div className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end">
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
