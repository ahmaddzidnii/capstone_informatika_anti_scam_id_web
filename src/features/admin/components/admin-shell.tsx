"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LuSearch } from "react-icons/lu";
import { AdminSidebar } from "@/components/admin-sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import type { AdminUserProfile } from "../constants";

function getInitials(name?: string | null) {
  if (!name) return "AD";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

interface AdminShellProps {
  adminUser: AdminUserProfile;
  children: React.ReactNode;
}

export function AdminShell({ adminUser, children }: AdminShellProps) {
  const router = useRouter();
  const [quickSearch, setQuickSearch] = useState("");

  function handleQuickSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = quickSearch.trim();
    if (!q) {
      router.push("/moderasi-laporan");
      return;
    }
    router.push(`/moderasi-laporan?q=${encodeURIComponent(q)}`);
  }

  return (
    <SidebarProvider>
      <AdminSidebar />

      <SidebarInset className="flex min-h-screen flex-col bg-background">
        {/* Top Navbar Admin */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-border border-b bg-background/90 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex flex-1 items-center gap-3">
            <SidebarTrigger className="-ml-1" />

            <form
              onSubmit={handleQuickSearch}
              className="relative w-full max-w-md"
            >
              <LuSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Cari isi pesan laporan dan tekan Enter..."
                className="h-9 w-full bg-muted/40 pl-9 text-sm"
              />
            </form>
          </div>

          {/* Profil Administrator */}
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="font-semibold text-foreground text-sm leading-none">
                {adminUser.name}
              </p>
              <p className="mt-1 text-muted-foreground text-xs">
                {adminUser.email}
              </p>
            </div>
            <Avatar className="h-9 w-9 border border-border">
              <AvatarImage
                src={adminUser.image ?? undefined}
                alt={adminUser.name}
              />
              <AvatarFallback className="bg-muted font-semibold text-foreground text-xs">
                {getInitials(adminUser.name)}
              </AvatarFallback>
            </Avatar>
          </div>
        </header>

        {/* Konten Utama */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
