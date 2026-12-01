/**
 * S3-compatible object storage (Cloudflare R2 in production, SeaweedFS locally).
 * Browsers upload straight to the bucket with presigned URLs, so large videos
 * never pass through the web server (Vercel caps request bodies at 4.5MB).
 */
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { requireEnv } from "./config";

const globalForS3 = globalThis as unknown as { s3?: S3Client };

function s3(): S3Client {
  globalForS3.s3 ??= new S3Client({
    endpoint: requireEnv("S3_ENDPOINT"),
    region: process.env.S3_REGION || "auto",
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: {
      accessKeyId: requireEnv("S3_ACCESS_KEY_ID"),
      secretAccessKey: requireEnv("S3_SECRET_ACCESS_KEY"),
    },
    // Newer SDKs add CRC32 checksums to presigned PUTs by default, which a
    // plain browser upload can't satisfy. Only send them when required.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return globalForS3.s3;
}

const bucket = () => requireEnv("S3_BUCKET");

export async function presignUpload(key: string, contentType: string, expiresIn = 3600) {
  return getSignedUrl(
    s3(),
    new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }),
    { expiresIn },
  );
}

export async function presignDownload(
  key: string,
  opts: { expiresIn?: number; filename?: string } = {},
) {
  return getSignedUrl(
    s3(),
    new GetObjectCommand({
      Bucket: bucket(),
      Key: key,
      ResponseContentDisposition: opts.filename
        ? `attachment; filename="${opts.filename.replace(/[^\w.-]/g, "_")}"`
        : undefined,
    }),
    { expiresIn: opts.expiresIn ?? 6 * 3600 },
  );
}

/** Returns the object's size in bytes, or null if it doesn't exist. */
export async function objectSize(key: string): Promise<number | null> {
  try {
    const head = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return head.ContentLength ?? 0;
  } catch {
    return null;
  }
}

export async function deleteObject(key: string) {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

const EXTENSIONS: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
  "video/3gpp": "3gp",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/aac": "aac",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function extensionFor(contentType: string) {
  return EXTENSIONS[contentType] ?? "bin";
}
