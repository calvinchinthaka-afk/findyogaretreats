// All settings come from environment variables (Vercel → Project → Settings → Environment Variables).
// See .env.example for the full list.
export const env = {
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  resendApiKey: process.env.RESEND_API_KEY || "",
  emailFrom: process.env.EMAIL_FROM || "FindYogaRetreats <hello@findyogaretreats.com>",
  supportEmail: process.env.SUPPORT_EMAIL || "",
  moderatorEmails: (process.env.MODERATOR_EMAILS || "").split(",").map((s) => s.trim()).filter(Boolean),
  commissionRate: Number(process.env.PLATFORM_COMMISSION_RATE || "0.12"),
  releaseDelayDays: Number(process.env.ESCROW_RELEASE_DELAY_DAYS || "1"),
  cronSecret: process.env.CRON_SECRET || "",
  previewMode: process.env.NEXT_PUBLIC_PREVIEW_MODE !== "false",
  gaId: process.env.NEXT_PUBLIC_GA_ID || "",
};

export const isConfigured = {
  supabase: () => Boolean(env.supabaseUrl && env.supabaseAnonKey && env.supabaseServiceKey),
  stripe: () => Boolean(env.stripeSecretKey),
  email: () => Boolean(env.resendApiKey),
};
