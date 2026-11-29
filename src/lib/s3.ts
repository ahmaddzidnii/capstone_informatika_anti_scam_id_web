/** biome-ignore-all lint/style/noNonNullAssertion:ok */

import crypto from "node:crypto";
import {
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const s3 = new S3Client({
  region: process.env.S3_REGION ?? "us-east-005",
  endpoint: process.env.S3_ENDPOINT,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID!,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
  },
});

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export async function uploadEvidenceToS3(file: File): Promise<string> {
  const ext = ALLOWED_MIME_TO_EXT[file.type];
  if (!ext) {
    throw new Error("Format file bukti tidak didukung.");
  }

  const key = `reports/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  await s3.send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET_NAME!,
      Key: key,
      Body: buffer,
      ContentType: file.type,
    }),
  );

  return key;
}

export async function getEvidenceSignedUrl(
  key: string,
  fileName?: string,
  expiresInSeconds = 900,
): Promise<string> {
  const safeName = fileName ? encodeURIComponent(fileName) : undefined;

  const command = new GetObjectCommand({
    Bucket: process.env.S3_BUCKET_NAME!,
    Key: key,
    ResponseContentDisposition: safeName
      ? `inline; filename="${safeName}"`
      : "inline",
  });

  return getSignedUrl(s3, command, { expiresIn: expiresInSeconds });
}

export async function checkS3Health() {
  const bucket = process.env.S3_BUCKET_NAME;
  if (
    !bucket ||
    !process.env.S3_ENDPOINT ||
    !process.env.S3_ACCESS_KEY_ID ||
    !process.env.S3_SECRET_ACCESS_KEY
  ) {
    return {
      status: "unconfigured" as const,
      latencyMs: 0,
      detail: "Variabel Backblaze S3 belum lengkap",
    };
  }

  const start = performance.now();
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }), {
      abortSignal: AbortSignal.timeout(3000),
    });

    return {
      status: "ok" as const,
      latencyMs: Math.round(performance.now() - start),
      detail: `Bucket ${bucket} terhubung`,
    };
  } catch (error) {
    return {
      status: "degraded" as const,
      latencyMs: Math.round(performance.now() - start),
      detail:
        error instanceof Error ? error.message : "Gagal mengakses bucket B2",
    };
  }
}
