"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  LuArrowLeft,
  LuLoaderCircle,
  LuLogOut,
  LuShieldOff,
} from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";

interface AdminForbiddenViewProps {
  userName?: string | null;
  userEmail?: string | null;
}

export function AdminForbiddenView({
  userName,
  userEmail,
}: AdminForbiddenViewProps) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await authClient.signOut({
        fetchOptions: {
          onSuccess: () => {
            router.push("/login");
            router.refresh();
          },
        },
      });
    } catch {
      toast.add({
        type: "error",
        title: "Gagal keluar dari akun",
        description: "Silakan coba beberapa saat lagi.",
      });
      setIsSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-6 rounded-2xl border bg-card p-6 text-center shadow-xs sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <LuShieldOff className="h-7 w-7" />
        </div>

        <div className="space-y-2">
          <p className="font-mono font-semibold text-destructive text-xs uppercase tracking-wider">
            403 · Akses Ditolak
          </p>
          <h1 className="font-bold text-2xl tracking-tight">
            Halaman Khusus Administrator
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            Akun Anda{" "}
            {userEmail ? (
              <span className="font-medium text-foreground">
                ({userName ? `${userName} · ` : ""}
                {userEmail})
              </span>
            ) : null}{" "}
            tidak memiliki hak akses administrator untuk membuka panel
            monitoring dan moderasi laporan.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:justify-center">
          <Button
            variant="default"
            nativeButton={false}
            render={
              <Link href="/">
                <LuArrowLeft className="mr-2 h-4 w-4" />
                Kembali ke Beranda
              </Link>
            }
          />
          <Button
            type="button"
            variant="outline"
            disabled={isSigningOut}
            onClick={handleSignOut}
          >
            {isSigningOut ? (
              <LuLoaderCircle className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <LuLogOut className="mr-2 h-4 w-4" />
            )}
            Ganti Akun
          </Button>
        </div>
      </div>
    </div>
  );
}
