import { NextResponse, type NextRequest } from "next/server";
import { claimBotLogin, signInConfirmed } from "@/lib/telegram-bot-login";

const noStore = { "Cache-Control": "no-store" };

/** The browser asks "did the bot confirm my code?"; on yes it receives the session cookies. */
export async function POST(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new NextResponse(null, { status: 403 });
  const body = (await request.json().catch(() => null)) as { secret?: unknown } | null;
  const secret = typeof body?.secret === "string" ? body.secret : "";
  if (secret.length < 32 || secret.length > 64) {
    return NextResponse.json({ status: "expired" }, { status: 400, headers: noStore });
  }

  const result = await claimBotLogin(secret);
  if (result === "pending" || result === "expired") {
    return NextResponse.json({ status: result }, { headers: noStore });
  }

  const signedIn = await signInConfirmed(result, request.headers);
  if (!signedIn.ok) return NextResponse.json({ status: "error" }, { status: 502, headers: noStore });
  const response = NextResponse.json({ status: "ok" }, { headers: noStore });
  for (const cookie of signedIn.headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  return response;
}
