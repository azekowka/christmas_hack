/**
 * Marker cookie: this browser opened the app from Telegram, so the layout loads
 * the Mini App script on every page (Back button, colours, links).
 * Plain module: a constant exported from a "use client" file is a client
 * reference in server components, not the string.
 */
export const TELEGRAM_COOKIE = "tg";
