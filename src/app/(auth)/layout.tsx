import Link from "next/link";
import type { ReactNode } from "react";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
      <Link href="/" className="mb-6 text-center font-display text-4xl text-white drop-shadow">
        🎅 {t.brand}
      </Link>
      {children}
    </main>
  );
}
