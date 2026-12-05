import "server-only";
import { APIError } from "better-auth/api";
import { serverEnv } from "@/lib/env";

const API = "https://gatewayapi.telegram.org";
const TTL_SECONDS = 300;

type GatewayResponse = { ok: boolean; error?: string; result?: { request_id?: string } };

async function call(method: string, token: string, body: Record<string, unknown>): Promise<GatewayResponse> {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  return (await res.json().catch(() => ({ ok: false, error: `HTTP_${res.status}` }))) as GatewayResponse;
}

/**
 * Delivers a sign-in code to the phone's Telegram (Telegram Gateway).
 * The code itself is generated and checked by Better Auth; Telegram only delivers it.
 */
export async function sendTelegramCode(phone: string, code: string): Promise<void> {
  const { token, mode } = serverEnv.telegramGateway();

  if (mode === "console") {
    // Codes that only reach the log would lock real users out (and expose codes to log readers).
    if (process.env.NODE_ENV === "production") {
      throw new APIError("SERVICE_UNAVAILABLE", { code: "PHONE_SIGNIN_DISABLED", message: "PHONE_SIGNIN_DISABLED" });
    }
    console.info(`[telegram-gateway:console] code for ${phone}: ${code}`);
    return;
  }
  if (!token) throw new APIError("INTERNAL_SERVER_ERROR", { message: "TELEGRAM_GATEWAY_TOKEN is not set" });

  // Does the number have Telegram? The fee is charged here; the send that follows with
  // this request_id is then free, so the check costs nothing extra.
  const ability = await call("checkSendAbility", token, { phone_number: phone });
  if (!ability.ok || !ability.result?.request_id) {
    throw new APIError("BAD_REQUEST", { code: "PHONE_NOT_ON_TELEGRAM", message: "PHONE_NOT_ON_TELEGRAM" });
  }

  const sent = await call("sendVerificationMessage", token, {
    request_id: ability.result.request_id,
    phone_number: phone,
    code,
    ttl: TTL_SECONDS,
  });
  if (!sent.ok) {
    console.error("[telegram-gateway] send failed:", sent.error);
    throw new APIError("BAD_GATEWAY", { code: "CODE_DELIVERY_FAILED", message: "CODE_DELIVERY_FAILED" });
  }
}
