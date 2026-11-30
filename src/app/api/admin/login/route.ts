import { NextResponse } from "next/server";
import { z } from "zod";
import { checkPassword, startSession } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const body = z.object({ password: z.string().min(1).max(200) });

export async function POST(request: Request) {
  if (!rateLimit(`login:${clientIp(request)}`, 10, 15 * 60 * 1000)) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success || !checkPassword(parsed.data.password)) {
    return jsonError("Wrong password", 401);
  }
  await startSession();
  return NextResponse.json({ ok: true });
}
