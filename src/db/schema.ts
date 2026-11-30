import {
  bigint,
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const mediaKind = pgEnum("media_kind", ["none", "video", "audio"]);
export const mediaSource = pgEnum("media_source", ["recorded", "uploaded"]);
export const messageStatus = pgEnum("message_status", ["pending", "approved", "rejected"]);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),

    // What the guest gave us
    name: text("name").notNull(),
    relationship: text("relationship"),
    email: text("email"), // optional, never shown publicly
    body: text("body"),
    showOnTribute: boolean("show_on_tribute").notNull().default(true), // guest consent

    // Attached clip (the file lives in S3/R2; only its key is stored here)
    mediaKind: mediaKind("media_kind").notNull().default("none"),
    mediaSource: mediaSource("media_source"),
    mediaKey: text("media_key"),
    mediaType: text("media_type"),
    mediaBytes: bigint("media_bytes", { mode: "number" }),
    uploadComplete: boolean("upload_complete").notNull().default(true),

    // Moderation
    status: messageStatus("status").notNull().default("pending"),
    sortOrder: integer("sort_order").notNull().default(0),
    adminNote: text("admin_note"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [index("messages_status_idx").on(t.status, t.sortOrder, t.createdAt)],
);

export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
