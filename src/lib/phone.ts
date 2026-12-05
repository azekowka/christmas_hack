/** Countries where phone sign-in is offered (E.164 prefixes). Keeps abuse of the code channel in check. */
const ALLOWED_PREFIXES = ["+7", "+374", "+375", "+380", "+992", "+993", "+994", "+995", "+996", "+998"];

/**
 * Turns what people type into E.164: "8 (701) 123-45-67" and "+7 701 123 45 67"
 * both become "+77011234567". Returns null when it cannot be a phone number.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  let e164: string;
  if (trimmed.startsWith("+")) e164 = `+${digits}`;
  else if (digits.length === 11 && digits.startsWith("8")) e164 = `+7${digits.slice(1)}`;
  else if (digits.length === 10) e164 = `+7${digits}`;
  else e164 = `+${digits}`;
  return /^\+[1-9]\d{9,14}$/.test(e164) ? e164 : null;
}

export function isAllowedPhone(phone: string): boolean {
  return /^\+[1-9]\d{9,14}$/.test(phone) && ALLOWED_PREFIXES.some((p) => phone.startsWith(p));
}

/** Placeholder e-mail for accounts without one (RFC 6761 ".invalid" never receives mail). */
export const isPlaceholderEmail = (email: string | null | undefined) => !email || email.endsWith(".invalid");

export const phonePlaceholderEmail = (phone: string) => `${phone.replace(/\D/g, "")}@phone.placeholder.invalid`;
