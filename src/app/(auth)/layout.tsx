import Link from "next/link";
import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
      <Link href="/" className="mb-6 text-center text-2xl font-extrabold tracking-tight text-pine-900">
        {t.brand.toLowerCase()}
        <span className="text-berry-500">.</span>
      </Link>
      {children}
      <LanguageSwitcher className="mx-auto mt-6" />
    </main>
  );
}
