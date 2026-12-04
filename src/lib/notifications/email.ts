import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { getDictionary, type Locale } from "@/i18n";
import { serverEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { describeNotification } from "./content";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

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
 * Sends pending notification e-mails. Notifications are queued by database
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
    if (!mailer || !smtp || !row.email || !row.email_notifications) {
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
    try {
      await mailer.sendMail({
        from: smtp.from,
        to: row.email,
        subject: `🎅 ${text}`,
        text: `${text}\n\n${t.notifications.emailOpen}: ${url}\n\n—\n${t.notifications.emailFooter}`,
        html: `<!doctype html><html><body style="margin:0;background:#0f2a1d;padding:24px;font-family:Arial,sans-serif">
<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#fffaf0;border-radius:16px;padding:28px">
<tr><td style="font-size:28px;text-align:center">🎄🎅🎁</td></tr>
<tr><td style="font-size:18px;color:#1d1d1f;padding:16px 0;line-height:1.5;text-align:center">${escapeHtml(text)}</td></tr>
<tr><td style="text-align:center;padding:8px 0 20px"><a href="${escapeHtml(url)}" style="background:#c8102e;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold;display:inline-block">${escapeHtml(t.notifications.emailOpen)}</a></td></tr>
<tr><td style="font-size:12px;color:#777;text-align:center">${escapeHtml(t.notifications.emailFooter)}</td></tr>
</table></body></html>`,
      });
      await admin
        .from("notifications")
        .update({ emailed_at: new Date().toISOString() })
        .eq("id", row.notification_id);
      sent++;
    } catch (e) {
      console.error("[email] send failed", (e as Error).message);
    }
  }
  return { sent, skipped };
}
