import { NextResponse, type NextRequest } from "next/server";
import { publicEnv, serverEnv } from "@/lib/env";
import { startBotLogin } from "@/lib/telegram-bot-login";

const noStore = { "Cache-Control": "no-store" };

/** Begins a bot sign-in: returns the t.me link and the secret the browser polls with. */
export async function POST(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new NextResponse(null, { status: 403 });
  const bot = publicEnv.telegramBotUsername();
  if (!bot || !serverEnv.telegramBotToken() || !serverEnv.telegramWebhookSecret()) {
    return NextResponse.json({ error: "not_configured" }, { status: 503, headers: noStore });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const login = await startBotLogin(ip);
  if (!login) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: noStore });
  return NextResponse.json(
    { secret: login.secret, url: `https://t.me/${bot}?start=${login.code}` },
    { headers: noStore },
  );
}
