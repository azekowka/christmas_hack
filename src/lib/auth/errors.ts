/** Letters and digits, 8–72 characters (bcrypt-era limit kept for consistency). */
export const isStrongPassword = (p: string) =>
  p.length >= 8 && p.length <= 72 && /[A-Za-zА-Яа-яЁё]/.test(p) && /\d/.test(p);

/**
 * Maps a Better Auth error (APIError thrown by auth.api.*) to a key of the
 * `errors` dictionary. Unknown errors become "unknown" — never leak internals.
 */
export function authErrorKey(error: unknown): string {
  // server APIError: { statusCode, body: { code } }; client (authClient) error: { status, code }
  const e = error as {
    status?: number | string;
    statusCode?: number;
    code?: string;
    body?: { code?: string; message?: string };
    message?: string;
  } | null;
  const code = String(e?.body?.code ?? e?.code ?? e?.body?.message ?? e?.message ?? "").toUpperCase();
  const status = Number(e?.statusCode ?? (typeof e?.status === "number" ? e.status : NaN));

  if (status === 429 || e?.status === "TOO_MANY_REQUESTS") return "rate_limited";
  if (code.includes("INVALID_EMAIL_OR_PASSWORD") || code.includes("INVALID_PASSWORD")) return "invalid_credentials";
  if (code.includes("EMAIL_NOT_VERIFIED")) return "email_not_confirmed";
  if (code.includes("USER_ALREADY_EXISTS") || code.includes("EMAIL_ALREADY") || code.includes("USER_EMAIL_NOT_FOUND_EMAIL_EXISTS"))
    return "email_taken";
  if (code.includes("PASSWORD_TOO_")) return "weak_password";
  if (code.includes("OTP_EXPIRED")) return "otp_expired";
  if (code.includes("TOO_MANY_ATTEMPTS")) return "too_many_attempts";
  if (code.includes("INVALID_OTP") || code.includes("INVALID_CODE")) return "invalid_otp";
  if (code.includes("PHONE_NOT_ON_TELEGRAM")) return "phone_not_on_telegram";
  if (code.includes("CODE_DELIVERY_FAILED")) return "code_delivery_failed";
  if (code.includes("PHONE_NUMBER_EXIST") || code.includes("PHONE_NUMBER_ALREADY")) return "phone_taken";
  if (code.includes("INVALID_PHONE")) return "phone_invalid";
  if (code.includes("ACCOUNT_ALREADY_LINKED") || code.includes("TELEGRAM_ALREADY")) return "social_taken";
  if (code.includes("LINKING_DIFFERENT_EMAILS") || code.includes("ACCOUNT_NOT_LINKED") || code.includes("UNABLE_TO_LINK")) return "account_not_linked";
  return "unknown";
}
