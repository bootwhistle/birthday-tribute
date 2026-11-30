import { afterEach, describe, expect, it, vi } from "vitest";
import { clientIp, rateLimit } from "./rate-limit";
import { formatBytes, formatDuration } from "./format";

describe("rateLimit", () => {
  afterEach(() => vi.useRealTimers());

  it("blocks after the limit and recovers once the window passes", () => {
    vi.useFakeTimers();
    const key = `test-${Math.random()}`;
    expect([1, 2, 3].map(() => rateLimit(key, 2, 1000))).toEqual([true, true, false]);
    vi.advanceTimersByTime(1001);
    expect(rateLimit(key, 2, 1000)).toBe(true);
  });

  it("prefers Cloudflare's client IP header", () => {
    const req = new Request("http://x", { headers: { "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2, 3.3.3.3" } });
    expect(clientIp(req)).toBe("1.1.1.1");
    expect(clientIp(new Request("http://x", { headers: { "x-forwarded-for": "2.2.2.2, 3.3.3.3" } }))).toBe("2.2.2.2");
  });
});

describe("format", () => {
  it("formats durations and sizes", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(185)).toBe("3:05");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.0 MB");
    expect(formatBytes(10)).toBe("1 KB");
  });
});
