import type { MetadataRoute } from "next";
import { getSiteSettings } from "@/lib/site-settings";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  let name = process.env.NEXT_PUBLIC_SITE_NAME || "Staffroom";
  try {
    name = (await getSiteSettings()).name;
  } catch {
    // Keep the environment fallback when the database is unavailable.
  }

  return {
    id: "/",
    name,
    short_name: name.slice(0, 12),
    description: "A calm, focused home for school staff communication.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fbfcfa",
    theme_color: "#18353d",
    icons: [
      { src: "/icons/staffroom-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/staffroom-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/staffroom-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
