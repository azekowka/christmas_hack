import { NextResponse, type NextRequest } from "next/server";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/groups";
import { describeNotification } from "@/lib/notifications/content";
import { createClient } from "@/lib/supabase/server";

/** Opens a notification: marks it read and redirects to what it is about. */
export async function GET(request: NextRequest, ctx: RouteContext<"/notifications/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  if (!isUuid(id)) return NextResponse.redirect(new URL("/notifications", request.url));

  const supabase = await createClient();
  // RLS: only the owner can read/update their notifications
  const { data: n } = await supabase
    .from("notifications")
    .select("id, type, group_id, data, read_at")
    .eq("id", id)
    .maybeSingle();
  if (!n) return NextResponse.redirect(new URL("/notifications", request.url));
  if (!n.read_at) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
  }
  const { href } = describeNotification(await getT(), n);
  return NextResponse.redirect(new URL(href, request.url));
}
