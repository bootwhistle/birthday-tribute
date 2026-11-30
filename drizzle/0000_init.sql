CREATE TYPE "public"."media_kind" AS ENUM('none', 'video', 'audio');--> statement-breakpoint
CREATE TYPE "public"."media_source" AS ENUM('recorded', 'uploaded');--> statement-breakpoint
CREATE TYPE "public"."message_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"relationship" text,
	"email" text,
	"body" text,
	"show_on_tribute" boolean DEFAULT true NOT NULL,
	"media_kind" "media_kind" DEFAULT 'none' NOT NULL,
	"media_source" "media_source",
	"media_key" text,
	"media_type" text,
	"media_bytes" bigint,
	"upload_complete" boolean DEFAULT true NOT NULL,
	"status" "message_status" DEFAULT 'pending' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"admin_note" text,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "messages_status_idx" ON "messages" USING btree ("status","sort_order","created_at");