export type PredictionLabelValue = "SCAM" | "NORMAL" | "UNCERTAIN";
export type InputSourceValue = "WEB_TEXT" | "WEB_DOCUMENT" | "TELEGRAM_BOT";
export type ReportPlatformValue =
  | "SMS"
  | "WHATSAPP"
  | "TELEGRAM"
  | "EMAIL"
  | "OTHER";
export type ScamModusValue =
  | "FAKE_PRIZE"
  | "JOB_SCAM"
  | "BANK_IMPERSONATION"
  | "INVESTMENT"
  | "TRANSFER_REQUEST"
  | "OTP_PHISHING"
  | "OTHER";
export type ReportStatusValue =
  | "PENDING"
  | "IN_REVIEW"
  | "VERIFIED_SCAM"
  | "INSUFFICIENT_EVIDENCE"
  | "REJECTED";

export interface AdminUserProfile {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role: string;
}

export const REPORT_STATUS_OPTIONS: Array<{
  value: ReportStatusValue;
  label: string;
}> = [
  { value: "PENDING", label: "Menunggu Verifikasi" },
  { value: "IN_REVIEW", label: "Sedang Ditinjau" },
  { value: "VERIFIED_SCAM", label: "Terverifikasi Penipuan" },
  { value: "INSUFFICIENT_EVIDENCE", label: "Tidak Cukup Bukti" },
  { value: "REJECTED", label: "Ditolak" },
];

export const REPORT_STATUS_META: Record<
  ReportStatusValue,
  {
    label: string;
    variant: "default" | "secondary" | "destructive" | "outline";
    badgeClass: string;
  }
> = {
  PENDING: {
    label: "Menunggu Verifikasi",
    variant: "outline",
    badgeClass:
      "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  IN_REVIEW: {
    label: "Sedang Ditinjau",
    variant: "secondary",
    badgeClass:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  },
  VERIFIED_SCAM: {
    label: "Terverifikasi Penipuan",
    variant: "destructive",
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  },
  INSUFFICIENT_EVIDENCE: {
    label: "Tidak Cukup Bukti",
    variant: "outline",
    badgeClass: "border-border bg-muted/60 text-muted-foreground",
  },
  REJECTED: {
    label: "Ditolak",
    variant: "outline",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
};

export const SCAM_MODUS_OPTIONS: Array<{
  value: ScamModusValue;
  label: string;
}> = [
  { value: "FAKE_PRIZE", label: "Hadiah / Undian Palsu" },
  { value: "JOB_SCAM", label: "Lowongan Kerja Bodong" },
  { value: "BANK_IMPERSONATION", label: "Mengatasnamakan Bank" },
  { value: "INVESTMENT", label: "Investasi Bodong" },
  { value: "TRANSFER_REQUEST", label: "Permintaan Transfer" },
  { value: "OTP_PHISHING", label: "Phishing / OTP" },
  { value: "OTHER", label: "Lainnya" },
];

export const SCAM_MODUS_LABEL: Record<ScamModusValue, string> = {
  FAKE_PRIZE: "Hadiah / Undian Palsu",
  JOB_SCAM: "Lowongan Kerja Bodong",
  BANK_IMPERSONATION: "Mengatasnamakan Bank",
  INVESTMENT: "Investasi Bodong",
  TRANSFER_REQUEST: "Permintaan Transfer",
  OTP_PHISHING: "Phishing / OTP",
  OTHER: "Lainnya",
};

export const PLATFORM_LABEL: Record<ReportPlatformValue, string> = {
  SMS: "SMS",
  WHATSAPP: "WhatsApp",
  TELEGRAM: "Telegram",
  EMAIL: "Email",
  OTHER: "Lainnya",
};

export const INPUT_SOURCE_LABEL: Record<InputSourceValue, string> = {
  WEB_TEXT: "Web (Teks)",
  WEB_DOCUMENT: "Web (Dokumen)",
  TELEGRAM_BOT: "Telegram Bot",
};

export const PREDICTION_LABEL_META: Record<
  PredictionLabelValue,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
  }
> = {
  SCAM: {
    label: "Indikasi Penipuan",
    shortLabel: "Penipuan",
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  },
  NORMAL: {
    label: "Pesan Normal",
    shortLabel: "Normal",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  UNCERTAIN: {
    label: "Belum Pasti",
    shortLabel: "Belum Pasti",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
};

export function formatDateTimeId(date: Date | string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function formatShortDateId(date: Date | string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
  }).format(new Date(date));
}

export function formatConfidencePercent(score: number, label: string): number {
  const raw = score <= 1 ? Math.round(score * 100) : Math.round(score);
  const normalized = label.trim().toUpperCase();
  return normalized === "NORMAL" ? Math.max(0, 100 - raw) : Math.min(100, raw);
}

function escapeCsvCell(value: unknown): string {
  const str =
    value === null || value === undefined
      ? ""
      : value instanceof Date
        ? value.toISOString()
        : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportRecordsToCsv(
  rows: Array<Record<string, unknown>>,
  filename: string,
) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0] ?? {});
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) =>
      headers.map((header) => escapeCsvCell(row[header])).join(","),
    ),
  ];
  const csvContent = `\uFEFF${lines.join("\r\n")}`;
  triggerFileDownload(
    new Blob([csvContent], { type: "text/csv;charset=utf-8;" }),
    filename,
  );
}

export function exportRecordsToJson(
  rows: Array<Record<string, unknown>>,
  filename: string,
) {
  const jsonContent = JSON.stringify(rows, null, 2);
  triggerFileDownload(
    new Blob([jsonContent], { type: "application/json;charset=utf-8;" }),
    filename,
  );
}
