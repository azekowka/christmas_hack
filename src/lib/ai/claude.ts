import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

export const AI_MODEL = "claude-opus-5-5";

/** AI features are on only when the server has a key. */
export function isAiEnabled(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

let client: Anthropic | null = null;

function getClient(): Anthropic {
  client ??= new Anthropic({ timeout: 60_000, maxRetries: 1 });
  return client;
}

export type AiErrorCode = "ai_disabled" | "ai_busy" | "ai_failed" | "ai_refused";

export class AiError extends Error {
  constructor(readonly code: AiErrorCode, message?: string) {
    super(message ?? code);
  }
}

export type StructuredRequest<S extends z.ZodType> = {
  system: string;
  prompt: string;
  schema: S;
  effort: "low" | "medium" | "high";
  maxTokens?: number;
};

/** The one seam to the model: a prompt in, a schema-validated object out. */
export type StructuredCall = <S extends z.ZodType>(req: StructuredRequest<S>) => Promise<z.infer<S>>;

export const callClaude: StructuredCall = async (req) => {
  if (!isAiEnabled()) throw new AiError("ai_disabled");
  try {
    const response = await getClient().beta.messages.parse({
      model: AI_MODEL,
      max_tokens: req.maxTokens ?? 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: req.system,
      messages: [{ role: "user", content: req.prompt }],
      output_config: { effort: req.effort, format: betaZodOutputFormat(req.schema) },
    });
    if (response.stop_reason === "refusal") throw new AiError("ai_refused");
    if (response.parsed_output == null) throw new AiError("ai_failed", `stop_reason=${response.stop_reason}`);
    return response.parsed_output;
  } catch (error) {
    if (error instanceof AiError) throw error;
    if (error instanceof Anthropic.RateLimitError || error instanceof Anthropic.InternalServerError) {
      throw new AiError("ai_busy", error.message);
    }
    if (error instanceof Anthropic.APIError) {
      console.error("[ai] API error", error.status, error.message);
      throw new AiError("ai_failed", error.message);
    }
    console.error("[ai] unexpected error", error);
    throw new AiError("ai_failed");
  }
};
