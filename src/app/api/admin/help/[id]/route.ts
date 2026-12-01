import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { isAdmin } from "@/lib/auth";
import { isUuid, jsonError, readJson } from "@/lib/http";
import { updateHelpRequestSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/help/[id]">;

/** Mark a help request resolved, or reopen it. */
export async function PATCH(request: Request, ctx: Ctx) {
  if (!(await isAdmin(request))) return jsonError("Unauthorized", 401);
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError("Not found", 404);

  const parsed = updateHelpRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid update", 400);

  const { resolved } = parsed.data;
  const [row] = await getDb()
    .update(schema.helpRequests)
    .set({ resolved, resolvedAt: resolved ? new Date() : null })
    .where(eq(schema.helpRequests.id, id))
    .returning({ id: schema.helpRequests.id });

  return row ? NextResponse.json({ ok: true }) : jsonError("Not found", 404);
}

export async function DELETE(request: Request, ctx: Ctx) {
  if (!(await isAdmin(request))) return jsonError("Unauthorized", 401);
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError("Not found", 404);

  const [row] = await getDb()
    .delete(schema.helpRequests)
    .where(eq(schema.helpRequests.id, id))
    .returning({ id: schema.helpRequests.id });

  return row ? NextResponse.json({ ok: true }) : jsonError("Not found", 404);
}
