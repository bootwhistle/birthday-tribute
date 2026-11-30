import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { siteConfig } from "@/lib/config";
import { jsonError } from "@/lib/http";
import { listApproved, listForAdmin } from "@/lib/messages";
import { presignDownload } from "@/lib/storage";

const csvCell = (v: string | null | undefined) => `"${(v ?? "").replace(/"/g, '""')}"`;

/**
 * GET /api/admin/export            JSON manifest of approved messages (used by scripts/compile-video.mjs)
 * GET /api/admin/export?format=csv  Everyone who left an email, for thank-you notes
 */
export async function GET(request: Request) {
  if (!(await isAdmin(request))) return jsonError("Unauthorized", 401);
  const format = new URL(request.url).searchParams.get("format");

  if (format === "csv") {
    const rows = (await listForAdmin()).filter((m) => m.email);
    const csv = [
      "name,relationship,email,status,submitted",
      ...rows.map((m) =>
        [m.name, m.relationship, m.email, m.status, m.createdAt].map(csvCell).join(","),
      ),
    ].join("\r\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="guest-emails.csv"',
      },
    });
  }

  // The compiled video is for the guest of honour, so it includes every approved
  // message, even from guests who chose not to appear on the public tribute page.
  const rows = await listApproved({ tributeOnly: false });
  const items = await Promise.all(
    rows.map(async (m, index) => ({
      index: index + 1,
      id: m.id,
      name: m.name,
      relationship: m.relationship,
      body: m.body,
      mediaKind: m.mediaKey && m.uploadComplete ? m.mediaKind : "none",
      mediaType: m.mediaType,
      mediaUrl:
        m.mediaKey && m.uploadComplete
          ? await presignDownload(m.mediaKey, { expiresIn: 24 * 3600 })
          : null,
    })),
  );

  const { honoreeName, eventTitle } = siteConfig();
  return NextResponse.json({ honoreeName, eventTitle, generatedAt: new Date().toISOString(), items });
}
