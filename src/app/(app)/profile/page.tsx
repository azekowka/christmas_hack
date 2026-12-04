import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Card, CardTitle, Field, Input, PageTitle, buttonClass } from "@/components/ui";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import { isTelegramOnly } from "@/lib/telegram/accounts";
import { botLink } from "@/lib/telegram/links";
import { AvatarUploader, DeleteAccountForm, ProfileForm } from "./forms";
import { TelegramSettings } from "./telegram-card";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).profile.title };
}

export default async function ProfilePage() {
  const t = await getT();
  const { user, profile, supabase } = await requireUser();
  const telegram = serverEnv.telegram();
  // accounts created in Telegram have a placeholder address: no e-mail field, no e-mail settings
  const telegramOnly = isTelegramOnly(user);
  const { data: tg } = telegram
    ? await supabase
        .from("telegram_accounts")
        .select("username, telegram_chat_id, notifications")
        .eq("user_id", user.id)
        .maybeSingle()
    : { data: null };

  return (
    <div className="space-y-4">
      <PageTitle>{t.profile.title}</PageTitle>

      <Card>
        <AvatarUploader userId={user.id} name={profile.display_name} url={profile.avatar_url} />
        <div className="mt-5 space-y-4">
          {telegramOnly ? null : (
            <Field label={t.profile.email} htmlFor="email" hint={t.profile.emailHint}>
              <Input id="email" value={user.email ?? ""} readOnly disabled />
            </Field>
          )}
          <ProfileForm
            name={profile.display_name}
            emailNotifications={profile.email_notifications}
            showEmailNotifications={!telegramOnly}
          />
        </div>
      </Card>

      {telegram ? (
        <Card>
          <CardTitle icon="✈️">Telegram</CardTitle>
          <p className="mb-4 text-sm text-muted">{t.telegram.profileText}</p>
          <TelegramSettings
            status={
              tg
                ? { username: tg.username, chatReady: tg.telegram_chat_id !== null, notifications: tg.notifications }
                : null
            }
            telegramOnly={telegramOnly}
            botUrl={botLink(telegram.username)}
          />
        </Card>
      ) : null}

      <Card>
        <CardTitle icon="🌐" action={<LanguageSwitcher />}>
          {t.profile.languageTitle}
        </CardTitle>
        <p className="text-sm text-muted">{t.profile.languageText}</p>
      </Card>

      <Card>
        <CardTitle icon="🔒">{t.profile.dataTitle}</CardTitle>
        <p className="text-sm text-muted">{t.profile.dataText}</p>
        <Link href="/privacy" className="mt-2 inline-block text-sm font-bold text-pine-700 hover:underline">
          {t.profile.privacyLink} →
        </Link>
      </Card>

      <form action={logout}>
        <button type="submit" className={buttonClass("secondary", "md", "w-full")}>
          <LogOut className="size-4" />
          {t.nav.logout}
        </button>
      </form>

      <Card className="ring-2 ring-berry-500/30">
        <CardTitle icon="⚠️">{t.profile.deleteTitle}</CardTitle>
        <p className="mb-4 text-sm text-muted">{t.profile.deleteText}</p>
        <DeleteAccountForm />
      </Card>
    </div>
  );
}
