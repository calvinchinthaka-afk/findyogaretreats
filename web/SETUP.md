# FindYogaRetreats live site: setup guide

`web/` is the real marketplace: accounts, hosts, retreat listings, moderation, bookings and payments. It runs on **Vercel** and uses three services:

| Service | What it does | Cost to start |
|---|---|---|
| **Supabase** | Database, sign-in (email + Google), retreat photo storage | Free tier |
| **Stripe Connect** | Guest payments, money held until the retreat starts, payouts to hosts, refunds | No monthly fee; per-payment fees |
| **Resend** | Emails: booking confirmations, moderator alerts, contact form | Free up to 3,000 emails a month |
| **Vercel** | Runs the site and the daily payout job | Hobby is free, but commercial sites need **Pro** |

Do the steps in order. Use **test mode** everywhere until you've tried a full booking yourself.

---

## 1. Supabase (database and sign-in)

1. Create a project at supabase.com. Pick the **London (eu-west-2)** region.
2. **SQL Editor** → New query → paste all of `supabase/migrations/0001_init.sql` → **Run**.
3. **Project Settings → API**: copy the *Project URL*, the *anon public* key and the *service_role* key. These go in Vercel in step 5. **Keep the service_role key secret.**
4. **Authentication → URL Configuration**
   - Site URL: `https://findyogaretreats.com`
   - Redirect URLs: add `https://findyogaretreats.com/auth/callback` and `http://localhost:3000/auth/callback`
5. **Authentication → Sign In / Providers → Google** (optional but recommended): follow Supabase's guide to create a Google OAuth client, then paste its ID and secret.
6. **Authentication → Emails → SMTP Settings**: turn on custom SMTP using Resend's details (step 3). Without this, Supabase only sends a few sign-up emails an hour.

## 2. Stripe Connect (payments and escrow)

1. Create a Stripe account for the business (UK). Stay in **Test mode** for now.
2. **Connect → Get started**: choose *Marketplace*, with **Express** accounts for hosts. Fill in the platform profile.
3. **Developers → API keys**: copy the *Secret key* (`sk_test_…`).
4. **Developers → Webhooks → Add endpoint**
   - URL: `https://findyogaretreats.com/api/stripe/webhook`
   - Events: `checkout.session.completed`, `checkout.session.expired`, `charge.dispute.created`, and **`account.updated` from Connected accounts**
   - Copy the *Signing secret* (`whsec_…`).
5. **Settings → Branding**: add the logo and colours so Checkout looks like the site.

### How the money moves

1. The guest pays FindYogaRetreats through Stripe Checkout: a deposit, or the full price if the retreat is close. For "request to book" retreats the card is only **held** until the host accepts (6 days at most).
2. The money stays in the FindYogaRetreats Stripe balance. Hosts can't access it.
3. The balance is paid the same way before its due date. Guests get reminder emails with a "Pay balance" link.
4. Every morning the job at `/api/cron/daily` pays each host their share, minus commission. It does this `ESCROW_RELEASE_DELAY_DAYS` (default 1) after the retreat starts.
5. Moderators can **put a booking on hold** to stop that payout. A card dispute puts it on hold automatically.
6. Cancellations refund the guest by the policy they agreed to at checkout. If a host or moderator cancels, the guest gets a full refund.

Commission is `PLATFORM_COMMISSION_RATE` (default 12%). Moderators can give individual hosts a different rate on the host's page, for example for founding hosts.

> **Ask an adviser before launch.** Holding customer money until a service is delivered can count as a regulated payment service in the UK. With Stripe Connect, Stripe holds the funds as the regulated provider, which is the standard set-up for marketplaces. Still, ask an accountant or solicitor to check your terms and confirm Stripe's rules for your case. Two things to cover:
>
> - **Holding times:** how long funds can be held for bookings made many months ahead.
> - **Host countries:** Stripe supports payouts to hosts in many, but not all, countries. Check Stripe's list for places like Indonesia.

## 3. Resend (email)

1. Create an account at resend.com → **Domains → Add** `findyogaretreats.com`.
2. Add the DNS records Resend shows at one.com (DNS settings), then click **Verify**. These records don't affect the website or your existing email.
3. **API Keys → Create**: copy the key (`re_…`).
4. **Supabase SMTP settings** (step 1.6):
   - Host: `smtp.resend.com`
   - Port: `465`
   - User: `resend`
   - Password: your Resend API key
   - Sender: `hello@findyogaretreats.com`

## 4. Try it on your computer (optional)

```bash
cd web
cp .env.example .env.local   # then fill in the values
npm install
npm run dev
```

Open http://localhost:3000. To receive Stripe webhooks locally, install the Stripe CLI and run `stripe listen --forward-to localhost:3000/api/stripe/webhook`. The booking page also confirms payments itself when the guest returns from Stripe.

## 5. Vercel (hosting)

1. Sign in to vercel.com with GitHub → **Add New → Project** → import `findyogaretreats`.
2. Set **Root Directory** to `web`.
3. Add every variable from `.env.example` under **Environment Variables**. Set `NEXT_PUBLIC_SITE_URL=https://findyogaretreats.com`, and set `CRON_SECRET` to a long random string.
4. **Deploy.** Check the `….vercel.app` address works before moving the domain.

## 6. Make yourself an admin

1. Create an account on the live site with your email.
2. In Supabase **SQL Editor**, run:

```sql
update public.profiles set role = 'admin' where email = 'YOUR-EMAIL';
```

3. Open `/moderate`. From **Moderators** you can add other people by email. Everyone with the moderator or admin role is emailed about new hosts and retreats to review. You can also list extra inboxes in `MODERATOR_EMAILS`.

## 7. Test a full booking (still in test mode)

1. **Become a host:** in a second browser, sign up with another email and go to **List your retreat → Create host account**.
2. **Set up payouts:** Host dashboard → **Payouts → Set up payouts with Stripe**. Use Stripe's test data: phone `000 000 0000`, code `000000`, and the test bank details shown on the page.
3. **Add a retreat:** **Retreats → New retreat**. Add photos, a room, a date, then **Submit for review**. You should get the moderator email.
4. **Approve:** as admin, open `/moderate` → approve the host, then the retreat. The host is emailed.
5. **Book it:** as a guest, use card `4242 4242 4242 4242`, any future expiry date and any CVC. You should see confirmation emails for both guest and host.
6. **Test cancelling and refunds:** try **Cancel booking**, or a moderator **hold** and **cancel**.
7. **Test the payout:** create a date that started yesterday. Then open `https://findyogaretreats.com/api/cron/daily`, sending the header `Authorization: Bearer YOUR-CRON-SECRET`. Check **Payouts** for the host.

## 8. Move findyogaretreats.com from GitHub Pages to Vercel

1. **Add the domain:** in Vercel → Project → **Settings → Domains**, add `findyogaretreats.com` and `www.findyogaretreats.com`.
2. **Change the DNS at one.com:**
   - Delete the four GitHub `A` records (185.199.108–111.153).
   - Add the `A` record Vercel shows on the Domains page.
   - Change the `www` CNAME to the value Vercel shows.
   - Leave the MX (email) records alone.
3. **Remove the old domain:** in GitHub → repo **Settings → Pages**, remove the custom domain (or turn Pages off).

## 9. Go live

- [ ] Stripe: activate the account, switch to **live** keys and a live webhook, and update the Vercel variables.
- [ ] Set `NEXT_PUBLIC_PREVIEW_MODE=false` once the sample content is gone. The content pages still show example retreats and reviews.
- [ ] Get a solicitor to write the real terms, privacy policy and booking terms (`/legal` is placeholder text).
- [ ] Turn on Supabase **Point-in-time recovery**, or at least daily backups (paid plan).
- [ ] Upgrade Vercel to Pro (commercial use).

## Where things are

| Path | What |
|---|---|
| `app/retreats/[slug]` | Retreat page and booking box |
| `app/book/[slug]`, `app/booking/[ref]` | Checkout, booking status, pay balance, cancel |
| `app/account`, `app/messages` | Guest trips, settings, messages with hosts |
| `app/host/*` | Host dashboard, retreat editor, bookings, payouts |
| `app/moderate/*` | Review queue, hosts, retreats, bookings and escrow, contact inbox, moderators |
| `lib/bookings.ts` | All money logic: checkout, capture, refunds, payouts |
| `lib/policy.ts` | Refund rules (match `/cancellation-policies`) |
| `app/api/stripe/webhook` | Stripe events |
| `app/api/cron/daily` | Daily payouts, balance reminders, request expiry |
| `content/*.json` | About, help, legal and other content pages, exported from `../src` with `python3 ../build.py --web` |
