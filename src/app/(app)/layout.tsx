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
      <header className="sticky top-0 z-30 border-b border-white/50 bg-sky-top/75 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-4">
          <Link href="/groups" className="text-lg font-extrabold tracking-tight text-pine-900">
            {t.brand.toLowerCase()}
            <span className="text-berry-500">.</span>
          </Link>
          <nav className="flex items-center gap-1">
            <NotificationBell userId={user.id} initialCount={count ?? 0} />
            <Link href="/profile" aria-label={t.nav.profile} className="pressable rounded-full p-1 hover:bg-white/50">
              <Avatar name={profile.display_name} url={profile.avatar_url} size={34} />
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
    </>
  );
}
