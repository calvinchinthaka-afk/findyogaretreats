# Google Search Console & Analytics setup

The website code is ready: it has Google Analytics 4 tracking that only switches on after a visitor accepts cookies, plus `sitemap.xml`, `robots.txt`, canonical links and sharing tags on every page. The steps below create the two Google accounts and connect them. They take about 20 minutes and must be done in **your own Google account**.

> **Before data appears, the site has to be live at findyogaretreats.com.** Right now it only runs on this computer. You can create both Google properties today, but Google won't see any visits or pages until the site is uploaded to your hosting.

Menu names below are correct as of late 2026 but Google and one.com sometimes rename things, so look for the closest match.

---

## 1. Google Analytics 4 (visitor statistics)

1. Go to **analytics.google.com** and sign in with the Google account the business will own.
2. Click **Start measuring** (or **Admin → Create → Account** if you already use Analytics).
3. **Account name:** `FindYogaRetreats`. Keep the data-sharing boxes unticked unless you want them.
4. **Property:** name `findyogaretreats.com`, time zone **United Kingdom**, currency **British pound (£)**.
5. Fill in the business details and goals (pick “Generate leads” and “Drive sales”).
6. Choose platform **Web**. Website URL `https://findyogaretreats.com`, stream name `Website`. Click **Create stream**.
7. Copy the **Measurement ID**. It looks like `G-AB12CD34EF`.
8. Open `partials/site.json` in this project and paste it in:
   ```json
   "ga_measurement_id": "G-AB12CD34EF",
   ```
9. Rebuild the site:
   ```bash
   python3 build.py
   ```

**Recommended settings** (Admin in Analytics):
- **Data collection and modification → Data retention:** set to **14 months**.
- **Data collection:** leave **Google signals off**. The cookie banner only asks for analytics, not advertising.
- After a few days of visits, go to **Data display → Events** and mark these as **key events** (star them): `purchase`, `generate_lead`, `sign_up`, `newsletter_signup`, `quiz_complete`.

### What the site already tracks

| Event | When it fires |
|---|---|
| `page_view` | Every page (automatic) |
| `search` | Search form submitted |
| `view_item` | Retreat page opened |
| `add_to_wishlist` | Heart tapped on a retreat |
| `compare_start` | “Compare now” clicked |
| `book_now_click` | “Book now” on a retreat page |
| `begin_checkout` | Booking page opened (with total value in £) |
| `purchase` | Booking confirmed (booking value + deposit) |
| `quiz_complete` | “Help me choose” quiz finished |
| `generate_lead` | Contact, group retreat or host sign-up form sent |
| `sign_up` / `login` | Account form submitted |
| `newsletter_signup` | Newsletter form submitted |
| `gift_card_checkout` | Gift card form submitted |

Nothing is sent unless the visitor clicked **Accept analytics**. They can change their mind via **Cookie settings** in the footer.

---

## 2. Google Search Console (how you appear in Google search)

Use a **Domain property**. It covers `findyogaretreats.com`, `www.` and both http/https in one go.

1. Go to **search.google.com/search-console** with the same Google account.
2. **Add property → Domain**, type `findyogaretreats.com`, click **Continue**.
3. Google shows a **TXT record** like `google-site-verification=abc123…`. Click **Copy**. Leave this window open.

### Add the TXT record at one.com

4. Log in to **one.com** → open your **Control Panel** for findyogaretreats.com.
5. Go to **Advanced settings → DNS settings** (sometimes under **DNS records**).
6. **Create new record → TXT**:
   - **Hostname:** leave empty or `@` (meaning the main domain)
   - **Value:** paste the whole `google-site-verification=…` text
   - **TTL:** leave the default
7. **Save.** Don’t delete any existing records.

8. Back in Search Console, click **Verify**. If it fails, wait an hour and try again; DNS can take up to 24 hours.

### Once the site is live

9. In Search Console, open **Sitemaps**, enter `sitemap.xml` and click **Submit**.
10. Open **URL inspection**, paste `https://findyogaretreats.com/` and click **Request indexing**.

> **Alternative if DNS is a problem:** add a **URL prefix** property instead, choose **HTML tag**, and copy just the code from `content="…"`. Paste it into `"search_console_verification"` in `partials/site.json`, run `python3 build.py`, upload the site, then click Verify.

---

## 3. Connect Search Console to Analytics

1. In Google Analytics: **Admin → Product links → Search Console links → Link**.
2. Choose the `findyogaretreats.com` Search Console property, then the **Website** stream. **Submit**.
3. Search queries appear in Analytics under **Reports → Search Console** (after a few days).

---

## 4. Before going live: checklist

- [ ] `ga_measurement_id` filled in and `python3 build.py` run
- [ ] **Privacy and cookie policy** (legal.html) updated to mention Google Analytics. It's placeholder text at the moment.
- [ ] Upload to your hosting: all the `.html` files in the main folder, the `assets` folder, `sitemap.xml` and `robots.txt`. You don’t need to upload `src/`, `partials/`, `build.py` or the `.md` files.
- [ ] Set `404.html` as the error page in your hosting settings
- [ ] Turn on HTTPS (SSL) for the domain at one.com
- [ ] Submit the sitemap in Search Console (step 9)
