import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FindYogaRetreats",
    short_name: "Yoga Retreats",
    description: "Find and book yoga retreats with honest prices and plain-number cancellation terms.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f1e9",
    theme_color: "#23402f",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
