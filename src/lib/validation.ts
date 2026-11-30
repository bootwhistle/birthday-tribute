import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish() // browsers send null for empty fields
    .transform((v) => v || undefined);

export const createMessageSchema = z
  .object({
    name: z.string().trim().min(1, "Please enter your name").max(80),
    relationship: optionalText(80),
    email: z
      .union([z.literal(""), z.email("That email doesn't look right").max(200)])
      .nullish()
      .transform((v) => (v ? v.toLowerCase() : undefined)),
    body: optionalText(5000),
    showOnTribute: z.boolean().default(true),
    website: z.string().nullish(), // honeypot: real people never fill this in
    media: z
      .object({
        kind: z.enum(["video", "audio"]),
        source: z.enum(["recorded", "uploaded"]),
        contentType: z.string().regex(/^(video|audio)\/[\w.+-]+$/, "Unsupported file type"),
        bytes: z.number().int().positive(),
      })
      .nullish(), // null = text-only message
  })
  .refine((d) => d.body || d.media, {
    message: "Please write a message or add a video or audio clip",
    path: ["body"],
  })
  .refine((d) => !d.media || d.media.contentType.startsWith(`${d.media.kind}/`), {
    message: "The file type doesn't match the clip type",
    path: ["media"],
  });

export const updateMessageSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  sortOrder: z.number().int().min(-100000).max(100000).optional(),
  adminNote: z.string().max(1000).nullable().optional(),
});
