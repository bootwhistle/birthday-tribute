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

/** "Having trouble?" reports from guests. Shown only on the admin page; never emailed. */
export const helpRequests = pgTable(
  "help_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    name: text("name").notNull(),
    email: text("email"), // optional: lets the family reply
    body: text("body").notNull(),
    userAgent: text("user_agent"), // device/browser, handy for "the upload won't work" reports
    resolved: boolean("resolved").notNull().default(false),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index("help_requests_resolved_idx").on(t.resolved, t.createdAt)],
);

export type HelpRequest = typeof helpRequests.$inferSelect;

/** Small key/value settings the admin can change without a redeploy (e.g. the home page photo). */
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
