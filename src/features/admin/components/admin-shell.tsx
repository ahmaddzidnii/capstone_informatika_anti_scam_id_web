"use client";

import { AdminSidebar } from "@/components/admin-sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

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
  return (
    <SidebarProvider>
      <AdminSidebar />

      <SidebarInset className="flex min-h-screen flex-col bg-background">
        {/* Top Navbar Admin */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-border border-b bg-background/90 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex flex-1 items-center gap-3">
            <SidebarTrigger className="-ml-1" />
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
