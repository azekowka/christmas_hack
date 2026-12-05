# Миграция авторизации на Better Auth — архитектурный план (v2)

> Цель: снести Supabase Auth и построить авторизацию на **Better Auth** с четырьмя способами входа:
> **e-mail + пароль**, **номер телефона (код через Telegram Gateway)**, **Telegram**, **Google**.
> Supabase остаётся базой данных, Storage и Realtime.

**Принятые решения**

| Вопрос | Решение |
|---|---|
| Мост к Supabase | **Вариант A**: HS256 JWT, подписанный legacy JWT secret проекта |
| Доставка кода для входа по телефону | **Telegram Gateway API** (`gatewayapi.telegram.org`), не SMS |
| Существующие пользователи | **Нет**: старую авторизацию сносим целиком, без переноса данных |

Версии на 04.12.2026: `better-auth@1.7.29`, `better-auth-telegram@3.2.2` (peer `better-auth >=1.7.17 <1.8`), `@better-auth/infra@0.4.34` (использует ваш `BETTER_AUTH_API_KEY`).

---

## 0. Что сейчас завязано на Supabase Auth

| Где | Что | Судьба |
|---|---|---|
| `src/app/(auth)/actions.ts` | `signInWithPassword`, `signUp`, `resetPasswordForEmail`, `updateUser`, `signOut` | переписать |
| `src/app/auth/callback/route.ts` | `exchangeCodeForSession` / `verifyOtp` | удалить |
| `src/lib/supabase/proxy.ts`, `src/proxy.ts` | cookie Supabase, `getClaims()` | заменить |
| `src/lib/auth.ts` | `getCurrentUser`, `requireUser` | переписать (сигнатура та же) |
| `src/lib/supabase/{server,client}.ts` | сессия из cookie, `realtime.setAuth()` | клиенты через `accessToken` |
| RLS + ~25 SECURITY DEFINER RPC, Storage-политики | `auth.uid()` | **без изменений** (за счёт моста) |
| `profiles.id`, `groups.created_by` → `auth.users` | FK | перенаправить на `better_auth."user"` |
| `private.handle_new_user()` на `auth.users` | создание профиля | перенести на `better_auth."user"` |
| `claim_email_batch` | `join auth.users` | `join better_auth."user"` |
| `profile/actions.ts → deleteAccount` | `admin.auth.admin.deleteUser` | `auth.api.deleteUser` |
| `tests/db/security.test.ts` | `admin.auth.admin.createUser` + `signInWithPassword` | вставка в `better_auth."user"` + выпущенный JWT |

**Ключевая идея:** вся защита данных держится на `auth.uid()`, то есть на claim `sub` из JWT. Если Supabase получает от нас валидный JWT с `sub = user.id`, то RLS, RPC, Storage и Realtime работают как раньше, а ~40 вызовов `requireUser()` не трогаем.

---

## 1. Целевая архитектура

```
 Браузер ──► /api/auth/[...all]   Better Auth
    │           ├─ email+password ──► SMTP (nodemailer, уже есть)
    │           ├─ phone OTP ───────► Telegram Gateway API (код приходит в Telegram)
    │           ├─ Google OAuth
    │           └─ Telegram Login Widget (better-auth-telegram)
    │           └─► Postgres, схема better_auth (user, session, account, verification, rate_limit)
    │
    │  cookie santa.session_token
    ▼
 Next.js server (proxy, RSC, Server Actions)
    │  getSession() → user.id (uuid)
    │  mintSupabaseToken(user.id) = HS256(SUPABASE_JWT_SECRET)
    │     { sub, role:"authenticated", aud:"authenticated", exp: +10 мин }
    ▼
 supabase-js { accessToken } ──► PostgREST / Storage / Realtime
                                   auth.uid() = sub → RLS без изменений
 Браузер (Realtime, загрузка фото):
    GET /api/supabase-token → тот же JWT → createBrowserClient({ accessToken })
```

### Архитектурные решения

1. **Better Auth — единственный источник сессий.** Supabase Auth в проекте выключаем: все провайдеры off, signups off.
2. **Мост, вариант A.** `jose` + `SignJWT`, алгоритм HS256, секрет — legacy JWT secret из Supabase Dashboard → Settings → JWT Keys → Legacy JWT Secret. Срок жизни токена 10 минут, он нигде не хранится, перевыпускается на каждый запрос (сервер) или по таймеру (браузер).
   - Перед стартом: убедиться, что legacy secret в проекте **активен** (не revoked). Иначе PostgREST отвергнет токен, и придётся переходить на вариант B (импорт своего ES256-ключа).
3. **ID пользователей — UUID.** `advanced.database.generateId: "uuid"`, иначе `auth.uid()` (тип `uuid`) упадёт на строковом id.
4. **Таблицы Better Auth в схеме `better_auth`.** Гранты есть только у роли `better_auth_app`; `anon` и `authenticated` прав не имеют, а схема не входит в `api.schemas`. Через PostgREST таблицы не видны.
5. **Профиль создаёт триггер в БД** на `better_auth."user"`, как сейчас.
6. **Вход по телефону без SMS.** Better Auth генерирует 6-значный код, а `sendOTP` отправляет его через Telegram Gateway (`sendVerificationMessage` с нашим `code`). Код хранится и проверяется в Better Auth, так что от Gateway нужна только доставка.
7. **Миграции пишем с нуля.** Пользователей нет, поэтому старые объекты auth удаляем без промежуточной миграции данных.

---

## 2. Шаги реализации

Каждый шаг — отдельный коммит в ветке `better-auth`; после каждого `npm run typecheck && npm test` зелёные.

### Шаг 1. Зависимости и переменные окружения

```bash
npm i better-auth better-auth-telegram @better-auth/infra jose
npm i -D @better-auth/cli          # pg уже есть в devDependencies → перенести в dependencies
```

`.env.example`, добавить:

```dotenv
# Better Auth
BETTER_AUTH_SECRET=                # openssl rand -base64 32
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_API_KEY=               # Better Auth Infrastructure (dash + sentinel)
DATABASE_URL=postgresql://better_auth_app.<ref>:<pwd>@aws-0-<region>.pooler.supabase.com:6543/postgres

# Мост к Supabase (вариант A): Dashboard → Settings → JWT Keys → Legacy JWT Secret
SUPABASE_JWT_SECRET=

# Google OAuth: console.cloud.google.com → APIs & Services → Credentials
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Telegram Login: @BotFather → /newbot, /setdomain
TELEGRAM_BOT_TOKEN=
NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=

# Вход по телефону: gateway.telegram.org → API token
TELEGRAM_GATEWAY_TOKEN=
TELEGRAM_GATEWAY_MODE=console      # console (dev: код в лог) | live
```

`src/lib/env.ts`: геттеры `serverEnv.betterAuthSecret()`, `betterAuthUrl()`, `betterAuthApiKey()`, `databaseUrl()`, `supabaseJwtSecret()`, `googleClientId()/Secret()`, `telegramBotToken()`, `telegramGatewayToken()`, `telegramGatewayMode()`; `publicEnv.telegramBotUsername()`. Всё в стиле существующего `required(...)`.

### Шаг 2. Миграция: снос старой привязки к `auth.users` и схема `better_auth`

Пользователей нет, поэтому меняем исходные миграции, а не пишем поверх них:

- **`20261204000001_core_schema.sql`**:
  - в начале: `create schema better_auth;` и таблицы Better Auth (DDL сгенерировать `npx @better-auth/cli generate` по итоговому конфигу из шага 3 и привести к snake_case);
  - `profiles.id references better_auth."user"(id) on delete cascade`;
  - `groups.created_by references better_auth."user"(id) on delete set null`;
  - `private.handle_new_user()` + триггер `after insert on better_auth."user"`; имя берётся из `new.name`, а если его нет — из `split_part(new.email,'@',1)`, кроме `*.invalid`; запасное имя — `'Санта'`.
- **`20261205000001_bonus_features.sql`**: убрать переопределение `handle_new_user` (locale берём из `new.locale`, всё переносим в core).
- **`20261204000003_functions.sql`**: в `claim_email_batch` писать `join better_auth."user" u` + `where u.email_verified and u.email not like '%.invalid'`.
- **`20261204000002_security.sql`**:
  - роль `better_auth_app` (`login`, `alter role ... set search_path = better_auth`; пароль задаётся вне git: `alter role ... password` в Dashboard SQL Editor);
  - `grant usage on schema better_auth`, `grant select, insert, update, delete on all tables in schema better_auth to better_auth_app`;
  - `revoke all on schema better_auth from public, anon, authenticated`.

Таблицы `better_auth`:

| Таблица | Поля (snake_case) |
|---|---|
| `user` | `id uuid pk`, `name`, `email unique`, `email_verified`, `image`, `phone_number unique`, `phone_number_verified`, `telegram_id unique`, `telegram_username`, `locale` (ru/kk/en), `created_at`, `updated_at` |
| `session` | `id`, `token unique`, `user_id fk cascade`, `expires_at`, `ip_address`, `user_agent`, timestamps |
| `account` | `id`, `user_id fk cascade`, `provider_id`, `account_id`, `password`, `access_token`, `refresh_token`, `id_token`, `*_expires_at`, `scope`, `telegram_id`, `telegram_username`, timestamps; `unique(provider_id, account_id)` |
| `verification` | `id`, `identifier`, `value`, `expires_at`, timestamps |
| `rate_limit` | `key pk`, `count`, `last_request` (rate limit на Vercel должен жить в БД) |

Индексы: `session(user_id)`, `account(user_id)`, `verification(identifier)`.

После шага: `npm run db:reset && npm run db:types`; проверить, что `database.types.ts` не содержит `better_auth`.

### Шаг 3. Конфиг Better Auth

`src/lib/auth/server.ts` (`import "server-only"`):

```ts
export const auth = betterAuth({
  appName: "Тайный Санта",
  baseURL: serverEnv.betterAuthUrl(),
  secret: serverEnv.betterAuthSecret(),
  trustedOrigins: [serverEnv.siteUrl()],
  database: new Pool({ connectionString: serverEnv.databaseUrl(), max: 5 }),
  advanced: { database: { generateId: "uuid" }, cookiePrefix: "santa", useSecureCookies: isProd },
  user: {
    fields: { emailVerified: "email_verified", createdAt: "created_at", updatedAt: "updated_at" /* … */ },
    additionalFields: { locale: { type: "string", required: false, defaultValue: "ru", input: true } },
    deleteUser: { enabled: true, beforeDelete: prepareAccountDeletion },   // шаг 9
  },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24,
             cookieCache: { enabled: true, maxAge: 300 } },
  emailAndPassword: {
    enabled: true, requireEmailVerification: true,
    minPasswordLength: 8, maxPasswordLength: 72,
    sendResetPassword: ({ user, url }) => sendAuthEmail("reset", user, url),
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: {
    sendOnSignUp: true, autoSignInAfterVerification: true,
    sendVerificationEmail: ({ user, url }) => sendAuthEmail("verify", user, url),
  },
  socialProviders: {
    google: { clientId: serverEnv.googleClientId(), clientSecret: serverEnv.googleClientSecret(),
              prompt: "select_account" },
  },
  account: { accountLinking: { enabled: true, trustedProviders: ["google"] } },
  rateLimit: { enabled: true, storage: "database", customRules: {
    "/phone-number/send-otp": { window: 60, max: 3 },
    "/phone-number/verify":   { window: 60, max: 10 },
    "/sign-in/email":         { window: 60, max: 5 },
    "/sign-up/email":         { window: 60, max: 3 },
    "/request-password-reset":{ window: 60, max: 3 },
  } },
  plugins: [
    phoneNumber({
      otpLength: 6, expiresIn: 300, allowedAttempts: 5,
      sendOTP: ({ phoneNumber, code }) => sendTelegramCode(phoneNumber, code),
      phoneNumberValidator: isAllowedPhone,                 // E.164 + whitelist кодов стран
      signUpOnVerification: {
        getTempEmail: (p) => `${p.replace(/\D/g, "")}@phone.invalid`,
        getTempName: () => "Санта",
      },
    }),
    telegram({ botToken: serverEnv.telegramBotToken(), botUsername: publicEnv.telegramBotUsername(),
               maxAuthAge: 86400 }),
    dash({ apiKey: serverEnv.betterAuthApiKey() }),
    sentinel({ apiKey: serverEnv.betterAuthApiKey(),
               security: { credentialStuffing: { enabled: true, thresholds: { challenge: 3, block: 5 } } } }),
    nextCookies(),                                          // строго последним
  ],
});
export type Session = typeof auth.$Infer.Session;
```

`src/app/api/auth/[...all]/route.ts`:

```ts
import { toNextJsHandler } from "better-auth/next-js";
export const { GET, POST } = toNextJsHandler(auth);
```

`src/lib/auth/client.ts`:

```ts
export const authClient = createAuthClient({
  plugins: [phoneNumberClient(), telegramClient(), inferAdditionalFields<typeof auth>(),
            sentinelClient({ autoSolveChallenge: true })],
});
```

`src/lib/auth/email.ts` → `sendAuthEmail(kind, user, url)`: использует существующий транспорт из `src/lib/notifications/email.ts`, шаблоны на ru/kk/en (язык из `user.locale`), не шлёт на `*.invalid`.

### Шаг 4. Доставка кода через Telegram Gateway

`src/lib/telegram-gateway.ts` (server-only):

```ts
const API = "https://gatewayapi.telegram.org";

export async function sendTelegramCode(phone: string, code: string): Promise<void> {
  if (serverEnv.telegramGatewayMode() === "console") {
    console.info(`[otp] ${phone}: ${code}`);
    return;
  }
  // 1) checkSendAbility (бесплатно): есть ли у номера Telegram, получаем request_id
  // 2) sendVerificationMessage { phone_number, code, ttl: 300, request_id }
  //    с заголовком Authorization: Bearer TELEGRAM_GATEWAY_TOKEN
  // ok:false / нет Telegram → APIError("BAD_REQUEST", { code: "PHONE_NOT_ON_TELEGRAM" })
}
```

- Код генерирует и проверяет Better Auth; Gateway только доставляет его (`code` передаём явно, `checkVerificationStatus` не нужен).
- Если у номера нет Telegram, понятная ошибка в UI: «На этом номере нет Telegram — войдите через e-mail или Google».
- (Опционально) `callback_url` → `/api/telegram-gateway/report` для статусов доставки; входящий запрос проверять по подписи (`X-Request-Signature`, HMAC-SHA256 от токена).
- В Telegram отправитель кода — официальный канал «Verification Codes»; брендинг не настраивается, отдельный бот не нужен.

Unit-тест: mock `fetch`; проверить ветки `console` и `live`, ошибку «нет Telegram», тело запроса без лишних полей.

### Шаг 5. Мост Better Auth → Supabase (вариант A)

`src/lib/supabase/token.ts` (server-only):

```ts
const key = () => new TextEncoder().encode(serverEnv.supabaseJwtSecret());

export async function mintSupabaseToken(userId: string, ttl = 600) {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const token = await new SignJWT({ role: "authenticated" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId).setAudience("authenticated")
    .setIssuedAt().setExpirationTime(exp).sign(key());
  return { token, exp };
}
```

`src/lib/supabase/server.ts`:

```ts
export const createClient = cache(async () => {
  const session = await getSession();
  const minted = session ? await mintSupabaseToken(session.user.id) : null;
  return createSupabaseClient<Database>(publicEnv.supabaseUrl(), publicEnv.supabaseKey(), {
    accessToken: async () => minted?.token ?? null,
  });
});
```

`src/app/api/supabase-token/route.ts`: `GET` → `{ token, exp }`; `401` без сессии; `Cache-Control: no-store`; принимает запрос только при `Sec-Fetch-Site: same-origin`.

`src/lib/supabase/client.ts`:
- `getAccessToken()` хранит токен в памяти, обновляет его за 60 с до `exp` (single-flight) и сбрасывает при 401;
- `createClient()` → `createBrowserClient(url, key, { accessToken: getAccessToken })`;
- `subscribeAsUser` убирает `setAuth()`: Realtime сам берёт токен через `accessToken`, но перед `subscribe()` всё так же ждём первый токен.

`src/lib/supabase/admin.ts` не меняется.

### Шаг 6. Серверные хелперы `src/lib/auth.ts`

```ts
export const getSession = cache(async () =>
  auth.api.getSession({ headers: await headers() }));

export const getCurrentUser = cache(async () => (await getSession())?.user ?? null);

export const requireUser = cache(async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles")
    .select("id, display_name, avatar_url, locale, email_notifications").eq("id", user.id).single();
  if (!profile) redirect("/login");
  return { user, profile, supabase };
});
```

Сигнатура не меняется, поэтому все `groups/*`, `notifications/*`, `join/*` работают как есть. Везде, где показывается `user.email`, прятать адреса `*.invalid` (хелпер `realEmail(user)`).

### Шаг 7. Proxy

- Удалить `src/lib/supabase/proxy.ts`.
- `src/proxy.ts`: `getSessionCookie(request, { cookiePrefix: "santa" })` из `better-auth/cookies` — оптимистичная проверка без запроса в БД; те же `PUBLIC_PATHS` и `sameSiteTarget`.
- `PUBLIC_PATHS`: добавить `/api/auth`, `/verify-email`, `/reset-password`; удалить `/auth`. `/api/supabase-token` оставить приватным.

### Шаг 8. Страницы и Server Actions

| Страница | Содержимое |
|---|---|
| `/login` | вкладки **E-mail** / **Телефон**; разделитель «или»; кнопки **Google** и **Telegram** |
| `/login` → вкладка «Телефон» | шаг 1: номер (маска `+7`) → «Получить код в Telegram»; шаг 2: 6 цифр, таймер повтора 60 с |
| `/register` | имя, e-mail, пароль, согласие (как сейчас) + те же Google/Telegram |
| `/verify-email` | «Проверьте почту» + повторная отправка |
| `/forgot-password`, `/reset-password` | Better Auth `requestPasswordReset` / `resetPassword({ token })` |

`src/app/(auth)/actions.ts`:

| Action | Вызов |
|---|---|
| `login` | `auth.api.signInEmail({ body: { email, password }, headers })` |
| `register` | `auth.api.signUpEmail({ body: { name, email, password, locale, callbackURL: next } })` |
| `sendPhoneCode` | `auth.api.sendPhoneNumberOTP({ body: { phoneNumber } })` |
| `verifyPhoneCode` | `auth.api.verifyPhoneNumber({ body: { phoneNumber, code }, headers })` |
| `forgotPassword` | `auth.api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" } })`; ответ одинаковый для любого адреса |
| `resetPassword` | `auth.api.resetPassword({ body: { newPassword, token } })` |
| `logout` | `auth.api.signOut({ headers })` |

- `authErrorKey` переписать под коды Better Auth (`INVALID_EMAIL_OR_PASSWORD`, `EMAIL_NOT_VERIFIED`, `USER_ALREADY_EXISTS`, `PASSWORD_TOO_SHORT`, `INVALID_OTP`, `OTP_EXPIRED`, `TOO_MANY_ATTEMPTS`, `PHONE_NOT_ON_TELEGRAM`, HTTP 429).
- `afterSignIn(userId)`: перенос `profile.locale` в cookie `locale`, как сейчас в `login`. Вызывается из всех способов входа: для OAuth и Telegram — на `/groups` через `databaseHooks.session.create.after` или при первом рендере.
- `normalizePhone()`: `8 701 …` / `+7 (701) …` → `+7701…`.

Клиентские компоненты:
- `GoogleButton` → `authClient.signIn.social({ provider: "google", callbackURL: next, errorCallbackURL: "/login?error=oauth" })`.
- `TelegramLogin` → `authClient.initTelegramWidget(...)` + `authClient.signInWithTelegram(data)` → `router.replace(next)`. Для localhost виджет не работает, в dev нужен ngrok или cloudflared + `/setdomain`.

Удалить `src/app/auth/callback/route.ts`.

i18n (`ru.ts`, `kk.ts`, `en.ts`): `auth.tabEmail`, `auth.tabPhone`, `auth.phone`, `auth.getCodeTelegram`, `auth.codeSent`, `auth.code`, `auth.resendIn`, `auth.or`, `auth.google`, `auth.telegram`, `auth.checkEmail`; `errors.invalid_otp`, `errors.otp_expired`, `errors.too_many_attempts`, `errors.phone_not_on_telegram`, `errors.oauth`, `errors.account_not_linked`.

### Шаг 9. Профиль

- Блок **«Способы входа»**: `authClient.listAccounts()` и `user.phoneNumber` / `user.telegramId`.
  - Google: `linkSocial({ provider: "google" })` / `unlinkAccount`.
  - Telegram: `linkTelegram(data)` / `unlinkTelegram()`.
  - Телефон: `sendPhoneNumberOTP` → `verifyPhoneNumber({ updatePhoneNumber: true })`.
  - E-mail + пароль для пользователей с телефоном или Telegram: `changeEmail` (с подтверждением) + серверный `auth.api.setPassword`.
  - Нельзя отвязать последний способ входа.
- `deleteAccount`: удаление фото подарков и аватаров остаётся; `prepare_account_deletion` вызывается в `user.deleteUser.beforeDelete`; вместо `admin.auth.admin.deleteUser` → `auth.api.deleteUser({ body: {}, headers })`. Каскад удалит `session`, `account`, `profiles`, а дальше всё как раньше.
- `privacy/page.tsx`: добавить, что храним номер телефона и Telegram ID/username, и для чего.

### Шаг 10. Тесты

- `tests/db/security.test.ts`: хелпер `createUser()` вставляет строку в `better_auth."user"` через `pg` (триггер создаёт профиль) и создаёт клиента с `accessToken: () => mintSupabaseToken(id)`. Остальные проверки RLS не меняются — они же служат проверкой моста.
- Unit (vitest, `src/`):
  - `mintSupabaseToken`: claims, `exp`, HS256, проверка через `jwtVerify`;
  - `sendTelegramCode`: режимы `console` и `live`, ошибки Gateway;
  - `normalizePhone` / `isAllowedPhone`;
  - `authErrorKey`;
  - `realEmail`.
- Ручная проверка: 4 способа входа, привязки в профиле, сброс пароля, удаление аккаунта, Realtime-чат, колокольчик уведомлений, загрузка аватара и фото подарка.

### Шаг 11. Настройка внешних сервисов (делаете вы)

1. **Supabase** → Settings → JWT Keys → Legacy JWT Secret → скопировать в `SUPABASE_JWT_SECRET`; убедиться, что он не revoked. Задать пароль роли `better_auth_app`, собрать `DATABASE_URL` (pooler, порт 6543). Authentication → Providers: всё выключить.
2. **Google Cloud** → OAuth client (Web). Redirect URI: `http://localhost:3000/api/auth/callback/google` и `https://<prod>/api/auth/callback/google`.
3. **@BotFather** → `/newbot` → токен; `/setdomain` → прод-домен (и ngrok-домен для dev).
4. **Telegram Gateway** → gateway.telegram.org: вход по номеру, пополнение баланса, API token → `TELEGRAM_GATEWAY_TOKEN`, `TELEGRAM_GATEWAY_MODE=live`.
5. **Better Auth Infrastructure** → `BETTER_AUTH_API_KEY` (у вас есть).
6. **Vercel** → все переменные в Production и Preview; `BETTER_AUTH_URL` — прод-URL; превью добавить в `trustedOrigins`.

### Шаг 12. Чистка и документация

- `grep -rn "supabase.auth\|auth.users\|EmailOtpType" src tests supabase` → пусто (кроме `auth.uid()` в RLS — он остаётся).
- `supabase/config.jsonc`: `auth.email.enable_signup = false`, SMS и external off.
- README: раздел «Авторизация» (схема моста, env, настройка Google/Telegram/Gateway).

---

## 3. Безопасность

- [ ] `better_auth.*` недоступны через PostgREST (нет грантов `anon`/`authenticated`, схема не в `api.schemas`).
- [ ] `SUPABASE_JWT_SECRET` только на сервере; JWT живёт ≤ 10 мин; `/api/supabase-token` только same-origin и `no-store`.
- [ ] Supabase Auth выключен, поэтому `role=authenticated` можно получить только через наш мост.
- [ ] OTP: 6 цифр, TTL 5 мин, 5 попыток, rate limit 3/мин на IP и номер + `sentinel`; whitelist кодов стран против выкачивания баланса Gateway.
- [ ] Telegram Login: HMAC-SHA256 и `maxAuthAge` 24 ч (делает плагин).
- [ ] Автоматическая привязка аккаунта только для Google с `email_verified`; Telegram и телефон — только вручную из профиля.
- [ ] Нет перебора пользователей в «забыли пароль» и регистрации.
- [ ] `safeNext` для каждого `callbackURL` и `next`.
- [ ] Письма не уходят на `*.invalid`.

## 4. Риски

| Риск | Что делаем |
|---|---|
| Legacy JWT secret отозван или будет отозван Supabase | проверка в шаге 11; запасной план — вариант B (ES256 с импортом ключа), меняется только `token.ts` |
| У номера нет Telegram — вход по телефону невозможен | `checkSendAbility` до отправки + понятная ошибка с предложением e-mail или Google |
| Баланс Gateway выкачивают ботами | rate limit, `sentinel`, whitelist стран, лимит бюджета в кабинете Gateway |
| `better-auth-telegram` — сторонний, peer `<1.8` | зафиксировать версии; fallback — свой плагин (HMAC + `internalAdapter.createSession`) |
| Supavisor transaction mode не держит `SET search_path` | `search_path` задан на роли |
| Пользователь без e-mail не получает письма-уведомления | в профиле предлагать добавить e-mail; позже — уведомления через бота |

## 5. Порядок и оценка

| # | Шаг | Оценка |
|---|---|---|
| 1 | Зависимости, env | 0.5 ч |
| 2 | Миграции (`better_auth`, FK, триггер, `claim_email_batch`) | 1.5 ч |
| 3 | Конфиг Better Auth, route handler, client, письма | 1.5 ч |
| 4 | Telegram Gateway | 1 ч |
| 5 | JWT-мост, серверный и браузерный клиенты | 1.5 ч |
| 6–7 | `lib/auth.ts`, proxy | 1 ч |
| 8 | Страницы входа и регистрации + i18n | 4 ч |
| 9 | Профиль: способы входа, удаление | 2 ч |
| 10 | Тесты | 1.5 ч |
| 11–12 | Внешние сервисы, чистка, README | 1 ч |
| | **Итого** | **≈ 15.5 ч** |

**Готово, когда:** `npm run typecheck`, `npm test`, `npm run test:db` зелёные; в коде нет вызовов `supabase.auth.*`; вручную проходят все сценарии из шага 10.
