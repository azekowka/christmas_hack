<p align="center">
  <img src="public/icon.svg" alt="Secret Santa" width="104">
</p>

<h1 align="center">Secret Santa</h1>

<p align="center">
  <a href="README.md">Русский</a> · <b>English</b>
</p>

<p align="center">
  <a href="https://santa.steppelabs.dev"><img src="https://img.shields.io/badge/live-santa.steppelabs.dev-C8102E?style=for-the-badge&logo=googlechrome&logoColor=white&labelColor=0B2318" alt="Live"></a>
  <img src="https://img.shields.io/badge/tests-193_passing-1F7A4D?style=for-the-badge&logo=vitest&logoColor=white&labelColor=0B2318" alt="193 tests">
  <img src="https://img.shields.io/badge/languages-rus_·_kaz_·_eng-E8B34B?style=for-the-badge&labelColor=0B2318" alt="Russian, Kazakh, English">
  <br>
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white&labelColor=0B2318" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=white&labelColor=0B2318" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white&labelColor=0B2318" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind-v4-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white&labelColor=0B2318" alt="Tailwind CSS 4">
  <br>
  <img src="https://img.shields.io/badge/Supabase-Postgres_+_RLS-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white&labelColor=0B2318" alt="Supabase">
  <img src="https://img.shields.io/badge/Better_Auth-sign--in-F2F2F2?style=for-the-badge&logoColor=black&labelColor=0B2318" alt="Better Auth">
  <img src="https://img.shields.io/badge/Telegram-Mini_App-26A5E4?style=for-the-badge&logo=telegram&logoColor=white&labelColor=0B2318" alt="Telegram Mini App">
  <img src="https://img.shields.io/badge/Vercel-deploy-000000?style=for-the-badge&logo=vercel&logoColor=white&labelColor=0B2318" alt="Vercel">
</p>

<p align="center"><b>Secret Santa without paper slips and mix-ups.</b><br>
Bring your friends, family or coworkers together with one link. The app runs a fair draw,<br>
keeps every pair secret and reminds everyone about exchange day.</p>

<p align="center"><img src="docs/screenshots/01-landing-en.webp" alt="Secret Santa landing page" width="900"><br>
<sub>The landing page. Go on, tap the box: it opens.</sub></p>

You know how it usually goes: names on scraps of paper, someone draws their own name, someone loses
the slip, and the organizer accidentally sees every pair. **Secret Santa** takes all of that off your
plate. The organizer creates a group and shares a link, everyone fills in a wishlist, the server makes
the draw, and then the fun part begins: quietly ask your recipient what they'd like in an anonymous chat,
pick the gift, and on exchange day reveal yourself if you feel like it.

Only the giver knows who they're giving to. Not even the organizer can see the pairs, and the database
enforces that, not the interface.

Contents: [how it works](#-how-it-works) · [tour](#-a-tour-of-the-app) · [features](#-features) ·
[keeping the secret](#-how-we-keep-the-secret) · [the draw](#-a-fair-draw) · [run locally](#-run-locally) ·
[configuration](#%EF%B8%8F-configuration) · [tests](#-tests) · [deploy](#%EF%B8%8F-deploy) ·
[repo layout](#-repo-layout)

## 🎄 How it works

<p align="center"><img src="docs/screenshots/02-how-it-works-en.webp" alt="Six steps: group, invite, wishlists, draw, chat, exchange" width="900"></p>

1. **Create a group.** Name, budget, draw date and exchange date.
2. **Invite friends.** With a `/join/CODE` link or just the code: case doesn't matter, and `O` and `0` never get mixed up.
3. **Fill in wishlists.** What you'd love, sizes, links and a "please don't give me" list.
4. **The draw.** The server draws names on schedule, or earlier when the organizer presses the button.
5. **Anonymous chat.** Ask your recipient for details: all they see is "Secret Santa".
6. **Exchange day.** Mark the gift as bought and received, and reveal yourself on the big day if you want.

## 🎁 A tour of the app

The interface is built for phones first, so the screenshots below are from a phone too.
Everything is styled like a holiday parcel: kraft paper, tags, stamps and ribbons.

### 1. Your group and your recipient

<table>
<tr>
<td align="center" valign="top" width="33%"><img src="docs/screenshots/03-group-en.webp" width="260" alt="Group page"><br><sub><b>The group as a parcel.</b> Budget, draw date, exchange day and a countdown. After the draw, a tag with your recipient's name appears under the bow.</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/screenshots/04-recipient-en.webp" width="260" alt="Recipient card"><br><sub><b>Your recipient.</b> Who you're giving to, the budget, "Gift bought" and "Message recipient". The organizer only sees overall progress.</sub></td>
<td align="center" valign="top" width="33%"><img src="docs/screenshots/05-wishlist-letter-en.webp" width="260" alt="Wishlist as a letter"><br><sub><b>The wishlist is a letter to Santa.</b> Wishes, interests, sizes, and in red what not to give. Only your Santa can read it.</sub></td>
</tr>
</table>

### 2. Anonymous chat and gift swipe

<table>
<tr>
<td align="center" valign="top" width="50%"><img src="docs/screenshots/06-anonymous-chat-en.webp" width="260" alt="Anonymous chat"><br><sub><b>Anonymous chat.</b> Two separate threads: "me → my recipient" and "me → my Santa". Messages arrive in real time, and no server response ever contains Santa's name.</sub></td>
<td align="center" valign="top" width="50%"><img src="docs/screenshots/07-gift-swipe-en.webp" width="260" alt="Gift swipe"><br><sub><b>Gift swipe.</b> Not sure what you want? Swipe through ideas: right to like, left to skip, star for "really want". Only your Santa sees your taste.</sub></td>
</tr>
</table>

Under every idea you liked you can open **real products from Wildberries and Ozon**: photo, price,
rating, and "Add to wishlist" in one tap. And Santa gets AI gift suggestions based on the recipient's
wishlist, swipes and budget.

### 3. Exchange day

<table>
<tr>
<td align="center" valign="top" width="50%"><img src="docs/screenshots/08-reveal-closed-en.webp" width="260" alt="Wrapped gift"><br><sub><b>Your Santa revealed themselves.</b> The recipient sees a wrapped box that says "Tap the gift".</sub></td>
<td align="center" valign="top" width="50%"><img src="docs/screenshots/09-reveal-open-en.webp" width="260" alt="Gift opened"><br><sub><b>Surprise!</b> The lid flies off, Santa's name and avatar appear, confetti falls. The animation plays once.</sub></td>
</tr>
</table>

Revealing is optional: every Santa decides for themselves. Those who do appear on the "Gift wall",
where the recipient can add a photo of the gift and say thank you.

## ✨ Features

**The essentials**

| What | How it works |
|---|---|
| 🔐 **Sign-in** | Email and password, phone (the code arrives in Telegram), Telegram, Google. Several methods can be linked to one account. |
| 👥 **Groups** | Be in several groups at once. Invite by link or code, see who joined. The organizer can change the code, remove a member or delete the group. |
| 📝 **Wishlist** | Wishes with links, interests, sizes and "please don't give me". Paste a Kaspi, Wildberries or Ozon link and the title, photo and price fill in by themselves. |
| 🎲 **The draw** | Runs on the server, on schedule or at the press of a button. Nobody gives to themselves; everyone gives and receives exactly one gift. Exclusions for couples, families or coworkers from one department. |
| 💬 **Anonymous chat** | Separate real-time threads with your recipient and with your Santa. |
| 📦 **Status** | "Gift bought" and "gift received". Everyone sees only the overall numbers. |
| 🔔 **Notifications** | An in-app bell, email and Telegram messages: the draw, new messages, reminders 3 days before, the day before and on exchange day. |
| 🎉 **The reveal** | From exchange day on, each Santa may reveal themselves if they want to. |
| 🔁 **Someone left?** | The chain rebuilds itself so nobody is left without a gift. |
| 🌍 **Languages** | Русский, қазақша, English. Emails go out in the recipient's language. |
| 📱 **Phone and Telegram** | Mobile-first, a PWA and a Telegram Mini App: open your group right from the bot. |

**Bonus features**

| What | How it works |
|---|---|
| 💝 **Gift swipe and AI picks** | Swipe ready-made ideas, AI suggestions for Santa, and a note to Santa from the recipient. |
| 🛍 **Wildberries and Ozon products** | Live search and a deck of real products within the budget, with one-tap "Add to wishlist" and "Save for later". |
| 🎭 **Style mask** | AI rewrites Santa's message in neutral words, so nobody recognizes them by their pet phrases and emoji. |
| 😈 **Grinch** | A White Elephant bonus round: everyone brings a funny gift, then you either open a box or steal someone else's. |
| 🔗 **Verifiable draw** | A fingerprint of all pairs goes to the Bitcoin blockchain via OpenTimestamps. Anyone can check that their pair was never swapped. |
| 📸 **Thank-you and gift photo** | The recipient thanks their Santa and adds a photo. The group sees it on the "Gift wall" after the reveal. |
| 🤝 **Group gifts** | Chip in for something big. The person it's for never sees the collection. |
| 🚚 **Anonymous delivery** | The recipient says where they'd like to pick up the gift; Santa leaves a note and a pickup code without their name. |
| 🏢 **Company mode** | Import staff from CSV (Excel, Google Sheets), send invitations, set departments and the "no gifts within a department" rule. |

## 🔒 How we keep the secret

The app's main promise: **only the giver knows who they're giving to.** That's why protection lives in
the database itself, not in the buttons of the interface.

- **Row Level Security on every table.** Nobody has any rights by default; only the ones needed are
  granted, down to individual columns.
- **Only the giver sees the pair.** The recipient learns Santa's name only once Santa reveals themselves.
  Group progress is returned as plain numbers.
- **Wishlists and delivery preferences** are readable only by their owner and their Santa.
- **Chat messages carry no sender id**, only a side: `santa` or `recipient`. Realtime goes through RLS too.
- **Gift photos** live in private storage and open through short-lived signed links.
- **A group gift collection** is hidden from the person it's for, also enforced by RLS.
- Every change goes through SQL functions, and each one re-checks membership and role. Server Actions
  re-check the user on every call, and every id from the browser is validated (UUID + zod).
- Passwords are hashed by Better Auth (scrypt), and password reset never reveals whether an account
  exists. Security headers (HSTS, `X-Frame-Options`, `nosniff` and more) are on.

All of this is covered by **51 security tests** in [`tests/db`](tests/db). They call the real API as real
users and make sure a stranger sees nothing, the organizer can't see other people's pairs, the recipient
can't find out their Santa too early, and the draw can't be forged.

### Personal data

- **We keep** only a name, email, avatar, wishlists and chat messages, plus, if you choose, a gift photo
  and a delivery preference.
- **We don't collect** addresses, location, analytics or ad trackers. Other members never see your email.
- **We clean up on time.** Delivery notes and pickup codes disappear a week after exchange day, emails
  from invitation lists after a month.
- **Your account is deleted completely** from the profile page: the group passes to the next member, pairs
  are rebuilt, photos and messages are removed. Privacy policy: `/privacy`.

## 🎲 A fair draw

The code is in [`src/lib/draw/algorithm.ts`](src/lib/draw/algorithm.ts), with tests next to it.

1. **One big circle.** Members are shuffled (Fisher–Yates on `crypto.getRandomValues`) and closed into a
   ring A → B → C → … → A. The ring is deliberate: it has no mutual pairs and no small subgroups, so nobody
   can work out a recipient by elimination.
2. **With exclusions**, it searches for a random Hamiltonian cycle, starting with the most constrained
   members.
3. **If no circle exists**, it finds a perfect matching (Kuhn's algorithm) and avoids mutual pairs.
4. **If even that is impossible**, the organizer gets a clear message naming the people who block it.
5. **Checked twice.** The SQL function `commit_draw` verifies the result again: it locks the group,
   re-checks every rule and saves the pairs in one transaction.

The scheduled draw is started by the `/api/cron` job, and also by any member who opens the app at that
moment.

## 🧩 How it fits together

```
Browser / Telegram Mini App (Next.js 16, React 19, Tailwind 4)
 ├─ landing · sign-in · groups · wishlist · swipe · recipient · chat · reveal · Grinch · group gifts
 └─ Realtime subscriptions for chat, notifications and Grinch moves

Server (Next.js Server Actions and route handlers)
 ├─ Better Auth: email, phone, Telegram, Google  →  short-lived JWT bridge to Supabase
 ├─ /api/cron            scheduled draws, reminders, emails, cleanup of old data
 ├─ /api/telegram        bot, webhook and Mini App sign-in
 ├─ /api/groups/…        Wildberries and Ozon products, AI gift ideas
 └─ src/lib/draw         the draw algorithm

Supabase
 ├─ Postgres + RLS on every table, SECURITY DEFINER functions in a private schema
 ├─ Realtime (through RLS)
 └─ Storage: avatars and private gift photos
```

## 🚀 Run locally

You need Node.js 22+ and Docker (for local Supabase).

```bash
npm install
```

```bash
npx supabase start
```

```bash
cp .env.example .env.local
```

Fill in `.env.local` with values from `npx supabase status`:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `http://127.0.0.1:54321` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` |
| `SUPABASE_SECRET_KEY` | `SECRET_KEY` |
| `SUPABASE_JWT_SECRET` | `JWT_SECRET` |
| `NEXT_PUBLIC_SITE_URL`, `BETTER_AUTH_URL` | `http://localhost:3000` |
| `BETTER_AUTH_SECRET` | any long string (`openssl rand -base64 32`) |
| `CRON_SECRET` | any string |
| `DATABASE_URL` | `postgresql://better_auth_app:<password>@127.0.0.1:54322/postgres` |
| `SMTP_HOST`, `SMTP_PORT` | `127.0.0.1` and `54325`: emails show up in Mailpit at http://127.0.0.1:54324 |

Set the `better_auth_app` role password once: `alter role better_auth_app password '...';`

```bash
npm run dev
```

The app opens at http://localhost:3000. It works without AI and marketplace keys too: gift swipe uses
ready-made cards, and products can come from the demo catalog (see below).

<details>
<summary><b>A shared Supabase database instead of a local one</b></summary>

If you don't have the `better_auth_app` password (it lives in Vercel, and resetting it signs everyone out
of production), put the `postgres` role connection string into `ADMIN_DATABASE_URL` and run
`node scripts/local-auth-role.mjs`. It creates a separate `better_auth_local` role with the same rights and
writes `DATABASE_URL` for you.

</details>

After changing migrations:

```bash
npm run db:reset && npm run db:types
```

## ⚙️ Configuration

Each integration is switched on by its own variable. Without it, the app simply hides that button.

| Capability | Needs |
|---|---|
| Email sign-in and emails | SMTP (`SMTP_*`). Without SMTP, links are printed to the server log |
| Google sign-in | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`; redirect `<site>/api/auth/callback/google` |
| Telegram sign-in, bot and Mini App | `TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` |
| Phone sign-in | `TELEGRAM_GATEWAY_TOKEN`, `TELEGRAM_GATEWAY_MODE=live` (in `console` mode the code is printed to the log) |
| AI gift ideas and the chat style mask | `ANTHROPIC_API_KEY` |
| Live Wildberries and Ozon search | `APIFY_TOKEN` |
| Bot protection | `BETTER_AUTH_API_KEY` |

<details>
<summary><b>Sign-in: how Better Auth works with Supabase</b></summary>

Sessions are handled by [Better Auth](https://better-auth.com). Its tables live in the `better_auth`
schema, which is not exposed through the Data API: only the `better_auth_app` role (`DATABASE_URL`) can
reach it.

All data protection (RLS, RPC, Storage, Realtime) is built on `auth.uid()`. So for a signed-in user the
server issues a short-lived JWT with `sub = user id`, signed with `SUPABASE_JWT_SECRET`
([`src/lib/supabase/token.ts`](src/lib/supabase/token.ts)). The browser gets it from `/api/supabase-token`
for Realtime and photo uploads.

| Method | What to set up |
|---|---|
| Google | [Google Cloud](https://console.cloud.google.com) → OAuth client (Web), redirect `<site>/api/auth/callback/google` |
| Telegram | @BotFather: `/newbot`, then `/setdomain <domain>`. The widget doesn't work on localhost: use ngrok or cloudflared |
| Mini App and bot | The same bot. After deploying, call `/api/telegram/setup` once (command below): it sets the webhook, commands and the menu button that opens `<domain>/tg`. `/start join_CODE` opens an invitation, `/stop` turns off Telegram notifications |
| Phone | The code is delivered to Telegram through [Telegram Gateway](https://gateway.telegram.org) |

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/telegram/setup
```

Users without an email (phone, Telegram) get a placeholder `*.invalid` address; nothing is ever sent to it.

</details>

<details>
<summary><b>Wildberries and Ozon products</b></summary>

The marketplaces' own search sits behind an anti-bot wall, so Apify actors do the searching
(`APIFY_TOKEN`). Results are cached for everyone, and photos are shown only from the marketplaces' CDNs,
so a picture in a wishlist can never give Santa away. Prices are converted to tenge at the `KZT_PER_UNIT`
rate and shown with "≈".

Demo catalog: 460 real WB products from the Kazakhstan storefront covering every gift-swipe card.
With it, product strips work right away, even without Apify:

```bash
node scripts/apply-sql.mjs supabase/demo/products_wb_kz.sql
```

Check the actors:

```bash
node scripts/apify-probe.mjs "термокружка"
```

Warm the cache before a demo (the server must be running):

```bash
node scripts/prewarm-products.mjs http://localhost:3000 --mp=wb,ozon
```

</details>

## 🧪 Tests

```bash
npm run typecheck && npm run lint
```

```bash
npm test
```

```bash
npm run test:db
```

| Suite | Covers |
|---|---|
| `npm test` | 142 unit tests: the draw algorithm, dates and time zones, CSV parsing, phone numbers, marketplace links, the gift deck, the AI module |
| `npm run test:db` | 51 tests against a real Supabase: RLS, pair anonymity, chat, photos, group gifts, Grinch, the verifiable draw, account deletion |
| `npm run test:auth` | email, phone and Telegram sign-in against a real database (needs `DATABASE_URL` and `ADMIN_DATABASE_URL`) |

## ☁️ Deploy

The app runs on **Vercel + Supabase**.

1. Create a project at [supabase.com](https://supabase.com) and apply the migrations:

```bash
npx supabase link --project-ref <project-ref>
```

```bash
npx supabase db push
```

2. Turn off Supabase's built-in **Authentication**: Better Auth handles sign-in.
3. Set a password for the `better_auth_app` role and build `DATABASE_URL` (Connect → Transaction pooler, port 6543).
4. Take the keys from **Project Settings → API Keys** (publishable and secret), and the secret for
   `SUPABASE_JWT_SECRET` from **JWT Keys → Legacy JWT Secret**.
5. Copy the variables from `.env.example` into Vercel and deploy.

`/api/cron` can be called from any scheduler (Vercel Cron, cron-job.org, GitHub Actions, `pg_cron`).
The endpoint is idempotent:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron
```

## 🗂 Repo layout

| Path | What lives there |
|---|---|
| `src/app/(auth)` | sign-in, sign-up, password reset |
| `src/app/(app)/groups` | groups: wishlist, swipe, recipient, chat, settings, Grinch, group gifts, thank-you, draw check, CSV invitations |
| `src/app/tg`, `src/app/api/telegram` | Telegram Mini App and bot |
| `src/app/api/cron` | scheduled draws, reminders, emails, data cleanup |
| `src/lib/draw` | the draw algorithm and its server-side run |
| `src/lib/gifts`, `src/lib/ai` | the gift deck, AI ideas and the style mask |
| `src/lib/products` | Wildberries and Ozon search: cache, normalization, prices |
| `src/lib/supabase` | Supabase clients and the JWT bridge |
| `src/i18n` | ru, kk and en dictionaries sharing one `Dictionary` type, so TypeScript won't let a key go missing |
| `src/components` | the kraft-paper UI kit, the reveal animation, the notification bell |
| `supabase/migrations` | schema, RLS, grants and SQL functions |
| `tests/db`, `tests/auth` | security and sign-in tests against a real database |

---

<p align="center">🎅 🎁 🎄</p>

<p align="center"><b>Team 113's entry for the Christmas Hackathon by Terricon Valley & Tomorrow School</b></p>

<p align="center"><sub>Happy holidays! May everyone get exactly the gift they were hoping for.</sub></p>
