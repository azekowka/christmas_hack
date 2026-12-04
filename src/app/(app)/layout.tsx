import Link from "next/link";
import type { ReactNode } from "react";
import { NotificationBell } from "@/components/notification-bell";
import { Avatar } from "@/components/ui";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  const { user, profile, supabase } = await requireUser();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);

  return (
    <>
      <header className="sticky top-0 z-30 bg-pine-900/80 backdrop-blur-md supports-[backdrop-filter]:bg-pine-900/60">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-4 pt-[env(safe-area-inset-top)]">
          <Link href="/groups" className="font-display text-2xl text-white drop-shadow">
            🎅 {t.brand}
          </Link>
          <nav className="flex items-center gap-1">
            <NotificationBell userId={user.id} initialCount={count ?? 0} />
            <Link href="/profile" aria-label={t.nav.profile} className="rounded-full p-1 transition hover:bg-white/10">
              <Avatar name={profile.display_name} url={profile.avatar_url} size={34} />
            </Link>
          </nav>
        </div>
        <div className="garland" aria-hidden />
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
    </>
  );
}
