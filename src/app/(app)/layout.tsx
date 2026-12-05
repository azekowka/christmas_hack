import Link from "next/link";
import type { ReactNode } from "react";
import { NotificationBell } from "@/components/notification-bell";
import { Avatar, Brand } from "@/components/ui";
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
      <header className="paper-shadow sticky top-0 z-30">
        <div className="zigb bg-card pt-[env(safe-area-inset-top)] pb-1.5">
          <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-4">
            <Brand href="/groups" name={t.brand} />
            <nav className="flex items-center gap-1">
              <NotificationBell userId={user.id} initialCount={count ?? 0} />
              <Link href="/profile" aria-label={t.nav.profile} className="pressable rounded-full p-1 hover:bg-pine-900/5">
                <Avatar name={profile.display_name} url={profile.avatar_url} size={34} />
              </Link>
            </nav>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-7 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
    </>
  );
}
