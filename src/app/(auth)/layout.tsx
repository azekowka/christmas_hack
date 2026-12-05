import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Brand } from "@/components/ui";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
      <Brand href="/" name={t.brand} className="mb-7 self-center text-2xl" />
      {children}
      <LanguageSwitcher className="mx-auto mt-6" />
    </main>
  );
}
