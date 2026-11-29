"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  LuBan,
  LuChevronLeft,
  LuChevronRight,
  LuCircleAlert,
  LuLoaderCircle,
  LuRotateCcw,
  LuSearch,
  LuShieldCheck,
  LuUserCheck,
  LuUsers,
} from "react-icons/lu";
import { useAuth } from "@/components/auth-context";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { formatDateTimeId } from "@/features/admin/constants";
import { useTRPC } from "@/trpc/client";

const PAGE_SIZE = 10;

const ROLE_FILTER_ITEMS = [
  { value: "all", label: "Semua Role" },
  { value: "admin", label: "Administrator" },
  { value: "user", label: "Pengguna Biasa" },
];

const STATUS_FILTER_ITEMS = [
  { value: "all", label: "Semua Status" },
  { value: "active", label: "Aktif" },
  { value: "banned", label: "Dibatasi (Banned)" },
];

function getInitials(name?: string | null) {
  if (!name) return "U";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function ManajemenPenggunaPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { user: currentAuthUser } = useAuth();

  const currentAdminId = currentAuthUser?.id ?? "";

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "admin" | "user">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "banned">(
    "all",
  );
  const [currentPage, setCurrentPage] = useState(1);

  const [roleTarget, setRoleTarget] = useState<{
    id: string;
    name: string;
    nextRole: "user" | "admin";
  } | null>(null);
  const [banTarget, setBanTarget] = useState<{
    id: string;
    name: string;
    nextBanned: boolean;
  } | null>(null);
  const [banReason, setBanReason] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== debouncedSearch) {
        setDebouncedSearch(searchInput);
        setCurrentPage(1);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  const usersQuery = useQuery(
    trpc.admin.listUsers.queryOptions({
      page: currentPage,
      pageSize: PAGE_SIZE,
      role: roleFilter,
      status: statusFilter,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    }),
  );

  const roleMutation = useMutation({
    ...trpc.admin.updateUserRole.mutationOptions(),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.admin.listUsers.queryKey(),
      });
      toast.add({
        type: "success",
        title: "Role pengguna diperbarui",
        description: `${updated.name} kini berperan sebagai ${updated.role === "admin" ? "Administrator" : "Pengguna Biasa"}.`,
      });
      setRoleTarget(null);
    },
    onError: (err) => {
      toast.add({
        type: "error",
        title: "Gagal memperbarui role",
        description: err.message || "Terjadi kesalahan.",
      });
    },
  });

  const banMutation = useMutation({
    ...trpc.admin.toggleUserBan.mutationOptions(),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.admin.listUsers.queryKey(),
      });
      toast.add({
        type: "success",
        title: updated.banned
          ? "Akun pengguna dibatasi"
          : "Pembatasan akun dicabut",
        description: updated.banned
          ? `Sesi aktif ${updated.name} telah dicabut.`
          : `${updated.name} kini dapat mengakses sistem kembali.`,
      });
      setBanTarget(null);
      setBanReason("");
    },
    onError: (err) => {
      toast.add({
        type: "error",
        title: "Gagal memperbarui status akun",
        description: err.message || "Terjadi kesalahan.",
      });
    },
  });

  const data = usersQuery.data;
  const isLoading = usersQuery.isLoading;
  const isError = usersQuery.isError;

  const isFiltered =
    debouncedSearch !== "" || roleFilter !== "all" || statusFilter !== "all";

  function handleConfirmRoleChange() {
    if (!roleTarget) return;

    roleMutation.mutate({
      userId: roleTarget.id,
      role: roleTarget.nextRole,
    });
  }

  function handleConfirmBanToggle() {
    if (!banTarget) return;

    banMutation.mutate({
      userId: banTarget.id,
      banned: banTarget.nextBanned,
      banReason: banTarget.nextBanned
        ? banReason.trim() || undefined
        : undefined,
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-bold text-2xl tracking-tight sm:text-3xl">
          Manajemen Pengguna &amp; Hak Akses
        </h1>
        <p className="text-muted-foreground text-sm">
          Kelola peran administrator (RBAC) dan pembatasan akses akun pengguna
          yang melakukan penyalahgunaan sistem.
        </p>
      </div>

      {isError && (
        <Alert variant="destructive">
          <LuCircleAlert className="h-4 w-4" />
          <AlertTitle>Gagal memuat data pengguna</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {usersQuery.error?.message ??
                "Terjadi kesalahan saat membaca daftar pengguna."}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void usersQuery.refetch()}
            >
              Muat Ulang
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Ringkasan KPI Pengguna */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="font-medium text-muted-foreground text-sm">
              Total Pengguna Terdaftar
            </CardTitle>
            <LuUsers className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="font-bold text-3xl tabular-nums">
              {isLoading ? "—" : (data?.summary.totalUsers ?? 0)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="font-medium text-muted-foreground text-sm">
              Total Administrator
            </CardTitle>
            <LuShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <p className="font-bold text-3xl tabular-nums">
              {isLoading ? "—" : (data?.summary.totalAdmins ?? 0)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="font-medium text-muted-foreground text-sm">
              Akun Dibatasi (Banned)
            </CardTitle>
            <LuBan className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <p className="font-bold text-3xl tabular-nums">
              {isLoading ? "—" : (data?.summary.totalBanned ?? 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex-1 sm:min-w-[240px] sm:max-w-xs">
          <LuSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari nama atau email..."
            className="pl-9"
          />
        </div>

        <Select
          items={ROLE_FILTER_ITEMS}
          value={roleFilter}
          onValueChange={(val) => {
            if (val === "all" || val === "admin" || val === "user") {
              setRoleFilter(val);
              setCurrentPage(1);
            }
          }}
        >
          <SelectTrigger className="w-full sm:w-[190px]">
            <SelectValue placeholder="Filter Role" />
          </SelectTrigger>
          <SelectContent>
            {ROLE_FILTER_ITEMS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          items={STATUS_FILTER_ITEMS}
          value={statusFilter}
          onValueChange={(val) => {
            if (val === "all" || val === "active" || val === "banned") {
              setStatusFilter(val);
              setCurrentPage(1);
            }
          }}
        >
          <SelectTrigger className="w-full sm:w-[200px]">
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

        {isFiltered && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchInput("");
              setDebouncedSearch("");
              setRoleFilter("all");
              setStatusFilter("all");
              setCurrentPage(1);
            }}
            className="gap-1.5 text-muted-foreground"
          >
            <LuRotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      {/* Tabel Pengguna */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="font-semibold text-base">
            Daftar Akun ({data?.total ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Pengguna</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Aktivitas</TableHead>
                  <TableHead className="whitespace-nowrap">Bergabung</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton
                    <TableRow key={idx}>
                      <TableCell colSpan={6}>
                        <Skeleton className="h-10 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : !data || data.items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="h-24 text-center text-muted-foreground text-sm"
                    >
                      Tidak ada pengguna yang sesuai dengan filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.items.map((u) => {
                    const isSelf = u.id === currentAdminId;
                    const isAdmin = u.role === "admin";
                    const isBanned = Boolean(u.banned);

                    return (
                      <TableRow key={u.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-8 w-8 border">
                              <AvatarImage
                                src={u.image ?? undefined}
                                alt={u.name}
                              />
                              <AvatarFallback className="font-semibold text-xs">
                                {getInitials(u.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-medium text-sm">
                                <span className="truncate">{u.name}</span>
                                {isSelf && (
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px]"
                                  >
                                    Anda
                                  </Badge>
                                )}
                              </div>
                              <p className="truncate text-muted-foreground text-xs">
                                {u.email}
                              </p>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          {isAdmin ? (
                            <Badge className="gap-1">
                              <LuShieldCheck className="h-3 w-3" />
                              Admin
                            </Badge>
                          ) : (
                            <Badge variant="outline">User</Badge>
                          )}
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          {isBanned ? (
                            <div className="space-y-0.5">
                              <Badge variant="destructive">Dibatasi</Badge>
                              {u.banReason && (
                                <p className="max-w-[180px] truncate text-[11px] text-muted-foreground">
                                  {u.banReason}
                                </p>
                              )}
                            </div>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            >
                              Aktif
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-muted-foreground text-xs tabular-nums">
                          {u._count.checks} cek · {u._count.reports} lapor
                          {u._count.reportReviews > 0
                            ? ` · ${u._count.reportReviews} tinjau`
                            : ""}
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-muted-foreground text-xs">
                          {formatDateTimeId(u.createdAt)}
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isSelf}
                              onClick={() =>
                                setRoleTarget({
                                  id: u.id,
                                  name: u.name,
                                  nextRole: isAdmin ? "user" : "admin",
                                })
                              }
                            >
                              {isAdmin ? "Jadikan User" : "Jadikan Admin"}
                            </Button>

                            <Button
                              type="button"
                              variant={isBanned ? "outline" : "destructive"}
                              size="sm"
                              disabled={isSelf}
                              onClick={() => {
                                setBanReason("");
                                setBanTarget({
                                  id: u.id,
                                  name: u.name,
                                  nextBanned: !isBanned,
                                });
                              }}
                            >
                              {isBanned ? (
                                <>
                                  <LuUserCheck className="mr-1.5 h-3.5 w-3.5" />
                                  Aktifkan
                                </>
                              ) : (
                                <>
                                  <LuBan className="mr-1.5 h-3.5 w-3.5" />
                                  Batasi
                                </>
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {data && data.totalPages > 1 && (
            <div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
              <p className="text-muted-foreground text-xs">
                Halaman {data.page} dari {data.totalPages} ({data.total} akun)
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

      {/* Dialog Konfirmasi Ubah Role */}
      <Dialog
        open={Boolean(roleTarget)}
        onOpenChange={(open) => {
          if (!open && !roleMutation.isPending) setRoleTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Konfirmasi Perubahan Role</DialogTitle>
            <DialogDescription>
              {roleTarget?.nextRole === "admin"
                ? `Berikan hak akses Administrator penuh kepada ${roleTarget?.name}?`
                : `Turunkan hak akses ${roleTarget?.name} menjadi Pengguna Biasa?`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 pt-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={roleMutation.isPending}
              onClick={() => setRoleTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={roleMutation.isPending}
              onClick={handleConfirmRoleChange}
            >
              {roleMutation.isPending && (
                <LuLoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              )}
              Ya, Simpan Perubahan
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Batasi / Aktifkan Akun */}
      <Dialog
        open={Boolean(banTarget)}
        onOpenChange={(open) => {
          if (!open && !banMutation.isPending) setBanTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {banTarget?.nextBanned
                ? "Batasi Akun Pengguna"
                : "Aktifkan Kembali Akun"}
            </DialogTitle>
            <DialogDescription>
              {banTarget?.nextBanned
                ? `Membatasi ${banTarget?.name} akan mencabut seluruh sesi login aktif akun tersebut.`
                : `Aktifkan kembali akses ${banTarget?.name} ke AntiScamID?`}
            </DialogDescription>
          </DialogHeader>

          {banTarget?.nextBanned && (
            <div className="space-y-1.5 pt-2">
              <Label htmlFor="ban-reason-input" className="text-xs">
                Alasan Pembatasan (Opsional)
              </Label>
              <Textarea
                id="ban-reason-input"
                maxLength={500}
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Mis. mengirimkan laporan spam berulang..."
                className="min-h-[84px] resize-none text-sm"
              />
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={banMutation.isPending}
              onClick={() => setBanTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={banTarget?.nextBanned ? "destructive" : "default"}
              disabled={banMutation.isPending}
              onClick={handleConfirmBanToggle}
            >
              {banMutation.isPending && (
                <LuLoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              )}
              {banTarget?.nextBanned ? "Batasi Akun" : "Aktifkan Kembali"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
