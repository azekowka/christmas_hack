import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Card, CardTitle, Field, Input, PageTitle, buttonClass } from "@/components/ui";
import { getT } from "@/i18n/server";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { auth } from "@/lib/auth/server";
import { serverEnv } from "@/lib/env";
import { isPlaceholderEmail } from "@/lib/phone";
import { AvatarUploader, DeleteAccountForm, ProfileForm } from "./forms";
import { SignInMethods, type Methods } from "./methods";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).profile.title };
}

export default async function ProfilePage() {
  const t = await getT();
  const { user, profile } = await requireUser();
  const accounts = await auth.api.listUserAccounts({ headers: await headers() });
  const has = (id: string) => accounts.some((a) => a.providerId === id);
  const methods: Methods = {
    email: !isPlaceholderEmail(user.email) && has("credential") ? user.email : null,
    google: accounts.find((a) => a.providerId === "google")?.id ?? null,
    telegram: has("telegram") || Boolean((user as { telegramId?: string | null }).telegramId),
    phone: user.phoneNumber && user.phoneNumberVerified ? user.phoneNumber : null,
  };

  return (
    <div className="space-y-4">
      <PageTitle>{t.profile.title}</PageTitle>

      <Card>
        <AvatarUploader userId={user.id} name={profile.display_name} url={profile.avatar_url} />
        <div className="mt-5 space-y-4">
          {isPlaceholderEmail(user.email) ? null : (
            <Field label={t.profile.email} htmlFor="email" hint={t.profile.emailHint}>
              <Input id="email" value={user.email} readOnly disabled />
            </Field>
          )}
          <ProfileForm name={profile.display_name} emailNotifications={profile.email_notifications} />
        </div>
      </Card>

      <Card>
        <CardTitle icon="🔑">{t.auth.methodsTitle}</CardTitle>
        <p className="mb-2 text-sm text-muted">{t.auth.methodsHint}</p>
        <SignInMethods methods={methods} phoneEnabled={serverEnv.phoneSignIn()} />
      </Card>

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
