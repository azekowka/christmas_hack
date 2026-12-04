# Миграция авторизации на Better Auth — архитектурный план

> Цель: заменить Supabase Auth на **Better Auth** и дать четыре способа входа:
> **e-mail + пароль**, **номер телефона (SMS OTP)**, **Telegram**, **Google**.
> Supabase остаётся базой данных, Storage и Realtime.

Версии на 04.12.2026: `better-auth@1.7.29`, `better-auth-telegram@3.2.2` (peer: `better-auth >=1.7.17 <1.8`), `@better-auth/infra@0.4.34` (тут нужен ваш `BETTER_AUTH_API_KEY`).

---

## 0. Что есть сейчас (и что сломается)

| Где | Как устроено сейчас | Зависимость от Supabase Auth |
|---|---|---|
| `src/app/(auth)/actions.ts` | `signInWithPassword`, `signUp`, `resetPasswordForEmail`, `updateUser`, `signOut` | полная |
| `src/app/auth/callback/route.ts` | `exchangeCodeForSession` / `verifyOtp` для ссылок из писем | полная |
| `src/lib/supabase/proxy.ts` + `src/proxy.ts` | обновляет cookie сессии, `getClaims()`, редирект на `/login` | полная |
| `src/lib/auth.ts` | `getCurrentUser` → `supabase.auth.getUser()`, `requireUser` | полная |
| `src/lib/supabase/{server,client}.ts` | клиент с cookie-сессией Supabase; Realtime через `realtime.setAuth()` | JWT Supabase |
| **Postgres: RLS + ~25 SECURITY DEFINER RPC** | везде `auth.uid()` | **JWT (`sub`)** |
| Storage-политики (`avatars`, `gift-photos`) | `auth.uid()` в пути | JWT (`sub`) |
| `profiles.id` → `auth.users(id)`, `groups.created_by` → `auth.users(id)` | FK | таблица `auth.users` |
| `private.handle_new_user()` | триггер `after insert on auth.users` создаёт профиль | таблица `auth.users` |
| `claim_email_batch` | берёт e-mail из `auth.users` | таблица `auth.users` |
| `profile/actions.ts → deleteAccount` | `admin.auth.admin.deleteUser` | Admin API |
| `tests/db/security.test.ts` | `admin.auth.admin.createUser` + `signInWithPassword` | Admin API |

**Главный вывод:** вся авторизация данных живёт в Postgres и опирается на `auth.uid()`, то есть на claim `sub` из JWT, который PostgREST/Storage/Realtime проверяют. Переписывать RLS и RPC не надо, если **Supabase продолжит получать валидный JWT с `sub = id пользователя`**. На этом построен весь план.

---

## 1. Целевая архитектура

```
 Браузер ──► /api/auth/[...all]  (Better Auth: email, phone OTP, Google, Telegram)
    │             │
    │             └─► Postgres, схема better_auth (user, session, account, verification)
    │
    │  cookie better-auth.session_token
    ▼
 Next.js server (proxy, RSC, Server Actions)
    │  auth.api.getSession() → user.id (uuid)
    │  mintSupabaseToken(user.id)  ── JWT {sub, role:"authenticated", aud, exp: 5–10 мин}
    ▼
 supabase-js  (опция accessToken)  ──► PostgREST / Storage / Realtime
                                         RLS: auth.uid() = sub  ✔ без изменений
 Браузер (Realtime, загрузка фото):
    GET /api/supabase-token ─► тот же JWT ─► createBrowserClient({ accessToken })
```

### Ключевые решения

1. **Better Auth — единственный источник сессий.** Cookie Supabase больше не используются. `@supabase/ssr` остаётся только как обёртка клиента (или переходим на чистый `@supabase/supabase-js`).
2. **Мост Better Auth → Supabase через собственный JWT.** Сервер подписывает короткоживущий токен, который Supabase признаёт своим:
   - **Вариант A (проще):** HS256 с legacy JWT secret проекта (`SUPABASE_JWT_SECRET`, Dashboard → Settings → JWT Keys → Legacy).
   - **Вариант B (рекомендуется для прода):** сгенерировать свою пару ES256, импортировать приватный ключ в Supabase как signing key (JWT Signing Keys → Import), подписывать им; секрет живёт только в env сервера.
   - Claims: `sub`, `role: "authenticated"`, `aud: "authenticated"`, `iat`, `exp`; плюс `iss` для варианта B. Подписываем через `jose`.
3. **ID пользователей — UUID.** `advanced.database.generateId: "uuid"`, чтобы `sub` приводился к `uuid` в `auth.uid()` и подходил к `profiles.id`, `group_members.user_id` и т.д.
4. **Таблицы Better Auth лежат в отдельной схеме `better_auth`** без грантов для `anon`/`authenticated`, то есть они **не видны через PostgREST**. Подключение по `DATABASE_URL` под отдельной ролью `better_auth_app` с `search_path = better_auth`.
5. **Профиль создаётся триггером в БД** на `better_auth."user"`, так же как сейчас на `auth.users`: атомарно и без гонок.
6. **Supabase Auth выключаем** после миграции (Auth → Providers: всё off, signups off), чтобы старым путём нельзя было получить токен.

---

## 2. Шаги

Каждый шаг — отдельный коммит; после каждого `npm run typecheck && npm test` зелёные.

### Шаг 1. Зависимости и env

```bash
npm i better-auth better-auth-telegram @better-auth/infra jose pg
npm i -D @better-auth/cli
```

`.env.example`: добавить:

```dotenv
# Better Auth
BETTER_AUTH_SECRET=            # openssl rand -base64 32
BETTER_AUTH_URL=https://your-app.vercel.app
BETTER_AUTH_API_KEY=           # ключ Better Auth Infrastructure (dash/sentinel)
DATABASE_URL=postgresql://better_auth_app:...@...pooler.supabase.com:6543/postgres

# Мост к Supabase (вариант A или B)
SUPABASE_JWT_SECRET=           # A: legacy HS256 secret
# SUPABASE_JWT_PRIVATE_KEY=    # B: PEM ES256, импортированный в Supabase
# SUPABASE_JWT_KID=

# Google OAuth (console.cloud.google.com → Credentials)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Telegram (@BotFather → /newbot, /setdomain)
TELEGRAM_BOT_TOKEN=
NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=

# SMS (провайдер для KZ/RU: Mobizon, SMSC.kz или Twilio)
SMS_PROVIDER=console           # console | mobizon | smsc | twilio
SMS_API_KEY=
SMS_SENDER=
```

`src/lib/env.ts`: геттеры `serverEnv.betterAuth*`, `serverEnv.databaseUrl()`, `serverEnv.supabaseJwt*`, `serverEnv.google*`, `serverEnv.telegram*`, `serverEnv.sms*` в стиле существующих `required(...)`.

### Шаг 2. Схема БД для Better Auth

Миграция `supabase/migrations/20261206000001_better_auth_schema.sql`:

- `create schema better_auth;` + роль `better_auth_app` (login, `search_path=better_auth`), гранты только на эту схему; `revoke all ... from anon, authenticated`.
- Таблицы. Сначала сгенерировать DDL через `npx @better-auth/cli generate` с итоговым конфигом (шаг 3), затем перенести вручную:
  - `user` (`id uuid pk`, `name`, `email unique`, `email_verified`, `image`, `created_at`, `updated_at`, **`phone_number unique`, `phone_number_verified`** (плагин phoneNumber), **`telegram_id`, `telegram_username`** (плагин telegram), **`locale`** (additionalField));
  - `session` (`token unique`, `user_id fk on delete cascade`, `expires_at`, `ip_address`, `user_agent`);
  - `account` (`provider_id`, `account_id`, `user_id fk`, `password`, OAuth-токены; unique `(provider_id, account_id)`);
  - `verification` (`identifier`, `value`, `expires_at`);
  - `rate_limit`, если rate limit хранится в БД (на Vercel памяти между инстансами нет).
- Индексы: `session(user_id)`, `account(user_id)`, `verification(identifier)`.

> Для единообразия с остальной схемой включаем в Better Auth snake_case-имена полей через `user.fields`, `session.fields` и т.д. Можно и оставить camelCase по умолчанию; главное, чтобы DDL совпадал с конфигом.

### Шаг 3. Конфиг Better Auth (сервер)

`src/lib/auth/server.ts` (`import "server-only"`):

```ts
export const auth = betterAuth({
  baseURL: serverEnv.betterAuthUrl(),
  secret: serverEnv.betterAuthSecret(),
  database: new Pool({ connectionString: serverEnv.databaseUrl(), max: 5 }),
  advanced: { database: { generateId: "uuid" }, cookiePrefix: "santa" },
  user: {
    additionalFields: { locale: { type: "string", required: false, defaultValue: "ru", input: true } },
    deleteUser: { enabled: true, beforeDelete: prepareAccountDeletion }, // см. шаг 9
  },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24, cookieCache: { enabled: true, maxAge: 300 } },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8, maxPasswordLength: 72,
    sendResetPassword: ({ user, url }) => sendAuthEmail("reset", user, url),
    password: { hash, verify },              // scrypt + fallback на bcrypt старых пользователей, шаг 10
  },
  emailVerification: {
    sendOnSignUp: true, autoSignInAfterVerification: true,
    sendVerificationEmail: ({ user, url }) => sendAuthEmail("verify", user, url),
  },
  socialProviders: {
    google: { clientId, clientSecret, prompt: "select_account",
              mapProfileToUser: (p) => ({ name: p.name }) },
  },
  account: { accountLinking: { enabled: true, trustedProviders: ["google", "email-password"] } },
  rateLimit: { enabled: true, storage: "database",
               customRules: { "/phone-number/send-otp": { window: 60, max: 3 },
                              "/sign-in/email": { window: 60, max: 5 } } },
  plugins: [
    phoneNumber({
      sendOTP: ({ phoneNumber, code }) => sendSms(phoneNumber, smsText(code)),
      otpLength: 6, expiresIn: 300, allowedAttempts: 5,
      signUpOnVerification: {
        getTempEmail: (phone) => `${phone.replace(/\D/g, "")}@phone.invalid`,
        getTempName: () => "Санта",
      },
      phoneNumberValidator: (p) => /^\+[1-9]\d{9,14}$/.test(p),   // E.164
    }),
    telegram({ botToken: serverEnv.telegramBotToken(), botUsername: publicEnv.telegramBot() }),
    dash({ apiKey: serverEnv.betterAuthApiKey() }),
    sentinel({ apiKey: serverEnv.betterAuthApiKey(),
               security: { credentialStuffing: { enabled: true, thresholds: { challenge: 3, block: 5 } } } }),
    nextCookies(),          // обязательно последним: Server Actions ставят cookie
  ],
});
```

Примечания:
- **Заглушки вместо e-mail.** Пользователи с телефоном и Telegram получают служебный e-mail на домене `.invalid` (RFC 2606, письма туда не уходят). Если плагин Telegram генерирует свой формат, сверить его и учесть в шаге 7.
- `sendAuthEmail` использует уже существующий `nodemailer`/SMTP из `src/lib/notifications/email.ts` и шаблоны на ru/kk/en (язык из `user.locale`).
- `sendSms` — новый модуль `src/lib/sms/` с интерфейсом `SmsSender` и реализациями `console` (dev), `mobizon`/`smsc`/`twilio`.

`src/app/api/auth/[...all]/route.ts`:

```ts
export const { GET, POST } = toNextJsHandler(auth);
```

`src/lib/auth/client.ts`:

```ts
export const authClient = createAuthClient({
  plugins: [phoneNumberClient(), telegramClient(), inferAdditionalFields<typeof auth>(), sentinelClient()],
});
```

### Шаг 4. Мост Better Auth → Supabase

`src/lib/supabase/token.ts` (server-only):

```ts
export async function mintSupabaseToken(userId: string, ttlSec = 600): Promise<string>
// jose SignJWT { sub, role: "authenticated", aud: "authenticated" } HS256 / ES256+kid
```

`src/lib/supabase/server.ts`, новая реализация:

```ts
export async function createClient() {
  const session = await getSession();             // cached auth.api.getSession({ headers })
  const token = session ? await mintSupabaseToken(session.user.id) : null;
  return createSupabaseClient<Database>(url, publishableKey, {
    accessToken: async () => token,              // null → anon, RLS отрежет
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
```

`src/app/api/supabase-token/route.ts`: `GET` → `{ token, expiresAt }` для текущей сессии, `Cache-Control: no-store`, 401 без сессии.

`src/lib/supabase/client.ts`:
- `createClient()` → `createBrowserClient(url, key, { accessToken: getCachedToken })`, где `getCachedToken` держит токен в памяти и запрашивает новый за ~60 с до `exp` (single-flight, чтобы параллельные вызовы не плодили запросы).
- `subscribeAsUser`: при опции `accessToken` Realtime берёт токен сам; `setAuth()` убираем, но перед `subscribe()` всё так же ждём первый токен.
- Загрузка аватара/фото (`profile/forms.tsx`, `exchange-forms.tsx`) работает без изменений через тот же клиент.

`src/lib/supabase/admin.ts` не меняется (service role).

### Шаг 5. Перенос FK, триггера и функций из `auth.users`

Миграция `20261206000002_auth_to_better_auth.sql`:

1. `alter table public.profiles drop constraint profiles_id_fkey, add foreign key (id) references better_auth."user"(id) on delete cascade;`
2. То же для `groups.created_by` (`on delete set null`).
3. `private.handle_new_user()` переписать под `better_auth."user"`: имя из `new.name` (или `split_part(email,'@',1)`, кроме `*.invalid`), `locale` из `new.locale`. Триггер `after insert on better_auth."user"`; старый триггер на `auth.users` удалить.
4. Триггер `after update of name on better_auth."user"` — по желанию: синхронизировать имя от Google при первом входе, только если профиль ещё с именем по умолчанию.
5. `claim_email_batch`: `join better_auth."user" u` и **`where u.email_verified and u.email not like '%.invalid'`**, чтобы не слать письма на заглушки.
6. `prepare_account_deletion` не меняется (вызывается из `beforeDelete`).
7. Доступ: функции `security definer` от `postgres` читают `better_auth`, а у `authenticated` прав на схему нет.
8. `npm run db:types`, проверить, что `database.types.ts` не тянет схему `better_auth` (она не в `api.schemas`).

### Шаг 6. Серверные хелперы: `src/lib/auth.ts`

```ts
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));
export const getCurrentUser = cache(async () => (await getSession())?.user ?? null);
export const requireUser = cache(async () => { /* как сейчас, но user из Better Auth,
  supabase = createClient() с мостом; profile из public.profiles */ });
export { safeNext };
```

Сигнатура `requireUser()` → `{ user, profile, supabase }` сохраняется, поэтому ~40 мест в `groups/*`, `profile/*`, `notifications/*`, `join/*` **не меняются**. Используемые поля `user`: `id`, `email` (на странице профиля скрывать, если `.invalid`).

### Шаг 7. Proxy (`src/proxy.ts`)

- Убрать `src/lib/supabase/proxy.ts`.
- Новый `src/proxy.ts`: оптимистичная проверка `getSessionCookie(request, { cookiePrefix: "santa" })` из `better-auth/cookies` + те же `PUBLIC_PATHS` и `sameSiteTarget`. Добавить в публичные `/api/auth` и `/verify-phone`, убрать `/auth`.
- Настоящая проверка остаётся в `requireUser()` (сервер) и RLS (БД). Это совпадает с текущим комментарием «only an optimistic check».

### Шаг 8. UI и Server Actions входа/регистрации

`src/app/(auth)/`:

| Страница | Что делает |
|---|---|
| `/login` | вкладки **E-mail / Телефон**; ниже кнопки **Google** и виджет **Telegram** |
| `/register` | e-mail + пароль + имя + согласие (как сейчас); телефон и соцсети регистрируют при первом входе |
| `/verify-phone` | ввод 6-значного кода, «отправить ещё раз» с таймером 60 с |
| `/forgot-password`, `/reset-password` | Better Auth `requestPasswordReset` / `resetPassword({ token })` |
| `/verify-email` (новая) | экран «проверьте почту» + повторная отправка |

`actions.ts`:
- `login` → `auth.api.signInEmail({ body, headers })`; коды ошибок `INVALID_EMAIL_OR_PASSWORD`, `EMAIL_NOT_VERIFIED`, `USER_ALREADY_EXISTS`, `PASSWORD_TOO_SHORT`, 429 → те же ключи `t.errors.*` (переписать `authErrorKey`).
- `register` → `auth.api.signUpEmail({ body: { name, email, password, locale, callbackURL: next } })`.
- `forgotPassword` → `auth.api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" } })`; ответ одинаковый для существующих и несуществующих адресов, как сейчас.
- `resetPassword` → `auth.api.resetPassword({ body: { newPassword, token } })`; `token` берётся из query.
- `sendPhoneOtp` / `verifyPhoneOtp` → `auth.api.sendPhoneNumberOTP` / `auth.api.verifyPhoneNumber`; нормализация номера в E.164 (по умолчанию +7).
- `logout` → `auth.api.signOut({ headers })`.
- После входа сохраняется логика переноса `profile.locale` в cookie `locale` (общий хелпер `afterSignIn(userId)`).

Клиентские компоненты (`forms.tsx`):
- `GoogleButton` → `authClient.signIn.social({ provider: "google", callbackURL: next, errorCallbackURL: "/login?error=oauth" })`.
- `TelegramButton` → `authClient.initTelegramWidget(...)` + `authClient.signInWithTelegram(data)`, затем `router.replace(next)`. Если в `/setdomain` нельзя прописать localhost, в dev работать через ngrok или cloudflared.
- Удалить `src/app/auth/callback/route.ts`: письма Better Auth ведут на `/api/auth/verify-email?token=…&callbackURL=…` и `/reset-password?token=…`.

i18n: новые ключи в `ru.ts`, `kk.ts`, `en.ts` (`auth.phone`, `auth.code`, `auth.sendCode`, `auth.resendIn`, `auth.orContinueWith`, `auth.google`, `auth.telegram`, `errors.invalid_otp`, `errors.otp_expired`, `errors.phone_taken`, `errors.oauth`, `errors.account_not_linked`).

### Шаг 9. Профиль: привязка способов входа и удаление аккаунта

`src/app/(app)/profile/`:
- Блок **«Способы входа»**: `authClient.listAccounts()`. Привязать Google — `authClient.linkSocial({ provider: "google" })`; Telegram — `authClient.linkTelegram(data)`; телефон — `sendPhoneNumberOTP` + `verifyPhoneNumber({ updatePhoneNumber: true })`; e-mail и пароль для пользователей с телефоном или Telegram — `changeEmail` + `setPassword` (server-only API). Отвязать — `unlinkAccount`/`unlinkTelegram`, нельзя убрать последний способ.
- `deleteAccount`: логика остаётся (фото, `prepare_account_deletion`, аватары), но `admin.auth.admin.deleteUser` заменяется на `auth.api.deleteUser({ body: {}, headers })` или прямое удаление из `better_auth."user"` через `beforeDelete`; каскад удалит `session`, `account` и `profiles`, а дальше всё как сейчас.
- `changePassword` (если есть в UI) → `auth.api.changePassword` с `revokeOtherSessions: true`.

### Шаг 10. Миграция существующих пользователей (если они есть в проде)

Скрипт `scripts/migrate-supabase-users.ts`, идемпотентный, запускается один раз сервис-ключом:

1. `auth.users` → `better_auth."user"` с **тем же `id`**; `email`, `email_verified = email_confirmed_at is not null`, `name` из `profiles.display_name`, `locale` из `profiles.locale`, `phone`, если был. Триггер профиля на время вставки отключить (`session_replication_role = replica`), потому что профили уже существуют.
2. `auth.users.encrypted_password` (bcrypt `$2a$`) → `better_auth.account(provider_id='credential', account_id=id, password=hash)`.
3. `auth.identities` provider `google` → `account(provider_id='google', account_id=provider_id)`.
4. Пароли: в `emailAndPassword.password.verify` сначала проверять scrypt (формат Better Auth); если хеш начинается с `$2`, проверять через `bcryptjs` и **перехешировать** в scrypt при успешном входе (`databaseHooks` или прямой update в `verify`).
5. Затем перенести FK (шаг 5) — в той же транзакции, что и копирование.
6. Активные сессии Supabase не переносим: все войдут заново.

Если реальных пользователей нет (хакатон), шаг 10 пропускаем и делаем `db reset`.

### Шаг 11. Тесты

- `tests/db/security.test.ts`: вместо `admin.auth.admin.createUser` + `signInWithPassword` вставлять пользователя в `better_auth."user"` (pg напрямую, это вызовет триггер профиля) и создавать клиент с `accessToken: () => mintSupabaseToken(id)`. Все проверки RLS остаются как есть, и это лучшая проверка, что мост работает.
- Новые unit-тесты (vitest, `src/`):
  - `mintSupabaseToken`: claims, `exp`, алгоритм;
  - нормализация и валидация телефона (`+7 701 …` → `+7701…`);
  - `authErrorKey` для кодов Better Auth;
  - `safeNext` (уже есть);
  - SMS-провайдер `console`.
- E2E (Playwright, по желанию): регистрация по e-mail с перехватом письма (вывод SMTP в лог), вход по телефону через провайдер `console`, редирект неавторизованного пользователя.

### Шаг 12. Настройка внешних сервисов (руками)

1. **Google Cloud** → OAuth consent screen → Credentials → Web client. Redirect URI: `https://<domain>/api/auth/callback/google` и `http://localhost:3000/api/auth/callback/google`.
2. **Telegram** → @BotFather: `/newbot`, `/setdomain <domain>`, взять токен.
3. **SMS-провайдер**: зарегистрировать отправителя (для KZ обязательна регистрация sender name), положить ключ.
4. **Supabase**: вариант A — скопировать legacy JWT secret; вариант B — импортировать свой ES256-ключ. Создать роль `better_auth_app` (миграция) и задать ей пароль в Dashboard. Отключить провайдеры Supabase Auth.
5. **Better Auth Infrastructure**: `BETTER_AUTH_API_KEY` (у вас уже есть) включает `dash()` (дашборд, аналитика, аудит) и `sentinel()` (защита от перебора и ботов).
6. **Vercel**: все новые env в Production и Preview; `BETTER_AUTH_URL` для превью = `https://$VERCEL_URL` (или `trustedOrigins` с маской превью-доменов).

### Шаг 13. Удаление старого кода и документация

- Удалить: `src/lib/supabase/proxy.ts`, `src/app/auth/callback/route.ts`, `auth`-секцию в `supabase/config.jsonc` (оставить `enabled: false`), `EmailOtpType` и все `supabase.auth.*` (`grep -r "supabase.auth" src` должен быть пустым).
- README: раздел «Авторизация», схема моста, список env.
- `privacy/page.tsx`: добавить, что храним номер телефона и Telegram ID/username, и для чего.

---

## 3. Безопасность (чек-лист)

- [ ] Таблицы `better_auth.*` недоступны через PostgREST (нет грантов `anon`/`authenticated`, схема не в `api.schemas`).
- [ ] Supabase JWT живёт ≤ 10 мин и подписан ключом, который знает только сервер; `/api/supabase-token` с `no-store`, только same-origin (проверять `Origin`/`Sec-Fetch-Site`).
- [ ] Supabase Auth выключен, поэтому другого пути получить `role=authenticated` нет.
- [ ] Rate limit на OTP (3/мин, 10/час на номер) + `sentinel` против SMS-pumping; ограничить страны в валидаторе (+7, +998, … по необходимости).
- [ ] Telegram: проверка HMAC-SHA256 и `auth_date` не старше 24 часов (делает плагин; `maxAuthAge` выставить явно).
- [ ] Account linking: автоматически связываем только с проверенным e-mail (Google — `email_verified`), Telegram связываем только вручную из профиля.
- [ ] Нет user enumeration в «забыли пароль» и при регистрации.
- [ ] `trustedOrigins` = только наш домен (и превью).
- [ ] Письма не уходят на `*.invalid`.
- [ ] `safeNext` используется для всех `callbackURL`.

## 4. Риски и открытые вопросы

| Риск | Что делаем |
|---|---|
| Новые проекты Supabase используют асимметричные JWT signing keys, legacy secret может быть отключён | Вариант B (импорт своего ES256-ключа) |
| `better-auth-telegram` — сторонний пакет, жёсткий peer `<1.8` | зафиксировать версии; при обновлении Better Auth проверять совместимость; fallback — свой маленький плагин (проверка HMAC + `internalAdapter.createSession`) |
| Supavisor в transaction mode не поддерживает session-level `SET` | `search_path` задаётся на роли (`alter role ... set search_path`), а не в соединении |
| Стоимость и доставляемость SMS в KZ | провайдер за интерфейсом; в dev — `console`; бюджетный лимит у провайдера |
| Пользователь без e-mail не получает уведомления | в профиле предлагать добавить e-mail; позже — уведомления в Telegram через того же бота (бонус) |
| Двойной запрос `getSession` в RSC | `cache()` + `session.cookieCache` |

## 5. Порядок выполнения и оценка

| # | Шаг | Оценка |
|---|---|---|
| 1 | Зависимости, env | 0.5 ч |
| 2 | Схема `better_auth` | 1 ч |
| 3 | Конфиг Better Auth + route handler + client | 1.5 ч |
| 4 | JWT-мост, серверный и браузерный клиенты | 2 ч |
| 5 | FK, триггер, `claim_email_batch` | 1 ч |
| 6–7 | `lib/auth.ts`, proxy | 1 ч |
| 8 | UI входа/регистрации (4 способа) + i18n | 4 ч |
| 9 | Профиль: привязки, удаление | 2 ч |
| 10 | Миграция пользователей (если нужна) | 2 ч |
| 11 | Тесты | 2 ч |
| 12–13 | Внешние сервисы, чистка, README | 1 ч |

**Критерий готовности:** `grep -r "supabase.auth" src tests` пуст; `npm run typecheck`, `npm test`, `npm run test:db` зелёные; вручную проходят все 4 способа входа, привязка в профиле, сброс пароля, удаление аккаунта, Realtime-чат и колокольчик уведомлений, загрузка аватара и фото подарка.
