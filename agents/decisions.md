# Decisions

## 2026-12-05 — Gift swipe + AI gift ideas
- Deck = curated bank (`src/lib/gifts/bank.ts`, 80 cards, KZT prices converted to the group currency) + AI cards. The bank makes the feature free, instant and usable without a key; AI adds personal cards after 6 swipes and when the deck runs low (max 6 refills per visit).
- Weights: superlike +3, like +1, dislike −1 per category (`src/lib/gifts/deck.ts`). The deck pulls liked categories forward without repeating one category three times in a row.
- Privacy follows the wishlist model: swipes and the note (`wishlists.swipe_summary`) are readable by the owner and their Santa only; AI idea runs (`gift_idea_runs`) only by the Santa who made them, only while the pair exists. The recipient never sees the ideas.
- Every AI call takes a slot from `take_ai_slot()` (security definer, advisory lock): per-user hourly limits by kind plus a whole-app cap of 1000/day, to protect the shared key. Users cannot insert or delete `ai_requests` rows; the daily purge drops rows older than 2 days.
- AI swipe cards come from a route handler (`/api/groups/[id]/gift-cards`), not a server action: the browser runs server actions one at a time, so a slow AI call blocked saving swipes. The route checks same-origin and JSON content type.
- Model: `claude-opus-5-5` with structured outputs and server-side refusal fallbacks (`fallbacks: "default"`); effort `low` for cards and the note (speed), `medium` for Santa ideas.
