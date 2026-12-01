import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { jsonError, readJson } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createHelpRequestSchema } from "@/lib/validation";

/** A guest reports a problem. Stored for the admin page only; no email is sent. */
export async function POST(request: Request) {
  if (!rateLimit(`help:${clientIp(request)}`, 5, 60 * 60 * 1000)) {
    return jsonError("Too many reports from this device. Please try again later.", 429);
  }

  const parsed = createHelpRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid request", 400);
  const input = parsed.data;

  // Honeypot filled in: pretend it worked.
  if (input.website) return NextResponse.json({ ok: true }, { status: 201 });

  await getDb().insert(schema.helpRequests).values({
    name: input.name,
    email: input.email,
    body: input.body,
    userAgent: request.headers.get("user-agent")?.slice(0, 400),
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
