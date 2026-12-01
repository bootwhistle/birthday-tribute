import { connection } from "next/server";
import { HERO_PHOTO, getSetting } from "@/lib/settings";
import { presignDownload } from "@/lib/storage";

/** The home page photo: a short-lived redirect to the file in storage. */
export async function GET() {
  await connection(); // always read the current setting, never a build-time copy
  const key = await getSetting(HERO_PHOTO);
  if (!key) return new Response("No photo", { status: 404 });

  const url = await presignDownload(key, { expiresIn: 24 * 3600 });
  return new Response(null, {
    status: 302,
    // Pages link here as /photo?v=<version>, so caching the redirect for an hour is safe.
    headers: { Location: url, "Cache-Control": "public, max-age=3600" },
  });
}
