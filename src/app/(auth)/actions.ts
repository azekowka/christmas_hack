"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";

// Sign-in, sign-up, phone codes and password reset run in the browser through
// authClient (see ./forms.tsx) so that Better Auth's rate limits apply.

export async function logout() {
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/");
}
