import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

const { siteSettings } = schema;

export const HERO_PHOTO = "heroPhotoKey";

export async function getSetting(key: string): Promise<string | null> {
  const [row] = await getDb().select().from(siteSettings).where(eq(siteSettings.key, key));
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  await getDb()
    .insert(siteSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date() } });
}

export async function deleteSetting(key: string) {
  await getDb().delete(siteSettings).where(eq(siteSettings.key, key));
}

/**
 * Public URL for the home page photo, or null if none is set. The query string changes
 * whenever the photo is replaced, so browsers never show a stale one.
 */
export function heroPhotoUrl(key: string | null) {
  if (!key) return null;
  const version = key.slice(key.lastIndexOf("-") + 1, key.lastIndexOf("."));
  return `/photo?v=${version}`;
}
