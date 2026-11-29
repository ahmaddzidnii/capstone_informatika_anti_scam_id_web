"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  LuExternalLink,
  LuFlag,
  LuHistory,
  LuHouse,
  LuLoaderCircle,
  LuLogOut,
  LuServer,
  LuUsers,
} from "react-icons/lu";
import { Logo } from "@/components/logo";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";

const NAV_ITEMS = [
  {
    title: "Dasbor",
    href: "/dashboard",
    icon: LuHouse,
  },
  {
    title: "Riwayat Pemeriksaan",
    href: "/riwayat-pemeriksaan",
    icon: LuHistory,
  },
  {
    title: "Moderasi Laporan",
    href: "/moderasi-laporan",
    icon: LuFlag,
  },
  {
    title: "Monitoring Sistem",
    href: "/monitoring-sistem",
    icon: LuServer,
  },
  {
    title: "Manajemen Pengguna",
    href: "/pengguna",
    icon: LuUsers,
  },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await authClient.signOut({
        fetchOptions: {
          onSuccess: () => {
            router.push("/");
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
    <Sidebar className="border-border border-r">
      {/* Header Brand + Badge Admin */}
      <SidebarHeader className="h-16 justify-center border-border border-b px-4">
        <div className="flex items-center justify-between gap-2">
          <Link href="/dashboard" aria-label="AntiScamID Admin">
            <Logo size="sm" />
          </Link>
          <Badge variant="secondary" className="font-semibold text-[11px]">
            Admin
          </Badge>
        </div>
      </SidebarHeader>

      {/* Menu Navigasi */}
      <SidebarContent className="px-2 py-4">
        <SidebarGroup>
          <SidebarGroupLabel className="px-3 text-[11px] uppercase tracking-wider">
            Panel Administrator
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={isActive}
                      className="h-10 gap-3 px-3 font-medium"
                      render={
                        <Link href={item.href}>
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.title}</span>
                        </Link>
                      }
                    />
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* Footer Navigasi Portal & Keluar */}
      <SidebarFooter className="space-y-1 border-border border-t p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="h-9 gap-3 px-3 font-medium text-muted-foreground hover:text-foreground"
              render={
                <Link href="/">
                  <LuExternalLink className="h-4 w-4 shrink-0" />
                  <span>Portal Publik</span>
                </Link>
              }
            />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              disabled={isSigningOut}
              onClick={handleSignOut}
              className="h-9 gap-3 px-3 font-medium text-muted-foreground hover:text-destructive"
            >
              {isSigningOut ? (
                <LuLoaderCircle className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <LuLogOut className="h-4 w-4 shrink-0" />
              )}
              <span>{isSigningOut ? "Keluar..." : "Keluar"}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
