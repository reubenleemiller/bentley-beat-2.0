import type { MetadataRoute } from "next";
import { getSiteSettings } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  let name = process.env.NEXT_PUBLIC_SITE_NAME || "Staffroom";
  let logoUrl = process.env.NEXT_PUBLIC_SITE_LOGO_URL || "";
  let logoVersion = "0";
  try {
    const settings = await getSiteSettings();
    name = settings.name;
    logoUrl = settings.logoUrl;
    logoVersion = settings.updatedAt ? new Date(settings.updatedAt).getTime().toString() : logoVersion;
  } catch {
    // Keep the environment fallback when the database is unavailable.
  }
  const appIcon = logoUrl ? `/api/site-logo?icon=1&v=${encodeURIComponent(logoVersion)}` : "";

  return {
    id: "/",
    name,
    short_name: name.slice(0, 12),
    description: "A calm, focused home for school staff communication.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    background_color: "#fbfcfa",
    theme_color: "#18353d",
    icons: appIcon
      ? [
          { src: appIcon, sizes: "512x512", type: "image/png", purpose: "any" },
          { src: appIcon, sizes: "512x512", type: "image/png", purpose: "maskable" },
        ]
      : [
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
