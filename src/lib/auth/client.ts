"use client";

import { sentinelClient } from "@better-auth/infra/client";
import { inferAdditionalFields, phoneNumberClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { telegramClient } from "better-auth-telegram/client";
import type { auth } from "@/lib/auth/server";

/** Browser client for Better Auth: social redirects, the Telegram widget, linking accounts. */
export const authClient = createAuthClient({
  fetchOptions: { credentials: "include" },
  plugins: [phoneNumberClient(), telegramClient(), inferAdditionalFields<typeof auth>(), sentinelClient()],
});
