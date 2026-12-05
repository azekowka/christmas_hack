import "server-only";
import { fmt, getDictionary, LOCALES, type Locale } from "@/i18n";
import { isPlaceholderEmail } from "@/lib/phone";
import { sendActionEmail } from "@/lib/notifications/email";

type MailUser = { email: string; name: string; locale?: string | null };

/** E-mails from Better Auth, in the user's language. Never sent to placeholder addresses. */
export async function sendAuthEmail(kind: "verify" | "reset" | "change", user: MailUser, url: string) {
  if (isPlaceholderEmail(user.email)) return;
  const locale = LOCALES.includes(user.locale as Locale) ? (user.locale as Locale) : "ru";
  const t = getDictionary(locale).authEmail;
  const m = {
    verify: { subject: t.verifySubject, text: t.verifyText, cta: t.verifyCta },
    reset: { subject: t.resetSubject, text: t.resetText, cta: t.resetCta },
    change: { subject: t.changeSubject, text: t.changeText, cta: t.changeCta },
  }[kind];
  await sendActionEmail(user.email, {
    subject: m.subject,
    text: fmt(m.text, { name: user.name }),
    cta: m.cta,
    url,
    footer: t.footer,
  });
}
