import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // No framing except by Telegram Web, which shows the Mini App in an iframe
  // (phones and Telegram Desktop open it in their own web view).
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'self' https://web.telegram.org https://webk.telegram.org https://webz.telegram.org",
  },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  // Every page here is personal and auth-gated, so we use classic dynamic
  // rendering (cookies() opts a route into per-request rendering).
  poweredByHeader: false,
  // The Better Auth dashboard probes /api/auth/… and refuses to follow a 308 to the slash-less URL;
  // Better Auth ignores the trailing slash itself (advanced.skipTrailingSlashes).
  skipTrailingSlashRedirect: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
