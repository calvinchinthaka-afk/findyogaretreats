# FindYogaRetreats web app: setup guide

`web/` is the real marketplace (Next.js on **Vercel**, **Supabase** for the database and sign-in, **Stripe Connect** for payments, **Resend** for email). This guide gets you from nothing to a working preview with demo logins, then to launch.

## What's built (Phase 0–1, plus a first version of later features)

| Area | What works |
|---|---|
| Guests | Sign-up (name, country, language), Google sign-in, search by destination/type/month/budget, compare up to 3, wishlist, retreat pages with the refund table in pounds, checkout, 72-hour cooling-off, pay balance, cancel with automatic refund, pre-arrival form, mobile schedule, messages, profile with privacy choices |
| Money | Deposit at booking, balance 30 days before (or on arrival), full payment inside 30 days, 12% commission + 2% international card top-up, referral and founding-host rates, payouts released at the start with a 15% hold-back until 48h after the end, 85-day maximum hold, reversals after refunds |
| Hosts | Sign-up, five-step verification (Stripe ID and bank, certificate, insurance, venue call), venues and rooms, listings with moderation versions (the last approved version stays live), dates and prices, room choices, guest board per date (payments, drag-and-drop rooms, food, arrivals, private notes, finance, print, CSV), schedule builder (A4 folded in half or three, A5 booklet, mobile), payouts, merch designer, referral link, Instagram-style profile, teacher page with story |
| Moderators | Review queue, listing changes compared with the live version and automatic contact-detail flags, verification checks with private documents, host trust/commission/suspension, bookings and escrow with holds and refunds, community moderation, magazine editor, merch approval, contact inbox, team roles |
| Community and magazine | Q&A board with topics, votes, accepted answers, verified-guest and host badges, retreat questions on listings, SEO pages; magazine with articles and featured hosts |
| Safety | Contact details blocked in messages before booking (logged to the host's risk score), scanning of listings, schedules and merch, no personal data in emails, hosts lose access to guest details 30 days after the retreat |

Not built yet (need outside services or later phases): WhatsApp and push notifications, Emily’s full AI (needs ANTHROPIC_API_KEY in Vercel; voice uses the browser), the three Retreat Leader Academy courses, AI writing assistant and translation, local-currency display, print partners (booklet and merch orders are recorded but not sent), complaints and Safe Exit, travel alerts, courses, retreat cards, mystery tests. Reels and video are next: see the to-do list below.

## To do

### Cloudflare Stream: Instagram-style reels and video

**Why Cloudflare Stream:** it stores, encodes and plays video worldwide. It makes phone-friendly versions automatically, so reels start quickly on mobile. The spec names it (or Mux). Pricing is per minute stored and per minute watched. Check current prices at cloudflare.com/products/cloudflare-stream.

**What we'll build with it** (spec 5.5 and 5.7):
- **Host reels:** vertical videos up to about 60 seconds, uploaded from the host dashboard straight to Cloudflare. They don't pass through our server.
- **A Reels tab on host and teacher profiles:** autoplays muted and plays full screen when tapped.
- **Reels on retreat pages and a swipeable discover feed:** like Instagram, one video per screen.
- **Moderation before anything goes live:** a person checks every reel, using the moderation states already in the `media` table. Automatic checks for on-screen text, QR codes, links and spoken contact details come later (spec 5.7).
- **Teacher story videos:** an answer recorded on video becomes a reel.

**What you need to do:**
1. **Create the account:** create a Cloudflare account (or use an existing one) and turn on **Stream** (paid add-on).
2. **Find the Account ID:** Cloudflare → **Stream** shows it.
3. **Create an API token:** **My Profile → API Tokens** → create a token with the **Stream: Edit** permission only.
4. **Add the settings to Vercel:** add them as `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_STREAM_TOKEN` (the token is secret, so paste it yourself).
5. **Set up the webhook:** we'll add one so Cloudflare tells the site when a video has finished processing.

**How it will work:**
1. The host taps **Add reel**.
2. The site asks Cloudflare for a one-time upload link.
3. The phone uploads directly to Cloudflare.
4. When processing finishes, the reel appears in the moderators' queue.
5. Once approved, it shows on the profile, the listing and the feed.

Video is never served from our own servers.


---

## Where things stand (1 December 2026)

- **Supabase: done.** Project `findyogaretreats` (ref `dxouivbmhmiyjqrascfn`, London) has migrations 0001–0011 applied. The live site moved to it on 29 December 2026. The free plan allows two projects, so **ratedfixers was paused** to make room. Restore it from the Supabase dashboard when you need it (it holds 2 of your free slots).
- **Vercel: not done yet.** Pick one way:
  - **From GitHub (redeploys on every push):**
    1. GitHub → Settings → Applications → Vercel → Configure → add the `findyogaretreats` repository.
    2. Vercel → Add New Project → import it with Root Directory `web`.
  - **From this Mac:** run `npx vercel login`, then `npx vercel --prod` inside `web/`.
- **Vercel environment variables** to add:

  | Name | Value |
  |---|---|
  | `NEXT_PUBLIC_SUPABASE_URL` | `https://dxouivbmhmiyjqrascfn.supabase.co` |
  | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the publishable key from Supabase → Project Settings → API Keys |
  | `SUPABASE_SERVICE_ROLE_KEY` | the secret key from the same page. **Keep it private.** Or connect the Supabase integration in Vercel, which adds these for you. |
  | `NEXT_PUBLIC_SITE_URL` | your Vercel address, later `https://findyogaretreats.com` |
  | `DEMO_LOGINS` | `true` (example guest and host only). Never add `DEMO_STAFF_LOGINS` here: it opens the example moderator and admin, who can read real messages. |
  | `NEXT_PUBLIC_PREVIEW_MODE` | `true` |

- **After the first deploy:**
  1. **Sign-in links:** Supabase → Authentication → URL Configuration. Set Site URL to the Vercel address and add `<address>/auth/callback` to Redirect URLs.
  2. **Load the sample retreats and demo accounts (once):** `curl -X POST https://<address>/api/demo/load`. It only works while `DEMO_LOGINS=true`, and after the first run only an admin can re-run it.
  3. **Hourly jobs:** in the Supabase SQL editor, run `supabase/migrations/0009_scheduled_jobs.sql`, changing `https://findyogaretreats.com` to your address if the domain hasn't moved yet. The cron secret is generated inside the database, so there's nothing to copy.
  4. **Domain:** add `findyogaretreats.com` in Vercel → Domains and change the records at one.com (section 7).

## 1. Supabase

1. Create a project at supabase.com (region **London**).
2. **SQL Editor**: run these files in order:
   1. `supabase/migrations/0001_core.sql`
   2. `supabase/migrations/0002_later_phases.sql`
   3. `supabase/migrations/0003_magazine_community_merch.sql`
   4. `supabase/seed.sql` (the 18 sample retreats from the preview)
   5. `supabase/migrations/0009_scheduled_jobs.sql`: first replace `REPLACE-WITH-YOUR-CRON_SECRET` with your `CRON_SECRET`.
3. **Project Settings → API**: copy the URL, the anon key and the service_role key (the last one is secret).
4. **Authentication → URL Configuration**:
   - Site URL: your site address.
   - Redirect URLs: add `https://YOUR-SITE/auth/callback` and `http://localhost:3000/auth/callback`.
5. **Authentication → Providers → Google** (optional).
6. **Authentication → SMTP**: use Resend (step 3), otherwise Supabase only sends a few emails an hour.

## 2. Vercel

1. vercel.com → sign in with GitHub → **Add New → Project** → `findyogaretreats` → **Root Directory: `web`**.
2. Add the variables from `.env.example`. For a **demo preview**:
   - Set `DEMO_LOGINS=true`.
   - Leave the Stripe keys empty, so payments are simulated.
3. Deploy. Try the `….vercel.app` address first.

## 3. Demo logins and data (preview only)

On your computer, in `web/`:

```bash
cp .env.example .env.local   # fill in the Supabase values and DEMO_PASSWORD
npm install
npm run demo
```

Or, on the deployed site, POST to `/api/demo/load`. This creates the accounts below. Demo accounts have no password: sign in with the one-click demo buttons. Setting `DEMO_PASSWORD` before `npm run demo` gives them one. It also adds bookings, payments, payouts, reviews, a schedule, messages (including one blocked message), community posts, five magazine articles and merch. With `DEMO_LOGINS=true`, `/signin` shows one-click **Guest / Host / Moderator / Admin** buttons.

| Role | Email |
|---|---|
| Admin | admin@demo.findyogaretreats.com |
| Moderator | moderator@demo.findyogaretreats.com |
| Hosts | host1@ (Sari, Bali, trusted, founding 8%), host2@ (Inês, Algarve), host3@ (Eleni, Corfu, new) |
| Guests | guest1@ … guest9@ (all @demo.findyogaretreats.com) |

The example moderator and admin only open when `DEMO_STAFF_LOGINS=true` is also set. Use that on a copy with no real data, never on the live site.

The demo hosts' bookings appear on each guest board. Open **Host → Bookings & guests → the upcoming date**.

## 4. Stripe Connect (real payments)

1. **Create the account:** create a Stripe account in **test mode**, then under **Connect** choose **Marketplace** with **Express** accounts.
2. **Add two webhooks:** in **Developers → Webhooks**, add `https://YOUR-SITE/api/stripe/webhook` twice. Each one has its own secret.
   - Events on **your account**: `checkout.session.completed`, `checkout.session.expired`, `charge.dispute.created` (secret: `STRIPE_WEBHOOK_SECRET`)
   - Events on **connected accounts**: `account.updated` (secret: `STRIPE_CONNECT_WEBHOOK_SECRET`)
3. **Add the keys to Vercel:** add `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_CONNECT_WEBHOOK_SECRET`, and turn `DEMO_LOGINS` off for the real site.
4. **Test it:**
   - Host: **Payouts → Set up payouts**.
   - Moderator: approve the host's checks and the listing.
   - Guest: book with card `4242 4242 4242 4242`. To test an international card, use `4000 0082 6000 0000` (a UK card) against `4000 0000 0000 0077`.

## 5. Resend (email)

1. Add the domain `findyogaretreats.com` and put the DNS records it shows at one.com.
2. Create an API key and set it as `RESEND_API_KEY`.

## 6. Make yourself admin

Sign up, then in the Supabase SQL Editor run:

```sql
update public.profiles set roles = array['guest','admin'] where email = 'YOUR-EMAIL';
```

## 7. Move the domain to Vercel

1. In Vercel → **Domains**, add `findyogaretreats.com` and `www`.
2. At one.com, replace the four GitHub `A` records and the `www` CNAME with the values Vercel shows. Leave the MX (email) records alone.
3. In GitHub → Pages, remove the custom domain.

## 8. Before launch

- [ ] Get a lawyer to sign off: intermediary (not package organiser) status, terms, cooling-off, holding funds, GDPR.
- [ ] Move Stripe to live mode, set `DEMO_LOGINS=false`, and delete the demo and sample data:
  ```sql
  delete from public.hosts where is_sample;
  ```
  Then delete the demo users in Authentication → Users.
- [ ] Set `NEXT_PUBLIC_PREVIEW_MODE=false`.
- [ ] Turn on Supabase backups and upgrade Vercel to Pro (commercial use).

## Checks

```bash
npm test        # money rules, scanner, database privacy and overbooking, demo data
npm run build
```

- **`npm test`** checks the money rules (refunds, cooling-off, fees, balance dates, payout dates) and the contact-detail scanner. It also runs the real SQL in an in-memory Postgres to check overbooking and that hosts lose access after 30 days. Finally, it runs the demo script twice to confirm it can safely be re-run.
- **`npm run build`** checks the production build.

## Where things are

| Path | What |
|---|---|
| `lib/money.ts`, `lib/policy.ts`, `lib/pricing.ts` | Fees, payouts, refunds, cooling-off, balance dates (pure, tested) |
| `lib/bookings.ts` | Checkout, webhook handling, refunds, payout release, scheduled emails |
| `lib/emails.ts` | Every email (no guest personal data) |
| `lib/scan.ts` | Contact-detail and "book direct" scanner |
| `lib/board.ts`, `components/GuestBoard.tsx` | Host guest board |
| `lib/schedule.ts`, `components/Schedule*.tsx` | Schedule builder |
| `app/api/cron/run` | Hourly job (Supabase pg_cron calls it) |
| `scripts/demo.mjs`, `scripts/make_seed.py` | Demo data, sample retreats |
| `content/*.json` | Content pages exported from `../src` by `python3 ../build.py --web` |
