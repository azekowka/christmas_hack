import { describe, expect, it } from "vitest";
import { maskMessage } from "./mask";

const fake = (res: object) => ({ messages: { parse: async () => res } }) as never;

describe("maskMessage", () => {
  it("returns the rewritten text", async () => {
    const out = await maskMessage("приветики)))", fake({ stop_reason: "end_turn", parsed_output: { text: " Привет! ", removedIdentity: false } }));
    expect(out).toEqual({ text: "Привет!", removedIdentity: false });
  });

  it("throws on refusal or empty output", async () => {
    await expect(maskMessage("x", fake({ stop_reason: "refusal", parsed_output: null }))).rejects.toThrow("mask_failed");
    await expect(maskMessage("x", fake({ stop_reason: "end_turn", parsed_output: { text: "  ", removedIdentity: false } }))).rejects.toThrow("mask_failed");
  });
});
