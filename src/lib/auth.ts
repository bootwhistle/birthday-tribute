/** Single-admin auth: a password from env, exchanged for a signed httpOnly cookie. */
import { createHash, timingSafeEqual } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { requireEnv } from "./config";

const COOKIE = "tribute_admin";
const MAX_AGE = 7 * 24 * 60 * 60;

const secret = () => new TextEncoder().encode(requireEnv("SESSION_SECRET"));

function safeEqual(a: string, b: string) {
  // Hash first so both buffers are the same length and timing doesn't leak length.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkPassword(password: string) {
  return safeEqual(password, requireEnv("ADMIN_PASSWORD"));
}

export async function startSession() {
  const token = await new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

/**
 * True if the request has a valid admin cookie, or sends
 * `Authorization: Bearer <ADMIN_PASSWORD>` (used by the compile script).
 */
export async function isAdmin(request?: Request): Promise<boolean> {
  const auth = request?.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return checkPassword(auth.slice(7));

  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  try {
    await jwtVerify(token, secret());
    return true;
  } catch {
    return false;
  }
}
