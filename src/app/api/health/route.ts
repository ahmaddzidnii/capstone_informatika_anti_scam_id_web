import { NextResponse } from "next/server";
import { env } from "@/env";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

type ServiceHealth = {
  status: "ok" | "error" | "degraded" | "mock" | "unconfigured";
  latencyMs: number;
};

async function checkDatabase(): Promise<ServiceHealth> {
  const start = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: "ok",
      latencyMs: Math.round(performance.now() - start),
    };
  } catch {
    return {
      status: "error",
      latencyMs: Math.round(performance.now() - start),
    };
  }
}

async function checkAiService(): Promise<ServiceHealth> {
  if (env.USE_MOCK_AI) {
    return { status: "mock", latencyMs: 0 };
  }
  if (!env.AI_API_URL) {
    return { status: "unconfigured", latencyMs: 0 };
  }

  const start = performance.now();
  try {
    const baseUrl = env.AI_API_URL.replace(/\/$/, "");
    const res = await fetch(`${baseUrl}/health`, {
      headers: env.AI_API_KEY ? { "X-API-Key": env.AI_API_KEY } : undefined,
      signal: AbortSignal.timeout(3000),
    });
    return {
      status: res.ok ? "ok" : "degraded",
      latencyMs: Math.round(performance.now() - start),
    };
  } catch {
    return {
      status: "degraded",
      latencyMs: Math.round(performance.now() - start),
    };
  }
}

/** Public lightweight health endpoint for uptime probes and deployment checks. */
export async function GET() {
  const [database, ai] = await Promise.all([checkDatabase(), checkAiService()]);
  const isHealthy =
    database.status === "ok" && (ai.status === "ok" || ai.status === "mock");

  return NextResponse.json(
    {
      status: isHealthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      services: { database, ai },
    },
    {
      status: isHealthy ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
