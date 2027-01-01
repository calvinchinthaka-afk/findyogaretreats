// Told to the browser with every page. Even if something slipped past our forms, the browser would refuse to load it.
export function securityHeaders(store: string, dev = false): { key: string; value: string }[] {
  const google = "https://www.googletagmanager.com https://*.google-analytics.com", live = store.replace(/^http/, "ws");
  const rules = {
    "default-src": "'self'",
    "img-src": `'self' data: blob: ${store} https://images.unsplash.com ${google}`,
    "media-src": "'self' blob:",
    "font-src": "'self' data:",
    "style-src": "'self' 'unsafe-inline'",
    "script-src": `'self' 'unsafe-inline' https://www.googletagmanager.com${dev ? " 'unsafe-eval'" : ""}`,
    "connect-src": `'self' ${store} ${live} ${google} https://*.analytics.google.com${dev ? " ws:" : ""}`,
    "frame-src": "https://www.youtube-nocookie.com https://player.vimeo.com https://maps.google.com https://www.google.com",
    "worker-src": "'self'",
    "form-action": `'self' ${store} https://accounts.google.com https://*.stripe.com`,
    "object-src": "'none'",
    "base-uri": "'self'",
    "frame-ancestors": "'self'",
  };
  return [
    { key: "Content-Security-Policy", value: Object.entries(rules).map(([k, v]) => `${k} ${v.replace(/\s+/g, " ").trim()}`).join("; ") },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
  ];
}
