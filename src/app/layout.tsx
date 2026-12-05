import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { cookies } from "next/headers";
import { Snowfall } from "@/components/snowfall";
import { TelegramWebApp } from "@/components/telegram-webapp";
import { TELEGRAM_COOKIE } from "@/lib/telegram/cookie";
import { I18nProvider } from "@/i18n/client";
import { getDictionary } from "@/i18n";
import { getLocale } from "@/i18n/server";
import "./globals.css";

const onest = Onest({ variable: "--font-onest", subsets: ["latin", "cyrillic"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const t = getDictionary(await getLocale());
  return {
    title: { default: t.meta.title, template: `%s · ${t.brand}` },
    description: t.meta.description,
    applicationName: t.brand,
    appleWebApp: { capable: true, title: t.brand, statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  themeColor: "#b9dafe",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const inTelegram = (await cookies()).has(TELEGRAM_COOKIE);
  return (
    <html lang={locale} className={`${onest.variable} antialiased`}>
      <body className="font-sans">
        <Snowfall />
        <I18nProvider dict={getDictionary(locale)} locale={locale}>
          <div className="relative z-10 flex min-h-dvh flex-col">{children}</div>
          <TelegramWebApp active={inTelegram} />
        </I18nProvider>
      </body>
    </html>
  );
}
