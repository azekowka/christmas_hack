import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth/server";

/** Better Auth session of this request (null when signed out). Cached per request. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));
