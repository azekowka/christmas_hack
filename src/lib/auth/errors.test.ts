import { describe, expect, it } from "vitest";
import { authErrorKey } from "./errors";

const api = (code: string, status = 400) => ({ status: "BAD_REQUEST", statusCode: status, body: { code, message: code } });

describe("authErrorKey", () => {
  it.each([
    [api("INVALID_EMAIL_OR_PASSWORD", 401), "invalid_credentials"],
    [api("EMAIL_NOT_VERIFIED", 403), "email_not_confirmed"],
    [api("USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"), "email_taken"],
    [api("PASSWORD_TOO_SHORT"), "weak_password"],
    [api("INVALID_OTP"), "invalid_otp"],
    [api("OTP_EXPIRED"), "otp_expired"],
    [api("TOO_MANY_ATTEMPTS"), "too_many_attempts"],
    [api("PHONE_NOT_ON_TELEGRAM"), "phone_not_on_telegram"],
    [api("CODE_DELIVERY_FAILED", 502), "code_delivery_failed"],
    [api("SOMETHING_ELSE"), "unknown"],
    [{ statusCode: 429, body: {} }, "rate_limited"],
    [new Error("boom"), "unknown"],
    [null, "unknown"],
  ])("%j → %s", (error, key) => expect(authErrorKey(error)).toBe(key));
});
