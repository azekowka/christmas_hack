import { KeyRound, Languages, LogOut, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import type { CSSProperties } from "react";
import { logout } from "@/app/(auth)/actions";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Card, CardTitle, Field, Input, PageTitle, buttonClass } from "@/components/ui";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { auth } from "@/lib/auth/server";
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
    <div className="space-y-6">
      <PageTitle>{t.profile.title}</PageTitle>

      {/* the ID card: who you are on the table */}
      <Card className="lay">
        <span className="tape" style={{ top: -9, left: 24, "--r": "-4deg" } as CSSProperties} aria-hidden />
        <AvatarUploader userId={user.id} name={profile.display_name} url={profile.avatar_url} />
        <div className="mt-5 space-y-4 border-t border-dotted border-pine-900/30 pt-5">
          {isPlaceholderEmail(user.email) ? null : (
            <Field label={t.profile.email} htmlFor="email" hint={t.profile.emailHint}>
              <Input id="email" value={user.email} readOnly disabled />
            </Field>
          )}
          <ProfileForm name={profile.display_name} emailNotifications={profile.email_notifications} />
        </div>
      </Card>

      {/* sign-in methods: a parcel form on white paper */}
      <section
        className="lay relative rounded-lg bg-paper p-5 shadow-(--shadow-card) ring-1 ring-pine-900/10 sm:p-6"
        style={{ "--d": "70ms" } as CSSProperties}
      >
        <span className="tape tape-green" style={{ top: -9, right: 28, "--r": "5deg" } as CSSProperties} aria-hidden />
        <CardTitle icon={<KeyRound />}>{t.auth.methodsTitle}</CardTitle>
        <p className="mb-2 text-sm text-muted">{t.auth.methodsHint}</p>
        <SignInMethods methods={methods} />
      </section>

      <Card className="lay rotate-[-0.3deg]" style={{ "--d": "140ms" } as CSSProperties}>
        <CardTitle icon={<Languages />} action={<LanguageSwitcher />}>
          {t.profile.languageTitle}
        </CardTitle>
        <p className="text-sm text-muted">{t.profile.languageText}</p>
      </Card>

      <Card className="lay rotate-[0.3deg]" style={{ "--d": "210ms" } as CSSProperties}>
        <CardTitle icon={<ShieldCheck />}>{t.profile.dataTitle}</CardTitle>
        <p className="text-sm text-muted">{t.profile.dataText}</p>
        <Link href="/privacy" className="mt-2 inline-flex min-h-10 items-center text-sm font-bold text-fir hover:underline">
          {t.profile.privacyLink} →
        </Link>
      </Card>

      <form action={logout}>
        <button type="submit" className={buttonClass("secondary", "lg", "w-full")}>
          <LogOut className="size-4" />
          {t.nav.logout}
        </button>
      </form>

      {/* danger zone: hazard tape over a red-dashed sheet */}
      <Card className="relative border-2 border-dashed border-berry-500/60">
        <span className="tape" style={{ top: -9, left: "calc(50% - 32px)", "--r": "-2deg" } as CSSProperties} aria-hidden />
        <CardTitle icon={<TriangleAlert />}>{t.profile.deleteTitle}</CardTitle>
        <p className="mb-4 text-sm text-muted">{t.profile.deleteText}</p>
        <DeleteAccountForm />
      </Card>
    </div>
  );
}
