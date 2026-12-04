import type { MetadataRoute } from "next";
import { getDictionary } from "@/i18n";

export default function manifest(): MetadataRoute.Manifest {
  const t = getDictionary();
  return {
    name: t.meta.title,
    short_name: t.brand,
    description: t.meta.description,
    start_url: "/groups",
    display: "standalone",
    background_color: "#0b2318",
    theme_color: "#0b2318",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
