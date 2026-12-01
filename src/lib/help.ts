import { desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { HelpRequest } from "@/db/schema";

export type AdminHelpRequest = Omit<HelpRequest, "createdAt" | "resolvedAt"> & {
  createdAt: string;
  resolvedAt: string | null;
};

export async function listHelpRequests(): Promise<AdminHelpRequest[]> {
  const rows = await getDb().select().from(schema.helpRequests).orderBy(desc(schema.helpRequests.createdAt));
  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt?.toISOString() ?? null,
  }));
}
