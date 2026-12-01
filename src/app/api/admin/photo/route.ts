import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";
import { HERO_PHOTO, deleteSetting, getSetting, heroPhotoUrl, setSetting } from "@/lib/settings";
import { deleteObject, extensionFor, objectSize, presignUpload } from "@/lib/storage";
import { MAX_PHOTO_BYTES, photoCompleteSchema, photoUploadSchema } from "@/lib/validation";

/** Step 1: get a presigned URL. The browser then PUTs the photo straight to storage. */
export async function POST(request: Request) {
  if (!(await isAdmin(request))) return jsonError("Unauthorized", 401);
  const parsed = photoUploadSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid photo", 400);

  const { contentType } = parsed.data;
  const key = `site/hero-${randomUUID()}.${extensionFor(contentType)}`;
  return NextResponse.json({ key, url: await presignUpload(key, contentType) });
}

/** Step 2: after the upload, check the file is really there and make it the home page photo. */
export async function PUT(request: Request) {
  if (!(await isAdmin(request))) return jsonError("Unauthorized", 401);
  const parsed = photoCompleteSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid photo", 400);

  const { key } = parsed.data;
  const size = await objectSize(key);
  if (size === null) return jsonError("We couldn't find the uploaded photo. Please try again.", 409);
  if (size > MAX_PHOTO_BYTES) {
    await deleteObject(key).catch(() => undefined);
    return jsonError("That photo is too large (15 MB max).", 413);
  }

  const previous = await getSetting(HERO_PHOTO);
  await setSetting(HERO_PHOTO, key);
  if (previous && previous !== key) await deleteObject(previous).catch(() => undefined);

  return NextResponse.json({ url: heroPhotoUrl(key) });
}

/** Remove the photo from the home page. */
export async function DELETE(request: Request) {
  if (!(await isAdmin(request))) return jsonError("Unauthorized", 401);
  const previous = await getSetting(HERO_PHOTO);
  await deleteSetting(HERO_PHOTO);
  if (previous) await deleteObject(previous).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
