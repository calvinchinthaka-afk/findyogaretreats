// All settings come from environment variables (Vercel → Project → Settings → Environment Variables).
// See .env.example for the full list.
import { clampRates } from "./money.ts";

// Pasted keys sometimes carry labels or spaces: keep just the key itself.
const key = (v: string | undefined) => {
  const t = (v ?? "").trim();
  return t.match(/sb_secret_[A-Za-z0-9_-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+/)?.[0] ?? t;
};

const num = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);

export const env = {
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  supabaseServiceKey: key(process.env.SUPABASE_SERVICE_ROLE_KEY),
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  stripeConnectWebhookSecret: process.env.STRIPE_CONNECT_WEBHOOK_SECRET || "",
  resendApiKey: process.env.RESEND_API_KEY || "",
  emailFrom: process.env.EMAIL_FROM || "FindYogaRetreats <hello@findyogaretreats.com>",
  supportEmail: process.env.SUPPORT_EMAIL || "",
  moderatorEmails: (process.env.MODERATOR_EMAILS || "").split(",").map((s) => s.trim()).filter(Boolean),
  rates: clampRates({
    commission: num(process.env.COMMISSION_RATE, 0.12),
    intlCardFee: num(process.env.INTL_CARD_FEE_RATE, 0.02),
    holdbackPct: num(process.env.PAYOUT_HOLDBACK_PCT, 0.15),
    maxHoldDays: num(process.env.MAX_HOLD_DAYS, 85),
    complaintWindowDays: 3, // the third day, so a full 48 hours have passed whatever time the retreat ends
  }),
  referralCommissionRate: num(process.env.REFERRAL_COMMISSION_RATE, 0.06),
  cronSecret: process.env.CRON_SECRET || "",
  previewMode: process.env.NEXT_PUBLIC_PREVIEW_MODE !== "false",
  // Demo logins: one-click sign-in as the demo guest or host.
  demoLogins: process.env.DEMO_LOGINS === "true",
  // The demo moderator and admin too. They can read real messages: never on the live site.
  demoStaff: process.env.DEMO_LOGINS === "true" && process.env.DEMO_STAFF_LOGINS === "true",
  // Gift vouchers: off until the owner has settled the terms. Needs database update 0020 first.
  giftVouchers: process.env.GIFT_VOUCHERS === "true",
  gaId: process.env.NEXT_PUBLIC_GA_ID || "",
};

export const isConfigured = {
  supabase: () => Boolean(env.supabaseUrl && env.supabaseAnonKey && env.supabaseServiceKey),
  stripe: () => Boolean(env.stripeSecretKey),
  email: () => Boolean(env.resendApiKey),
};
