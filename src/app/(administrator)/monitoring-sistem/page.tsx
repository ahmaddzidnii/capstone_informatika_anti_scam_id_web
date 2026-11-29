"use client";

import { useQuery } from "@tanstack/react-query";
import { FaTelegramPlane } from "react-icons/fa";
import {
  LuCircleAlert,
  LuCpu,
  LuDatabase,
  LuHardDrive,
  LuLoaderCircle,
  LuRefreshCw,
} from "react-icons/lu";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { formatDateTimeId } from "@/features/admin/constants";
import { useTRPC } from "@/trpc/client";

type ServiceStatus =
  | "checking"
  | "ok"
  | "mock"
  | "degraded"
  | "error"
  | "unconfigured";

function StatusPill({ status }: { status: ServiceStatus }) {
  if (status === "checking") {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        Memeriksa...
      </Badge>
    );
  }
  if (status === "ok") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      >
        Normal
      </Badge>
    );
  }
  if (status === "mock") {
    return (
      <Badge
        variant="outline"
        className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
      >
        Simulasi
      </Badge>
    );
  }
  if (status === "unconfigured") {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        Belum Diset
      </Badge>
    );
  }
  return <Badge variant="destructive">Gangguan</Badge>;
}

export default function MonitoringSistemPage() {
  const trpc = useTRPC();
  const monitoringQuery = useQuery(
    trpc.admin.getSystemMonitoring.queryOptions({ days: 14 }),
  );

  const healthQuery = useQuery(trpc.admin.checkServiceHealth.queryOptions());

  async function handleManualRecheck() {
    const res = await healthQuery.refetch();
    if (res.isSuccess) {
      toast.add({
        type: "success",
        title: "Status layanan diperbarui",
        description: `Database ${res.data.database.latencyMs} ms · AI ${res.data.aiService.latencyMs} ms`,
      });
    } else if (res.isError) {
      toast.add({
        type: "error",
        title: "Gagal memeriksa layanan",
        description:
          res.error?.message || "Terjadi kesalahan saat menguji koneksi.",
      });
    }
  }

  const monitoring = monitoringQuery.data;
  const isMonitoringLoading = monitoringQuery.isLoading;

  const health = healthQuery.data;
  const isHealthLoading = healthQuery.isLoading;

  const botUsernameMatch = health?.telegram.detail.match(/@[\w_]+/);
  const botDisplayTitle = botUsernameMatch
    ? botUsernameMatch[0]
    : health?.telegram.status === "ok"
      ? "Bot Terhubung"
      : "Tidak Terhubung";

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-bold text-2xl tracking-tight sm:text-3xl">
            Monitoring Sistem
          </h1>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleManualRecheck}
          disabled={healthQuery.isFetching}
          className="gap-2 self-start sm:self-auto"
        >
          {healthQuery.isFetching ? (
            <LuLoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <LuRefreshCw className="h-4 w-4" />
          )}
          Refresh Status Layanan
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

      {/* Status Layanan */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-foreground text-sm">
            Status Layanan
          </h2>
          {health && (
            <span className="text-muted-foreground text-xs">
              Terakhir dicek {formatDateTimeId(health.checkedAt)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Database */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 font-medium text-muted-foreground text-sm">
                <LuDatabase className="h-4 w-4 text-primary" />
                Database
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {isHealthLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : (
                <>
                  <p className="font-bold text-xl tabular-nums">
                    {health?.database.status === "ok"
                      ? `${health.database.latencyMs} ms`
                      : "Terputus"}
                  </p>
                  <div>
                    <StatusPill status={health?.database.status ?? "error"} />
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {health?.database.status === "ok"
                      ? "Penyimpanan data berjalan lancar"
                      : (health?.database.detail ??
                        "Gagal terhubung ke database")}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {/* Layanan AI */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 font-medium text-muted-foreground text-sm">
                <LuCpu className="h-4 w-4 text-primary" />
                Layanan AI
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {isHealthLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : (
                <>
                  <p className="font-bold text-xl tabular-nums">
                    {health?.aiService.status === "mock"
                      ? "Mode Uji"
                      : health?.aiService.status === "ok"
                        ? `${health.aiService.latencyMs} ms`
                        : "Tidak Merespons"}
                  </p>
                  <div>
                    <StatusPill
                      status={health?.aiService.status ?? "degraded"}
                    />
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {health?.aiService.status === "ok"
                      ? "Analisis pesan & dokumen siap"
                      : health?.aiService.status === "mock"
                        ? "Menggunakan respons simulasi"
                        : (health?.aiService.detail ??
                          "Server AI tidak terjangkau")}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {/* Bot Telegram */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 font-medium text-muted-foreground text-sm">
                <FaTelegramPlane className="h-4 w-4 text-primary" />
                Bot Telegram
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {isHealthLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : (
                <>
                  <p className="truncate font-bold text-xl">
                    {botDisplayTitle}
                  </p>
                  <div>
                    <StatusPill
                      status={health?.telegram.status ?? "degraded"}
                    />
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {health?.telegram.status === "ok"
                      ? `Siap menerima laporan · ${health.telegram.latencyMs} ms`
                      : (health?.telegram.detail ?? "Koneksi bot terputus")}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {/* Storage Bukti */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 font-medium text-muted-foreground text-sm">
                <LuHardDrive className="h-4 w-4 text-primary" />
                Penyimpanan Bukti
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {isHealthLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : (
                <>
                  <p className="font-bold text-xl tabular-nums">
                    {health?.storage.status === "ok"
                      ? `${health.storage.latencyMs} ms`
                      : health?.storage.status === "unconfigured"
                        ? "Belum Aktif"
                        : "Gangguan"}
                  </p>
                  <div>
                    <StatusPill
                      status={health?.storage.status ?? "unconfigured"}
                    />
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {health?.storage.status === "ok"
                      ? "Unggah & akses lampiran siap"
                      : (health?.storage.detail ??
                        "Penyimpanan lampiran bermasalah")}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Metrik 14 Hari */}
      <section className="space-y-3">
        <h2 className="font-semibold text-foreground text-sm">
          Waktu Respons &amp; Aktivitas (14 Hari Terakhir)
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
              <CardHeader className="pb-2">
                <CardTitle className="font-medium text-muted-foreground text-xs">
                  Rata-rata Respons
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-bold text-2xl tabular-nums">
                  {monitoring?.latencySummary.avgMs ?? 0} ms
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  Dari {monitoring?.latencySummary.sampleCount ?? 0} pemeriksaan
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-medium text-muted-foreground text-xs">
                  Respons P95
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-bold text-2xl tabular-nums">
                  {monitoring?.latencySummary.p95Ms ?? 0} ms
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  95% cek selesai di bawah waktu ini
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-medium text-muted-foreground text-xs">
                  Tercepat / Terlambat
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-bold text-2xl tabular-nums">
                  {monitoring?.latencySummary.minMs ?? 0} /{" "}
                  {monitoring?.latencySummary.maxMs ?? 0} ms
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  Rentang waktu pemrosesan
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-medium text-muted-foreground text-xs">
                  Aktivitas Bot Telegram
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-bold text-2xl tabular-nums">
                  {(monitoring?.totalBotInteractions ?? 0).toLocaleString(
                    "id-ID",
                  )}
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  Perintah bot diproses
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </section>
    </div>
  );
}
