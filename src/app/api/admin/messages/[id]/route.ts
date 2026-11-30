import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { isAdmin } from "@/lib/auth";
import { isUuid, jsonError, readJson } from "@/lib/http";
import { deleteObject } from "@/lib/storage";
import { updateMessageSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/messages/[id]">;

/** Moderate a message: approve/reject, reorder, or leave a private note. */
export async function PATCH(request: Request, ctx: Ctx) {
  if (!(await isAdmin(request))) return jsonError("Unauthorized", 401);
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError("Not found", 404);

  const parsed = updateMessageSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid update", 400);

  const { status, ...rest } = parsed.data;
  const [row] = await getDb()
    .update(schema.messages)
    .set({ ...rest, ...(status && { status, reviewedAt: new Date() }) })
    .where(eq(schema.messages.id, id))
    .returning({ id: schema.messages.id });

  return row ? NextResponse.json({ ok: true }) : jsonError("Not found", 404);
}

/** Permanently delete a message and its clip. */
export async function DELETE(request: Request, ctx: Ctx) {
  if (!(await isAdmin(request))) return jsonError("Unauthorized", 401);
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError("Not found", 404);

  const [row] = await getDb()
    .delete(schema.messages)
    .where(eq(schema.messages.id, id))
    .returning({ mediaKey: schema.messages.mediaKey });
  if (!row) return jsonError("Not found", 404);

  if (row.mediaKey) await deleteObject(row.mediaKey).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
