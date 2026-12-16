import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@/env";
import {
  DEFAULT_TELEGRAM_BOT_URL,
  getTelegramBotUrl,
} from "@/lib/telegram-url";

const { mockQueryRaw } = vi.hoisted(() => ({
  mockQueryRaw: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    $queryRaw: mockQueryRaw,
  },
}));

import { GET } from "@/app/api/health/route";

describe("GET /api/health", () => {
  const originalUseMock = env.USE_MOCK_AI;
  const originalAiUrl = env.AI_API_URL;
  const originalAiKey = env.AI_API_KEY;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockQueryRaw.mockReset();
    (env as { USE_MOCK_AI: boolean }).USE_MOCK_AI = false;
    (env as { AI_API_URL?: string }).AI_API_URL = "http://ai:8000";
    (env as { AI_API_KEY?: string }).AI_API_KEY = "test-key";
  });

  afterEach(() => {
    (env as { USE_MOCK_AI: boolean }).USE_MOCK_AI = originalUseMock;
    (env as { AI_API_URL?: string }).AI_API_URL = originalAiUrl;
    (env as { AI_API_KEY?: string }).AI_API_KEY = originalAiKey;
  });

  it("mengembalikan HTTP 200 status ok ketika database dan AI sehat", async () => {
    mockQueryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "ok" }), { status: 200 }),
    );

    const res = await GET();
    const body = (await res.json()) as {
      status: string;
      services: { database: { status: string }; ai: { status: string } };
    };

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(body.status).toBe("ok");
    expect(body.services.database.status).toBe("ok");
    expect(body.services.ai.status).toBe("ok");
  });

  it("mengembalikan HTTP 503 status degraded ketika database gagal", async () => {
    mockQueryRaw.mockRejectedValueOnce(new Error("connection refused"));
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "ok" }), { status: 200 }),
    );

    const res = await GET();
    const body = (await res.json()) as {
      status: string;
      services: { database: { status: string }; ai: { status: string } };
    };

    expect(res.status).toBe(503);
    expect(body.status).toBe("degraded");
    expect(body.services.database.status).toBe("error");
  });

  it("mengembalikan HTTP 503 status degraded ketika AI tidak dapat dijangkau", async () => {
    mockQueryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new Error("fetch failed"),
    );

    const res = await GET();
    const body = (await res.json()) as {
      status: string;
      services: { database: { status: string }; ai: { status: string } };
    };

    expect(res.status).toBe(503);
    expect(body.status).toBe("degraded");
    expect(body.services.ai.status).toBe("degraded");
  });
});

describe("getTelegramBotUrl", () => {
  const originalTelegramBotUrl = process.env.TELEGRAM_BOT_URL;
  const originalPublicTelegramBotUrl =
    process.env["NEXT_PUBLIC_TELEGRAM_BOT_URL"];

  afterEach(() => {
    if (originalTelegramBotUrl === undefined) {
      delete process.env.TELEGRAM_BOT_URL;
    } else {
      process.env.TELEGRAM_BOT_URL = originalTelegramBotUrl;
    }

    if (originalPublicTelegramBotUrl === undefined) {
      delete process.env["NEXT_PUBLIC_TELEGRAM_BOT_URL"];
    } else {
      process.env["NEXT_PUBLIC_TELEGRAM_BOT_URL"] =
        originalPublicTelegramBotUrl;
    }
  });

  it("mengabaikan dummy_bot dan jatuh ke DEFAULT_TELEGRAM_BOT_URL", () => {
    delete process.env.TELEGRAM_BOT_URL;
    process.env["NEXT_PUBLIC_TELEGRAM_BOT_URL"] = "https://t.me/dummy_bot";
    expect(getTelegramBotUrl()).toBe(DEFAULT_TELEGRAM_BOT_URL);
  });

  it("mengembalikan default ketika kedua env kosong", () => {
    delete process.env.TELEGRAM_BOT_URL;
    delete process.env["NEXT_PUBLIC_TELEGRAM_BOT_URL"];
    expect(getTelegramBotUrl()).toBe(DEFAULT_TELEGRAM_BOT_URL);
  });

  it("menggunakan URL bot valid dari runtime NEXT_PUBLIC_TELEGRAM_BOT_URL atau TELEGRAM_BOT_URL", () => {
    delete process.env.TELEGRAM_BOT_URL;
    process.env["NEXT_PUBLIC_TELEGRAM_BOT_URL"] =
      "https://t.me/antiscamid_prod_bot";
    expect(getTelegramBotUrl()).toBe("https://t.me/antiscamid_prod_bot");

    process.env.TELEGRAM_BOT_URL = "https://t.me/antiscamid_custom_bot";
    expect(getTelegramBotUrl()).toBe("https://t.me/antiscamid_custom_bot");
  });
});
