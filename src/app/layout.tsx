import type { Metadata, Viewport } from "next";
import { Caveat, IBM_Plex_Mono, Nunito, Onest } from "next/font/google";
import { cookies } from "next/headers";
import { InkDefs } from "@/components/ui";
import { TelegramWebApp } from "@/components/telegram-webapp";
import { TELEGRAM_COOKIE } from "@/lib/telegram/cookie";
import { I18nProvider } from "@/i18n/client";
import { getDictionary } from "@/i18n";
import { getLocale } from "@/i18n/server";
import "./globals.css";

// cyrillic-ext carries the Kazakh letters (ә ғ қ ң ө ұ ү һ і); all four fonts were measured to cover them
const onest = Onest({ variable: "--font-onest", subsets: ["latin", "cyrillic", "cyrillic-ext"], display: "swap" });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin", "cyrillic", "cyrillic-ext"], weight: ["800", "900", "1000"], display: "swap" });
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin", "cyrillic", "cyrillic-ext"], weight: ["600", "700"], display: "swap" });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin", "cyrillic", "cyrillic-ext"], weight: ["500", "700"], display: "swap" });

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
  themeColor: "#d7b98c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const inTelegram = (await cookies()).has(TELEGRAM_COOKIE);
  return (
    <html lang={locale} className={`${onest.variable} ${nunito.variable} ${caveat.variable} ${plexMono.variable} antialiased`}>
      <body className="font-sans">
        <InkDefs />
        <I18nProvider dict={getDictionary(locale)} locale={locale}>
          <div className="relative z-10 flex min-h-dvh flex-col">{children}</div>
          <TelegramWebApp active={inTelegram} />
        </I18nProvider>
      </body>
    </html>
  );
}
