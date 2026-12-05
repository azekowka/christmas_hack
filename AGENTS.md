<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project notes

- Commands: `npm run typecheck`, `npm run lint`, `npm test` (unit, `src/**`), `npm run test:db` (RLS tests, needs the local stack: `npx supabase start`). Run `npx next typegen` once after a fresh clone, or `tsc` fails on `PageProps`.
- `.env.local` holds the **production** Supabase keys. `tests/db/*` and `scripts/seed-local.mjs` load it, so for local runs put the local stack's values in the process env (they win over `.env.local`), e.g. `scripts/dev-local.ps1` (dev server on :3100 against local Supabase and local Better Auth tables; once after `supabase db reset` run `alter role better_auth_app password 'localdev'`; also in `.claude/launch.json` as `dev-local-supabase`).
- Local test users: `node scripts/seed-local.mjs` (with the local env, dev server running) creates `santa1..3@example.test` / `Passw0rd-santa` and a drawn group "Офис Алматы".
- AI: `ANTHROPIC_API_KEY` (server only). Without it the gift swipe works on the curated bank and AI buttons say AI is off. Model and the single call seam: `src/lib/ai/claude.ts`; prompts: `src/lib/ai/gifts.ts`; AI limits (per user per hour by kind, 1000 calls/day for the whole app) live in the SQL function `take_ai_slot` (migration `20261206000001`); every call goes through `withAi` in `src/lib/gifts/ai-service.ts`.
- DB tests refuse to run unless `NEXT_PUBLIC_SUPABASE_URL` is the local stack. Since `.env.local` is prod, set the local values in the shell (they win).
- Format prices/dates shown by client components on the server: browsers lack `kk` Intl data and format differently, which breaks hydration.
- Decisions and their reasons: `agents/decisions.md`.
