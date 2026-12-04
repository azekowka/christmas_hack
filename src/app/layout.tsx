import type { Metadata, Viewport } from "next";
import { Lobster, Nunito } from "next/font/google";
import { Snowfall } from "@/components/snowfall";
import { I18nProvider } from "@/i18n/client";
import { getDictionary } from "@/i18n";
import { getLocale } from "@/i18n/server";
import "./globals.css";

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  display: "swap",
});

const lobster = Lobster({
  variable: "--font-lobster",
  weight: "400",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  display: "swap",
});

const t = getDictionary();

export const metadata: Metadata = {
  title: { default: t.meta.title, template: `%s · ${t.brand}` },
  description: t.meta.description,
  applicationName: t.brand,
  appleWebApp: { capable: true, title: t.brand, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0b2318",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${nunito.variable} ${lobster.variable} antialiased`}>
      <body className="font-sans">
        <Snowfall />
        <I18nProvider dict={getDictionary(locale)} locale={locale}>
          <div className="relative z-10 flex min-h-dvh flex-col">{children}</div>
        </I18nProvider>
      </body>
    </html>
  );
}
