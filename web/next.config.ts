import type { NextConfig } from "next";

const config: NextConfig = {
  // Old prototype URLs (/about.html) keep working.
  async redirects() {
    return [
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/host-dashboard.html", destination: "/host", permanent: true },
      { source: "/host-dashboard", destination: "/host", permanent: true },
      { source: "/booking.html", destination: "/search", permanent: true },
      { source: "/article", destination: "/journal", permanent: true },
      { source: "/advertise", destination: "/magazine/advertise", permanent: true },
      { source: "/magazine/:slug", destination: "/journal/:slug", permanent: true },
      { source: "/:page((?!offline)[a-z0-9-]+).html", destination: "/:page", permanent: true },
    ];
  },
  images: { unoptimized: true },
  // Content pages are read from content/*.json at request time; ship them with the server code.
  outputFileTracingIncludes: { "/**": ["./content/**"] },
};

export default config;
