import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { stampRoot } from "./proof";

const root = createHash("sha256").update("a\nb").digest("hex");

describe("stampRoot", () => {
  it("wraps the calendar answer into an .ots file for the root", async () => {
    const calls: string[] = [];
    const fetcher = (async (url: string) => {
      calls.push(url);
      return new Response(new Uint8Array([0xf0, 0x01]));
    }) as typeof fetch;
    const ots = await stampRoot(root, fetcher);
    expect(ots.subarray(1, 15).toString()).toBe("OpenTimestamps");
    expect(ots.subarray(31, 33).toString("hex")).toBe("0108");
    expect(ots.subarray(33, 65).toString("hex")).toBe(root);
    expect(ots.subarray(65).toString("hex")).toBe("f001");
    expect(calls).toEqual(["https://a.pool.opentimestamps.org/digest"]);
  });

  it("falls back to the second calendar, then gives up", async () => {
    let n = 0;
    const flaky = (async () => (n++ === 0 ? new Response("", { status: 503 }) : new Response(new Uint8Array([1])))) as typeof fetch;
    await expect(stampRoot(root, flaky)).resolves.toBeInstanceOf(Buffer);
    const down = (async () => new Response("", { status: 503 })) as typeof fetch;
    await expect(stampRoot(root, down)).rejects.toThrow("calendar 503");
    await expect(stampRoot("abcd", down)).rejects.toThrow("bad root");
  });
});
