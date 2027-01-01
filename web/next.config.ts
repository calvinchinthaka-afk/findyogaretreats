import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers.ts";

const config: NextConfig = {
  poweredByHeader: false,
  // Old prototype URLs (/about.html) keep working.
  async redirects() {
    return [
      // One address for search engines: www goes to the main site.
      { source: "/:path*", has: [{ type: "host", value: "www.findyogaretreats.com" }], destination: "https://findyogaretreats.com/:path*", permanent: true },
      // Prototype pages that the real ones replaced.
      { source: "/teacher", destination: "/teachers", permanent: true },
      { source: "/teacher.html", destination: "/teachers", permanent: true },
      { source: "/retreat", destination: "/search", permanent: true },
      { source: "/retreat.html", destination: "/search", permanent: true },
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/host-dashboard.html", destination: "/host", permanent: true },
      { source: "/host-dashboard", destination: "/host", permanent: true },
      { source: "/booking.html", destination: "/search", permanent: true },
      { source: "/article", destination: "/journal", permanent: true },
      { source: "/become-a-host", destination: "/for-hosts", permanent: false },
      { source: "/:page(saved|favourites|favorites)", destination: "/wishlist", permanent: false },
      { source: "/destinations/bali", destination: "/destination", permanent: false },
      { source: "/advertise", destination: "/magazine/advertise", permanent: true },
      { source: "/:page((?!offline)[a-z0-9-]+).html", destination: "/:page", permanent: true },
    ];
  },
  // Styles and scripts named with their release (see lib/asset.ts) never change, so browsers needn't ask again on every page.
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", process.env.NODE_ENV === "development") },
      { source: "/assets/:path*", has: [{ type: "query", key: "v" }], headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  images: { unoptimized: true },
  // Content pages are read from content/*.json at request time; ship them with the server code.
  outputFileTracingIncludes: { "/**": ["./content/**"], "/api/places": ["./data/*.gz"], "/host/**": ["./data/*.gz"] },
};

export default config;
