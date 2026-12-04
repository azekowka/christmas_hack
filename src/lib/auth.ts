import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/** Signed-in user for this request (Better Auth session), or null. */
export const getCurrentUser = cache(async () => (await getSession())?.user ?? null);

/** Signed-in user + their profile; redirects to /login otherwise. */
export const requireUser = cache(async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, locale, email_notifications")
    .eq("id", user.id)
    .single();
  if (!profile) redirect("/login");
  return { user, profile, supabase };
});

/** Only allow same-site relative redirects (prevents open redirects). */
export function safeNext(next: unknown, fallback = "/groups") {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : fallback;
}
