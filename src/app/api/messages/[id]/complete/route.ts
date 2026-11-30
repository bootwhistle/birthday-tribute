import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { siteConfig } from "@/lib/config";
import { isUuid, jsonError } from "@/lib/http";
import { deleteObject, objectSize } from "@/lib/storage";

/** Called by the browser after its direct-to-storage upload finishes. */
export async function POST(_request: Request, ctx: RouteContext<"/api/messages/[id]/complete">) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError("Not found", 404);

  const db = getDb();
  const [row] = await db.select().from(schema.messages).where(eq(schema.messages.id, id));
  if (!row?.mediaKey) return jsonError("Not found", 404);
  if (row.uploadComplete) return NextResponse.json({ ok: true });

  // Trust the bucket, not the client: confirm the file exists and check its real size.
  const size = await objectSize(row.mediaKey);
  if (size === null) return jsonError("We couldn't find the uploaded file. Please try again.", 409);

  if (size > siteConfig().maxUploadMb * 1024 * 1024) {
    await deleteObject(row.mediaKey);
    return jsonError("That file is too large.", 413);
  }

  await db
    .update(schema.messages)
    .set({ uploadComplete: true, mediaBytes: size })
    .where(eq(schema.messages.id, id));

  return NextResponse.json({ ok: true });
}
