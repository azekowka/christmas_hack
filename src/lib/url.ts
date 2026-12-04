import "server-only";
import { headers } from "next/headers";
import { serverEnv } from "@/lib/env";

/** Public origin of the current request (works on Vercel previews too). */
export async function getOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) {
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return serverEnv.siteUrl();
}
