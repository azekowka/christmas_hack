import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { getDictionary, type Locale } from "@/i18n";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendTelegramNotification } from "@/lib/telegram/bot";
import { forgetChatById } from "@/lib/telegram/chats";
import { describeNotification } from "./content";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Brand e-mail: snow card on a winter-sky background, one coral button. */
function emailHtml({ text, cta, url, footer }: { text: string; cta: string; url: string; footer: string }) {
  return `<!doctype html><html><body style="margin:0;background:#b9dafe;padding:24px;font-family:Arial,sans-serif">
<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#fffdf8;border-radius:16px;padding:28px">
<tr><td style="font-size:20px;font-weight:800;color:#0e3979;text-align:center">тайный санта<span style="color:#ff6960">.</span></td></tr>
<tr><td style="font-size:17px;color:#183b70;padding:18px 0;line-height:1.5;text-align:center;white-space:pre-line">${escapeHtml(text)}</td></tr>
<tr><td style="text-align:center;padding:4px 0 20px"><a href="${escapeHtml(url)}" style="background:#ff6960;color:#fff;text-decoration:none;padding:12px 22px;border-radius:12px;font-weight:bold;display:inline-block">${escapeHtml(cta)}</a></td></tr>
<tr><td style="font-size:12px;color:#5a6f91;text-align:center">${escapeHtml(footer)}</td></tr>
</table></body></html>`;
}

export const emailConfigured = () => serverEnv.smtp() !== null;

/**
 * One transactional e-mail (sign-up confirmation, password reset…).
 * Without SMTP the link is printed to the server log, so sign-in flows stay testable locally.
 */
export async function sendActionEmail(
  to: string,
  { subject, text, cta, url, footer }: { subject: string; text: string; cta: string; url: string; footer: string },
): Promise<void> {
  const mailer = getTransporter();
  const smtp = serverEnv.smtp();
  if (!mailer || !smtp) {
    console.info(`[email:console] ${subject} → ${to}: ${url}`);
    return;
  }
  await mailer.sendMail({
    from: smtp.from,
    to,
    subject,
    text: `${text}\n\n${cta}: ${url}\n\n—\n${footer}`,
    html: emailHtml({ text, cta, url, footer }),
  });
}

/**
 * Corporate mode: invitations to people who may not have an account yet.
 * Written in the organizer's language. Returns how many were sent.
 */
export async function sendInviteEmails(
  invites: { email: string; name: string | null }[],
  { subject, text, cta, url, footer }: { subject: string; text: (name: string | null) => string; cta: string; url: string; footer: string },
): Promise<number> {
  const mailer = getTransporter();
  const smtp = serverEnv.smtp();
  if (!mailer || !smtp) return 0;
  let sent = 0;
  for (const invite of invites) {
    const body = text(invite.name);
    try {
      await mailer.sendMail({
        from: smtp.from,
        to: invite.email,
        subject,
        text: `${body}\n\n${cta}: ${url}\n\n—\n${footer}`,
        html: emailHtml({ text: body, cta, url, footer }),
      });
      sent++;
    } catch (e) {
      console.error("[email] invite failed", (e as Error).message);
    }
  }
  return sent;
}

let transporter: Transporter | null = null;

function getTransporter() {
  const smtp = serverEnv.smtp();
  if (!smtp) return null;
  transporter ??= nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
  });
  return transporter;
}

/**
 * Sends pending notifications by e-mail and to the Telegram bot chat. Notifications are queued by database
 * functions (email_pending = true); this claims a batch atomically, so
 * concurrent runs never send the same e-mail twice.
 *
 * Without SMTP configured, the queue is drained without sending — in-app
 * notifications still work.
 */
export async function processEmailQueue(limit = 50): Promise<{ sent: number; skipped: number }> {
  const admin = createAdminClient();
  const { data: batch, error } = await admin.rpc("claim_email_batch", { p_limit: limit });
  if (error) {
    console.error("[email] claim failed", error.message);
    return { sent: 0, skipped: 0 };
  }

  const mailer = getTransporter();
  const smtp = serverEnv.smtp();
  const siteUrl = serverEnv.siteUrl();
  let sent = 0;
  let skipped = 0;

  for (const row of batch ?? []) {
    const byEmail = Boolean(mailer && smtp && row.email && row.email_notifications);
    const byTelegram = row.telegram_chat_id !== null && serverEnv.telegram() !== null;
    if (!byEmail && !byTelegram) {
      skipped++;
      continue;
    }
    const t = getDictionary((row.locale as Locale) ?? "ru");
    const { text, href } = describeNotification(t, {
      type: row.type,
      group_id: row.group_id,
      data: row.data,
    });
    const url = `${siteUrl}${href}`;
    let delivered = false;

    if (byEmail && mailer && smtp && row.email) {
      try {
        await mailer.sendMail({
          from: smtp.from,
          to: row.email,
          subject: `🎅 ${text}`,
          text: `${text}\n\n${t.notifications.emailOpen}: ${url}\n\n—\n${t.notifications.emailFooter}`,
          html: emailHtml({ text, cta: t.notifications.emailOpen, url, footer: t.notifications.emailFooter }),
        });
        await admin.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", row.notification_id);
        delivered = true;
      } catch (e) {
        console.error("[email] send failed", (e as Error).message);
      }
    }

    if (byTelegram && row.telegram_chat_id !== null) {
      // the button opens the Mini App at the same page the e-mail links to
      const result = await sendTelegramNotification(row.telegram_chat_id, { text, cta: t.notifications.emailOpen, path: href });
      if (result === "sent") {
        await admin.from("notifications").update({ telegram_sent_at: new Date().toISOString() }).eq("id", row.notification_id);
        delivered = true;
      } else if (result === "unreachable") {
        await forgetChatById(row.telegram_chat_id);
      }
    }
    if (delivered) sent++;
  }
  return { sent, skipped };
}
