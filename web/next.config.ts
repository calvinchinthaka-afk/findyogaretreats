import type { NextConfig } from "next";

const config: NextConfig = {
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
      { source: "/advertise", destination: "/magazine/advertise", permanent: true },
      { source: "/:page((?!offline)[a-z0-9-]+).html", destination: "/:page", permanent: true },
    ];
  },
  images: { unoptimized: true },
  // Content pages are read from content/*.json at request time; ship them with the server code.
  outputFileTracingIncludes: { "/**": ["./content/**"] },
};

export default config;
