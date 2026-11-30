import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { siteConfig } from "@/lib/config";
import { jsonError, readJson } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { extensionFor, presignUpload } from "@/lib/storage";
import { createMessageSchema } from "@/lib/validation";

/**
 * Create a guest message. If a clip is attached, the response carries a
 * presigned URL; the browser PUTs the file straight to storage, then calls
 * POST /api/messages/:id/complete.
 */
export async function POST(request: Request) {
  const config = siteConfig();
  if (!config.submissionsOpen) return jsonError("Messages are closed. Thank you!", 403);

  if (!rateLimit(`submit:${clientIp(request)}`, 10, 60 * 60 * 1000)) {
    return jsonError("Too many messages from this device. Please try again later.", 429);
  }

  const parsed = createMessageSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid message", 400);
  }
  const input = parsed.data;

  // Honeypot filled in: pretend it worked so bots don't adapt.
  if (input.website) return NextResponse.json({ id: randomUUID() }, { status: 201 });

  const media = input.media;
  if (media && media.bytes > config.maxUploadMb * 1024 * 1024) {
    return jsonError(`Files must be under ${config.maxUploadMb}MB.`, 413);
  }

  const id = randomUUID();
  const day = new Date().toISOString().slice(0, 10);
  const mediaKey = media ? `media/${day}/${id}.${extensionFor(media.contentType)}` : null;

  await getDb()
    .insert(schema.messages)
    .values({
      id,
      name: input.name,
      relationship: input.relationship,
      email: input.email,
      body: input.body,
      showOnTribute: input.showOnTribute,
      mediaKind: media?.kind ?? "none",
      mediaSource: media?.source,
      mediaKey,
      mediaType: media?.contentType,
      mediaBytes: media?.bytes,
      uploadComplete: !media,
    });

  const upload =
    media && mediaKey
      ? { url: await presignUpload(mediaKey, media.contentType), contentType: media.contentType }
      : undefined;

  return NextResponse.json({ id, upload }, { status: 201 });
}
