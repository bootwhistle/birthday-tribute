import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Message } from "@/db/schema";
import { presignDownload } from "./storage";

const { messages } = schema;

/** Shape sent to the admin dashboard (dates as strings so it can cross to client components). */
export type AdminMessage = Omit<Message, "createdAt" | "reviewedAt"> & {
  createdAt: string;
  reviewedAt: string | null;
  mediaUrl: string | null;
};

/** Public shape for the tribute page: no email, no moderation fields. */
export type TributeMessage = Pick<
  Message,
  "id" | "name" | "relationship" | "body" | "mediaKind" | "mediaType"
> & { mediaUrl: string | null };

const mediaUrl = (m: Message) =>
  m.mediaKey && m.uploadComplete ? presignDownload(m.mediaKey) : Promise.resolve(null);

export async function listForAdmin(): Promise<AdminMessage[]> {
  const rows = await getDb().select().from(messages).orderBy(desc(messages.createdAt));
  return Promise.all(
    rows.map(async (m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
      reviewedAt: m.reviewedAt?.toISOString() ?? null,
      mediaUrl: await mediaUrl(m),
    })),
  );
}

/** Approved messages in display order. `tributeOnly` drops guests who opted out of the public page. */
export async function listApproved({ tributeOnly }: { tributeOnly: boolean }) {
  const where = tributeOnly
    ? and(eq(messages.status, "approved"), eq(messages.showOnTribute, true))
    : eq(messages.status, "approved");
  return getDb()
    .select()
    .from(messages)
    .where(where)
    .orderBy(asc(messages.sortOrder), asc(messages.createdAt));
}

export async function listForTribute(): Promise<TributeMessage[]> {
  const rows = await listApproved({ tributeOnly: true });
  // A clip that never finished uploading has nothing to show unless there's text too.
  const visible = rows.filter((m) => m.body || (m.mediaKey && m.uploadComplete));
  return Promise.all(
    visible.map(async (m) => ({
      id: m.id,
      name: m.name,
      relationship: m.relationship,
      body: m.body,
      mediaKind: m.mediaKind,
      mediaType: m.mediaType,
      mediaUrl: await mediaUrl(m),
    })),
  );
}
