import { describe, expect, it } from "vitest";
import { createHelpRequestSchema, createMessageSchema, updateMessageSchema } from "./validation";

const clip = { kind: "video", source: "recorded", contentType: "video/webm", bytes: 1024 } as const;

describe("createMessageSchema", () => {
  it("accepts a text-only message and tidies optional fields", () => {
    const r = createMessageSchema.parse({
      name: "  Aunt Mary ",
      relationship: "",
      email: "Mary@Example.COM",
      body: "Happy birthday!",
    });
    expect(r).toMatchObject({ name: "Aunt Mary", email: "mary@example.com", body: "Happy birthday!", showOnTribute: true });
    expect(r.relationship).toBeUndefined();
  });

  it("accepts the exact payload the browser form sends for a text-only message", () => {
    // FormData.get() returns null for missing fields and the form sends media: null
    const r = createMessageSchema.safeParse({
      name: "Aunt Mary",
      relationship: null,
      email: null,
      body: "Happy birthday!",
      showOnTribute: true,
      website: "",
      media: null,
    });
    expect(r.success).toBe(true);
    expect(r.data?.media).toBeNull();
  });

  it("accepts a clip with no written message", () => {
    expect(createMessageSchema.safeParse({ name: "Joe", media: clip }).success).toBe(true);
  });

  it("needs either a message or a clip", () => {
    const r = createMessageSchema.safeParse({ name: "Joe", body: "   " });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toMatch(/write a message or add/);
  });

  it("requires a name", () => {
    expect(createMessageSchema.safeParse({ name: " ", body: "Hi" }).success).toBe(false);
  });

  it("treats a blank email as not given, but rejects a malformed one", () => {
    expect(createMessageSchema.parse({ name: "A", body: "Hi", email: "" }).email).toBeUndefined();
    expect(createMessageSchema.safeParse({ name: "A", body: "Hi", email: "not-an-email" }).success).toBe(false);
  });

  it("rejects non-media content types and kind mismatches", () => {
    const bad = (media: object) => createMessageSchema.safeParse({ name: "A", media: { ...clip, ...media } }).success;
    expect(bad({ contentType: "application/x-msdownload" })).toBe(false);
    expect(bad({ contentType: "video/webm;codecs=vp9" })).toBe(false); // parameters must be stripped by the client
    expect(bad({ kind: "audio", contentType: "video/mp4" })).toBe(false);
    expect(bad({ bytes: 0 })).toBe(false);
  });
});

describe("updateMessageSchema", () => {
  it("allows partial moderation updates", () => {
    expect(updateMessageSchema.parse({ status: "approved" })).toEqual({ status: "approved" });
    expect(updateMessageSchema.safeParse({ status: "deleted" }).success).toBe(false);
    expect(updateMessageSchema.safeParse({ sortOrder: 1.5 }).success).toBe(false);
  });
});

describe("createHelpRequestSchema", () => {
  it("accepts a report without an email", () => {
    const r = createHelpRequestSchema.parse({ name: " Bob ", email: null, body: " Upload stuck at 40% ", website: "" });
    expect(r).toMatchObject({ name: "Bob", body: "Upload stuck at 40%" });
    expect(r.email).toBeUndefined();
  });

  it("needs a name and a description", () => {
    expect(createHelpRequestSchema.safeParse({ name: "", body: "x" }).success).toBe(false);
    expect(createHelpRequestSchema.safeParse({ name: "Bob", body: "  " }).success).toBe(false);
  });

  it("rejects a bad email", () => {
    expect(createHelpRequestSchema.safeParse({ name: "Bob", email: "nope", body: "x" }).success).toBe(false);
  });
});
