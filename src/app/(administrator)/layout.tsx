import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminForbiddenView } from "@/features/admin/components/admin-forbidden";
import { AdminShell } from "@/features/admin/components/admin-shell";
import { auth } from "@/lib/auth";
import { callbackSDK } from "@/lib/callback-sdk";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const reqHeaders = await headers();
  const session = await auth.api.getSession({
    headers: reqHeaders,
  });

  if (!session) {
    const rawUrl = reqHeaders.get("x-url");

    if (rawUrl) {
      const parsed = new URL(rawUrl);
      const query = Object.fromEntries(parsed.searchParams.entries());

      const loginUrl = callbackSDK.createLoginRedirect({
        path: parsed.pathname,
        ...(Object.keys(query).length > 0 ? { query } : {}),
      });

      redirect(loginUrl);
    }

    redirect("/login");
  }

  const roles =
    session.user.role?.split(",").map((r) => r.trim().toLowerCase()) ?? [];

  if (!roles.includes("admin")) {
    return (
      <AdminForbiddenView
        userName={session.user.name}
        userEmail={session.user.email}
      />
    );
  }

  return (
    <AdminShell
      adminUser={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
        role: session.user.role ?? "admin",
      }}
    >
      {children}
    </AdminShell>
  );
}
