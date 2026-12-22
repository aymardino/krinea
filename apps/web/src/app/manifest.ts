import type { MetadataRoute } from "next";

/** What the browser reads to install Krinea as an app (D-74): it opens on the reviews, in a
 *  window of its own. The locale is not in the address: the cookie of the last visit picks it. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: "Krinea",
    short_name: "Krinea",
    description: "Systematic reviews: screening, extraction and PRISMA.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#f6f5f2",
    theme_color: "#2459a9",
    categories: ["education", "productivity"],
    icons: [
      { src: "/brand/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/app-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
