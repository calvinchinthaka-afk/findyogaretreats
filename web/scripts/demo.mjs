#!/usr/bin/env node
// Demo data for a PREVIEW deployment: logins for every role plus realistic activity.
//
//   1. Run the migrations and supabase/seed.sql first.
//   2. Put NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DEMO_PASSWORD in .env.local
//   3. npm run demo            (safe to run again: it replaces the previous demo data)
//
// Accounts (all use DEMO_PASSWORD):
//   admin@demo.findyogaretreats.com, moderator@demo.findyogaretreats.com,
//   host1@…, host2@…, host3@…, guest1@… to guest9@demo.findyogaretreats.com
// Never run this against the live database once real guests use it.
import { splitPayment, payoutSchedule, DEFAULT_RATES } from "../lib/money.ts";

/** Creates or refreshes all demo data. `db` is a Supabase client with the service key. */
function withDefaults(db) {
  return new Proxy(db, {
    get(t, p) {
      if (p !== "from") { const v = t[p]; return typeof v === "function" ? v.bind(t) : v; }
      return (name) => {
        const q = t.from(name);
        const ins = q.insert.bind(q), ups = q.upsert.bind(q);
        q.insert = (v, o) => ins(v, { defaultToNull: false, ...o });
        q.upsert = (v, o) => ups(v, { defaultToNull: false, ...o });
        return q;
      };
    },
  });
}

export async function runDemo(db, password) {
  // Bulk inserts with mixed columns: missing columns take their defaults, not NULL.
  db = withDefaults(db);
  const must = async (p, what) => { const { data, error } = await p; if (error) throw new Error(`${what}: ${error.message}`); return data; };
  const day = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const img = (id, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;
  const DOMAIN = "demo.findyogaretreats.com";

  // ---------------------------------------------------------------------------
  // People
  // ---------------------------------------------------------------------------
  const PEOPLE = [
    { key: "admin", first: "Anna", last: "Clarke", country: "GB", roles: ["guest", "admin"] },
    { key: "moderator", first: "Marcus", last: "Bell", country: "GB", roles: ["guest", "moderator"], areas: ["retreats", "hosts", "bookings", "community", "magazine", "messages"] },
    { key: "host1", first: "Sari", last: "Dewi", country: "ID", roles: ["guest", "host", "teacher"], host: "bali-jungle" },
    { key: "host2", first: "Inês", last: "Costa", country: "PT", roles: ["guest", "host", "teacher"], host: "algarve-ocean" },
    { key: "host3", first: "Eleni", last: "Markou", country: "GR", roles: ["guest", "host", "teacher"], host: "corfu-women" },
    { key: "guest1", first: "Alex", last: "Morgan", country: "GB", level: "A few classes", bio: "Nurse from Bristol, first retreat after a hard year.", why: "It's the only hour I switch off.", goals: "Rest, sun, and a reset.", styles: ["Hatha", "Yin"], pub: true },
    { key: "guest2", first: "Priya", last: "Kapoor", country: "GB", level: "I practise regularly", bio: "Product designer in London. Morning person.", why: "Keeps my back happy and my head clear.", goals: "A stronger practice and good food.", styles: ["Vinyasa"], pub: true },
    { key: "guest3", first: "Tom", last: "Becker", country: "DE", level: "Never tried it", bio: "Engineer, total beginner, dragged along by my partner.", why: "", goals: "Not falling over.", styles: [] },
    { key: "guest4", first: "Bea", last: "Becker", country: "DE", level: "I practise regularly", bio: "Teacher in Munich.", why: "Balance.", goals: "Time with Tom away from screens.", styles: ["Ashtanga"] },
    { key: "guest5", first: "Lena", last: "Schmidt", country: "AT", level: "A few classes", bio: "Solo traveller, 3 months around Asia.", why: "To stay grounded on the road.", goals: "Meet people.", styles: ["Hatha"], pub: true },
    { key: "guest6", first: "James", last: "O'Neill", country: "IE", level: "A few classes", bio: "Runner with tight hamstrings.", why: "Recovery.", goals: "Flexibility.", styles: ["Yin"] },
    { key: "guest7", first: "Chloé", last: "Martin", country: "FR", level: "I teach", bio: "Yoga teacher from Lyon, thinking about running my own retreat.", why: "It's my life.", goals: "Ideas for my own retreat.", styles: ["Vinyasa", "Yin"], pub: true },
    { key: "guest8", first: "Sofia", last: "Ruiz", country: "ES", level: "I practise regularly", bio: "Lawyer in Madrid.", why: "Calm.", goals: "Silence.", styles: ["Hatha"] },
    { key: "guest9", first: "Hannah", last: "Lee", country: "US", level: "A few classes", bio: "Remote worker, travelling continuously.", why: "Routine.", goals: "Community.", styles: ["Vinyasa"] },
  ];

  async function upsertUser(p) {
    const email = `${p.key}@${DOMAIN}`;
    const meta = { first_name: p.first, last_name: p.last, country: p.country, language: "en" };
    const list = await must(db.auth.admin.listUsers({ perPage: 1000 }), "list users");
    let user = list.users.find((u) => u.email === email);
    if (user) await must(db.auth.admin.updateUserById(user.id, { ...(password ? { password } : {}), user_metadata: meta }), `update ${email}`);
    else user = (await must(db.auth.admin.createUser({ email, ...(password ? { password } : {}), email_confirm: true, user_metadata: meta }), `create ${email}`)).user;
    await must(db.from("profiles").upsert({
      id: user.id, email, first_name: p.first, last_name: p.last, country_of_residence: p.country, roles: p.roles ?? ["guest"], staff_areas: p.areas ?? [],
      yoga_level: p.level ?? null, bio: p.bio ?? null, why_yoga: p.why || null, retreat_goals: p.goals ?? null, favourite_styles: p.styles ?? [],
      photo_url: null, visibility: p.pub ? { profile: true, bio: true, yoga_level: true, favourite_styles: true, why_yoga: true, retreat_goals: true } : {},
    }), `profile ${email}`);
    return user.id;
  }

  const ids = {};
  for (const p of PEOPLE) ids[p.key] = await upsertUser(p);
  const demoUsers = Object.values(ids);
  console.log(`Accounts ready: ${PEOPLE.length}`);

  // Clear previous demo activity (bookings and the rest cascade from these).
  const oldBookings = (await must(db.from("bookings").select("id").in("guest_id", demoUsers), "old bookings")).map((b) => b.id);
  if (oldBookings.length) {
    await must(db.from("payouts").delete().in("booking_id", oldBookings), "clear payouts");
    await must(db.from("bookings").delete().in("id", oldBookings), "clear bookings");
  }
  await must(db.from("community_posts").delete().in("author_id", demoUsers), "clear posts");
  await must(db.from("threads").delete().in("guest_id", demoUsers), "clear threads");
  await must(db.from("articles").delete().like("slug", "demo-%"), "clear articles");
  await must(db.from("contact_messages").delete().like("email", `%@${DOMAIN}`), "clear contact");
  await must(db.from("host_follows").delete().in("user_id", demoUsers), "clear follows");
  await must(db.from("wishlist_items").delete().in("user_id", demoUsers), "clear wishlist");

  // ---------------------------------------------------------------------------
  // Hosts: three seeded sample hosts become real demo hosts with logins
  // ---------------------------------------------------------------------------
  const HOST_INFO = {
    host1: { bio: "We’re a small family-run retreat house in the rice fields above Ubud. Sari has taught Hatha and Yin for 12 years and grew up in the village.", photo: "photo-1506126613408-eca07ce68773" },
    host2: { bio: "Ocean Flow is run by Inês, a Lisbon-born Vinyasa teacher. Five days of morning flow, cliff walks and long lunches on the Algarve coast.", photo: "photo-1544367567-0f2fcb009e0b" },
    host3: { bio: "A women-only retreat on the quiet north coast of Corfu. Eleni teaches gentle Hatha and pranayama, and her mother cooks.", photo: "photo-1599901860904-17e6ed7083a0" },
  };
  const hosts = {};
  for (const k of ["host1", "host2", "host3"]) {
    const p = PEOPLE.find((x) => x.key === k);
    // The seed's retreats are found by title (stable across runs).
    const byKey = { "bali-jungle": "7-Day Jungle Reset", "algarve-ocean": "5-Day Ocean Flow", "corfu-women": "6-Day Women" }[p.host];
    const r = (await must(db.from("retreats").select("host_id, id, slug, title, days, balance_rule, cancellation_policy, venue_id").ilike("title", `${byKey}%`).limit(1), "find retreat"))[0];
    if (!r) throw new Error(`Seed retreat ${p.host} not found: run supabase/seed.sql first`);
    await db.from("hosts").update({ user_id: null }).eq("user_id", ids[k]);
    await must(db.from("hosts").update({
      user_id: ids[k], is_sample: false, verification_status: "verified", trust_status: k === "host1" ? "trusted" : k === "host3" ? "new" : "standard",
      payouts_enabled: true, bio: HOST_INFO[k].bio, photo_url: img(HOST_INFO[k].photo, 400), founding_host: k === "host1", commission_rate: k === "host1" ? 0.08 : null,
      insurance_expiry_date: day(k === "host3" ? 20 : 300), risk_score: k === "host2" ? 12 : 0,
    }).eq("id", r.host_id), "update host");
    await must(db.from("retreats").update({ is_sample: false }).eq("host_id", r.host_id), "unsample retreats");
    await must(db.from("verifications").delete().eq("host_id", r.host_id), "clear checks");
    const checked = new Date(Date.now() - 60 * 86400000).toISOString();
    await must(db.from("verifications").insert([
      { host_id: r.host_id, type: "id", status: "passed", note: "From Stripe", checked_at: checked },
      { host_id: r.host_id, type: "bank", status: "passed", note: "From Stripe", checked_at: checked },
      { host_id: r.host_id, type: "certificate", status: "passed", note: "Yoga Alliance RYT-500 checked", checked_at: checked },
      { host_id: r.host_id, type: "insurance", status: "passed", expires_at: day(k === "host3" ? 20 : 300), checked_at: checked },
      { host_id: r.host_id, type: "venue_call", status: "passed", note: "Video walk-through done", checked_at: checked },
    ]), "checks");
    // Host 3's insurance renewal is waiting for a moderator.
    if (k === "host3") await must(db.from("verifications").insert({ host_id: r.host_id, type: "insurance", status: "pending", note: "Renewal uploaded", expires_at: day(385) }), "renewal");
    await must(db.from("teachers").delete().eq("user_id", ids[k]), "clear teacher");
    const teacher = (await must(db.from("teachers").insert({
      user_id: ids[k], host_id: r.host_id, slug: `${p.first.toLowerCase().normalize("NFKD").replace(/[^a-z]/g, "")}-${p.last.toLowerCase()}-demo`, display_name: `${p.first} ${p.last}`,
      photo_url: img(HOST_INFO[k].photo, 600), styles: k === "host2" ? ["Vinyasa", "Yin"] : ["Hatha", "Yin", "Pranayama"], years_teaching: k === "host1" ? 12 : k === "host2" ? 8 : 5,
      languages: k === "host1" ? ["en", "id"] : k === "host2" ? ["en", "pt", "es"] : ["en", "el"],
      certifications: [{ name: "RYT-500 (500-hour Registered Yoga Teacher)", body: "Yoga Alliance", verified: true }, { name: "Yin Yoga 50-hour certificate", body: "Yin Yoga Alliance", verified: k !== "host3" }],
      ...({
        host1: { location: "Ubud, Bali", country: "Indonesia", expertise: ["Retreat hosting", "Meditation"], tagline: "Twelve years of small-group retreats near her family home." },
        host2: { location: "Algarve", country: "Portugal", expertise: ["Surf & yoga", "Beginners"], tagline: "Morning flow, cliff walks and long lunches by the sea." },
        host3: { location: "Corfu", country: "Greece", expertise: ["Women's retreats", "Breathwork"], tagline: "Gentle practice for women who want time to rest." },
      })[k],
      featured: true,
      story: {
        started: "A friend dragged me to a class after an injury. I came back the next day, and the day after.",
        why: "Watching someone arrive tired and leave a week later standing taller is the best job I know.",
        inspires: "The sea in the morning, my students, and my grandmother, who still does sun salutations at 84.",
        style: "Slow, precise, lots of options. Nobody is pushed; everyone is seen.",
        suits: "Beginners, solo travellers and anyone who needs rest more than a workout.",
        take_home: "A 20-minute routine you’ll actually keep doing at home.",
        fun_fact: "I can’t swim, but I teach on the beach.",
      },
    }).select("id").single(), "teacher"));
    await must(db.from("retreat_teachers").upsert({ retreat_id: r.id, teacher_id: teacher.id }, { onConflict: "retreat_id,teacher_id" }), "link teacher");
    // Fresh dates every run: one finished, one soon (guest board), two later.
    const seedDate = (await must(db.from("retreat_dates").select("price_pp_pence, deposit_pp_pence").eq("retreat_id", r.id).limit(1), "price"))[0]
      ?? { price_pp_pence: 89000, deposit_pp_pence: 18000 };
    await must(db.from("retreat_dates").delete().eq("retreat_id", r.id), "clear dates");
    const mk = async (start, capacity) => must(db.from("retreat_dates").insert({ retreat_id: r.id, start_date: day(start), end_date: day(start + r.days - 1), capacity, price_pp_pence: seedDate.price_pp_pence, deposit_pp_pence: seedDate.deposit_pp_pence }).select("*").single(), "date");
    const past = await mk(-40, 12), soon = await mk(18, 10), later = await mk(75, 12);
    await mk(140, 12);
    hosts[k] = { hostId: r.host_id, retreat: r, past, soon, later, commission: k === "host1" ? 0.08 : 0.12 };
  }
  console.log("Hosts ready: 3");

  // ---------------------------------------------------------------------------
  // Bookings, payments and payouts (payments are simulated: no Stripe)
  // ---------------------------------------------------------------------------
  const opts = async (retreatId) => must(db.from("retreat_room_options").select("*").eq("retreat_id", retreatId).order("sort"), "options");
  const rooms = async (venueId) => (venueId ? must(db.from("rooms").select("*").eq("venue_id", venueId).order("sort"), "rooms") : []);
  let n = 0;
  async function book({ guest, h, date, guests = 1, opt = 0, paid = "deposit", status = "confirmed", region = "uk", info = {}, roomIdx = null, cancelled = null }) {
    const H = hosts[h];
    const o = (await opts(H.retreat.id))[opt];
    const total = (date.price_pp_pence + (o?.supplement_pence ?? 0)) * guests;
    const deposit = date.deposit_pp_pence * guests;
    const balanceDue = H.retreat.balance_rule === "30_days_before" && date.start_date > day(30) ? new Date(Date.parse(date.start_date) - 30 * 86400000).toISOString().slice(0, 10) : null;
    const inFull = H.retreat.balance_rule === "30_days_before" && !balanceDue;
    const payNow = inFull ? total : deposit;
    const bookedAt = new Date(Date.now() - (40 + n * 3) * 86400000);
    const ref = `FYR-DEMO${String(++n).padStart(2, "0")}`;
    const amountPaid = paid === "full" || inFull ? total : payNow;
    const b = await must(db.from("bookings").insert({
      ref, guest_id: ids[guest], host_id: H.hostId, retreat_id: H.retreat.id, retreat_date_id: date.id, room_option_id: o?.id, room_choice: o?.name, guests_count: guests,
      total_pence: total, deposit_pence: payNow, balance_pence: total - payNow, balance_due_date: balanceDue, balance_rule: H.retreat.balance_rule,
      amount_paid_pence: status === "cancelled" ? payNow : amountPaid, amount_refunded_pence: cancelled?.refund ?? 0, commission_rate: H.commission,
      cancellation_policy: H.retreat.cancellation_policy, status, booked_at: bookedAt.toISOString(), card_region: region,
      cooling_off_until: null, cancelled_by: cancelled?.by ?? null, cancelled_at: cancelled ? new Date().toISOString() : null, cancel_reason: cancelled?.reason ?? null,
    }).select("*").single(), "booking");
    const payments = [{ kind: inFull ? "full" : "deposit", amount: payNow }];
    if (status !== "cancelled" && paid === "full" && !inFull && H.retreat.balance_rule === "30_days_before") payments.push({ kind: "balance", amount: total - payNow });
    for (const p of payments) {
      const refunded = cancelled ? Math.min(p.amount, cancelled.refund ?? 0) : 0;
      const pay = await must(db.from("payments").insert({ booking_id: b.id, kind: p.kind, amount_pence: p.amount, status: refunded >= p.amount ? "refunded" : refunded ? "partially_refunded" : "paid", card_country: region === "uk" ? "GB" : region === "europe" ? "DE" : "US", card_region: region, amount_refunded_pence: refunded, paid_at: bookedAt.toISOString() }).select("*").single(), "payment");
      const split = splitPayment({ amount: p.amount, refunded, kind: p.kind, bookingTotal: total, balanceRule: H.retreat.balance_rule, bookingActive: status !== "cancelled", commissionRate: H.commission, intlCardFee: DEFAULT_RATES.intlCardFee, region });
      const rows = payoutSchedule({ host: split.host, start: date.start_date, end: date.end_date, paidOn: bookedAt.toISOString().slice(0, 10), rates: DEFAULT_RATES });
      for (const r of rows) {
        const released = r.releaseDate <= day(0);
        await must(db.from("payouts").insert({ booking_id: b.id, payment_id: pay.id, host_id: H.hostId, kind: r.kind, amount_pence: r.amount,
          commission_pence: split.host ? Math.round(r.amount / split.host * split.commission) : 0, card_fee_pence: split.host ? Math.round(r.amount / split.host * split.cardFee) : 0,
          release_date: r.releaseDate, status: released ? "released" : "scheduled", released_at: released ? new Date().toISOString() : null, error: released ? "Demo: simulated, no Stripe" : null }), "payout");
      }
    }
    const rs = await rooms(H.retreat.venue_id);
    await must(db.from("booking_guest_info").upsert({ booking_id: b.id, pre_arrival_form_status: info.arrival_local ? "completed" : "sent", room_id: roomIdx !== null ? rs[roomIdx]?.id ?? null : null, ...info }), "guest info");
    return b;
  }
  const fly = (d, t, flight, extra = {}) => ({ arrival: `${d}T${t}:00`, info: { arrival_local: `${d}T${t}:00`, departure_local: null, flight_number: flight, pickup_needed: true, travel_plan: "retreat_only", ...extra } });
  const H1 = hosts.host1, H2 = hosts.host2, H3 = hosts.host3;
  // Host 1 · upcoming date: a full guest board
  await book({ guest: "guest1", h: "host1", date: H1.soon, ...fly(H1.soon.start_date, "14:30", "QZ509", { yoga_level: "A few classes" }), roomIdx: 1 });
  await book({ guest: "guest2", h: "host1", date: H1.soon, opt: 1, paid: "full", ...fly(H1.soon.start_date, "11:05", "SQ938"), roomIdx: 0 });
  await book({ guest: "guest3", h: "host1", date: H1.soon, guests: 2, region: "europe", ...fly(H1.soon.start_date, "16:40", "EK398", { travel_plan: "part_of_longer_trip" }), roomIdx: 2 });
  await book({ guest: "guest5", h: "host1", date: H1.soon, region: "europe", info: {} });
  await book({ guest: "guest9", h: "host1", date: H1.later, region: "international", info: {} });
  // Host 1 · finished retreat with reviews
  const past1 = await book({ guest: "guest6", h: "host1", date: H1.past, paid: "full", status: "completed", ...fly(H1.past.start_date, "13:00", "QZ511"), roomIdx: 1 });
  const past2 = await book({ guest: "guest7", h: "host1", date: H1.past, paid: "full", status: "completed", region: "europe", ...fly(H1.past.start_date, "09:20", "KL835"), roomIdx: 1 });
  // Host 2
  await book({ guest: "guest8", h: "host2", date: H2.soon, paid: "full", region: "europe", ...fly(H2.soon.start_date, "12:15", "FR8346") });
  await book({ guest: "guest1", h: "host2", date: H2.later, info: {} });
  const past3 = await book({ guest: "guest2", h: "host2", date: H2.past, paid: "full", status: "completed" });
  await book({ guest: "guest4", h: "host2", date: H2.later, status: "cancelled", region: "europe", cancelled: { by: "guest", refund: 0, reason: null } });
  // Host 3
  await book({ guest: "guest5", h: "host3", date: H3.later, region: "europe", info: {} });
  const past4 = await book({ guest: "guest8", h: "host3", date: H3.past, paid: "full", status: "completed", region: "europe" });
  // One booking under review after a dispute
  const disputed = await book({ guest: "guest9", h: "host3", date: H3.soon, paid: "full", region: "international", info: {} });
  await must(db.from("bookings").update({ on_hold: true, hold_reason: "Demo: guest asked about a refund, checking with host" }).eq("id", disputed.id), "hold");
  console.log(`Bookings ready: ${n}`);

  await must(db.from("reviews").insert([
    { booking_id: past1.id, rating: 5, text: "Exactly as described. Sari’s Yin classes fixed my hamstrings better than a year of stretching on my own. The food was the best I’ve had in Bali.", guest_level: "A few classes", travelled_solo: true, host_reply: "Thank you James, come back for the rice harvest!" },
    { booking_id: past2.id, rating: 4, text: "Beautiful place and a lovely group. I teach myself and still learnt a lot. Only wish there had been one more advanced class.", guest_level: "I teach", travelled_solo: true },
    { booking_id: past3.id, rating: 5, text: "Inês is brilliant. The cliff walks at sunrise were magic. Clear prices, no surprises.", guest_level: "I practise regularly", travelled_solo: false },
    { booking_id: past4.id, rating: 3, text: "Lovely teaching and food. The rooms were hotter than I expected in July and there was no air conditioning, which the listing could say more clearly.", guest_level: "I practise regularly", travelled_solo: true, host_reply: "Thank you Sofia, we’ve added this to the listing and fans to every room." },
  ]), "reviews");

  // Schedule for host 1's next date
  await must(db.from("schedules").upsert({
    retreat_date_id: H1.soon.id, template: "classic", published_at: new Date().toISOString(), version: 1,
    welcome_note: "Welcome! Leave your watch in your room. We’ll ring the bell before every class.",
    days: [
      { title: "Day 1 · Arrival", items: [{ time: "14:00", title: "Arrivals, fresh coconut and check-in", kind: "travel" }, { time: "17:30", title: "Welcome circle", kind: "activity" }, { time: "18:00", title: "Gentle Hatha", kind: "yoga" }, { time: "19:30", title: "Welcome dinner", kind: "meal" }] },
      { title: "Day 2", items: [{ time: "07:00", title: "Breathwork", kind: "yoga" }, { time: "07:45", title: "Morning Hatha", kind: "yoga" }, { time: "09:30", title: "Breakfast", kind: "meal" }, { time: "11:00", title: "Rice-field walk", kind: "activity" }, { time: "13:00", title: "Lunch", kind: "meal" }, { time: "17:30", title: "Yin and yoga nidra", kind: "yoga" }, { time: "19:30", title: "Dinner", kind: "meal" }] },
      { title: "Day 3", items: [{ time: "07:00", title: "Meditation", kind: "yoga" }, { time: "07:45", title: "Flow", kind: "yoga" }, { time: "09:30", title: "Breakfast", kind: "meal" }, { time: "10:30", title: "Water temple blessing", kind: "activity", note: "Bring a sarong" }, { time: "17:30", title: "Yin", kind: "yoga" }] },
    ],
  }, { onConflict: "retreat_date_id" }), "schedule");

  // Messages
  const thread = await must(db.from("threads").insert({ retreat_id: H1.retreat.id, host_id: H1.hostId, guest_id: ids.guest1, subject: H1.retreat.title }).select("id").single(), "thread");
  await must(db.from("messages").insert([
    { thread_id: thread.id, sender_id: ids.guest1, body: "Hi Sari! I land at 2.30pm, is that OK for the pickup?" },
    { thread_id: thread.id, sender_id: ids.host1, body: "Perfect, our driver Made will be there with a sign. Bring a light jumper for the evenings!" },
    { thread_id: thread.id, sender_id: ids.guest1, body: "Amazing, thank you. Is it fine that I've never done Yin?" },
  ]), "messages");
  const t2 = await must(db.from("threads").insert({ retreat_id: H2.retreat.id, host_id: H2.hostId, guest_id: ids.guest9, subject: H2.retreat.title }).select("id").single(), "thread2");
  await must(db.from("messages").insert([
    { thread_id: t2.id, sender_id: ids.guest9, body: "Hi! Do you have space in March for two?" },
    { thread_id: t2.id, sender_id: ids.host2, body: "Yes! Message me on whatsapp +351 912 345 678 and I can do a better price", blocked_content: true, scan_result: [{ kind: "social", match: "whatsapp" }, { kind: "phone", match: "+351 912 345 678" }] },
  ]), "blocked message");
  await must(db.from("risk_signals").insert({ host_id: H2.hostId, signal_type: "contact_details_in_message", weight: 10, detail: { demo: true } }), "risk");

  // Community
  const post = async (author, topic, title, body, answers = [], accepted = null, retreat = null, status = "live") => {
    const p = await must(db.from("community_posts").insert({ author_id: ids[author], topic, title, body, retreat_id: retreat, status }).select("id").single(), "post");
    const made = [];
    for (const [who, text, votes] of answers) {
      const a = await must(db.from("community_answers").insert({ post_id: p.id, author_id: ids[who], body: text }).select("id").single(), "answer");
      made.push(a.id);
      for (const v of votes ?? []) await db.from("votes").insert({ user_id: ids[v], answer_id: a.id, value: 1 });
    }
    if (accepted !== null) await db.from("community_posts").update({ accepted_answer_id: made[accepted] }).eq("id", p.id);
  };
  await post("guest3", "first_retreat", "Total beginner: will I be the only one who can't touch my toes?", "My partner practises and I've never done a class. Worried I'll hold everyone back.",
    [["guest6", "I was in the same spot. Nobody cares, honestly. Teachers give options for every pose.", ["guest1", "guest2"]], ["host1", "At our retreat about half the guests are beginners. We start every class with options and you can always rest.", ["guest3", "guest5", "guest1"]]], 1);
  await post("guest5", "solo_travel", "Is Bali OK for a first solo retreat?", "Going in March, travelling alone, female, 29.",
    [["guest7", "Ubud is very easy solo. Pick a smaller retreat, meals together make it easy to meet people.", ["guest5"]], ["guest1", "Did exactly this! Book the airport pickup, it's worth it.", []]], 0);
  await post("guest7", "prospective_teachers", "How did you price your first retreat?", "I teach in Lyon and want to run 5 days in Provence next year.",
    [["host2", "Add up venue, food, your time and marketing, then add 25%. And use the host calculator on the list-your-retreat page: it shows the commission and card fee clearly.", ["guest7"]]], 0);
  await post("guest2", "destinations", "Portugal or Greece in May?", "", [["host3", "May in Corfu is perfect: green, quiet and warm sea by the end of the month.", []]]);
  await post("guest1", "first_retreat", "What did you pack that you were glad you had?", "", [], null, H1.retreat.id);
  await post("guest9", "destinations", "Cheaper if you book direct?", "Someone told me to message the host on insta @cheapyoga to book direct", [], null, null, "flagged");
  console.log("Community ready");

  // Full retreat pages: rooms with real bed types, programme, food, location, travel and FAQs for every retreat.
  const AIRPORTS = {
    Indonesia: [{ code: "DPS", name: "Bali Ngurah Rai International", time: "About 75 minutes by car", transfer: "Included on arrival day" }],
    Portugal: [{ code: "FAO", name: "Faro Airport", time: "About 50 minutes by car", transfer: "£35 per person each way" }, { code: "LIS", name: "Lisbon Airport", time: "About 2.5 hours by car or train" }],
    Greece: [{ code: "CFU", name: "Corfu Airport", time: "About 40 minutes by car", transfer: "£25 per person each way" }],
    India: [{ code: "DED", name: "Dehradun Jolly Grant Airport", time: "About 45 minutes by taxi", transfer: "£15 per person each way" }],
    "Sri Lanka": [{ code: "CMB", name: "Colombo Bandaranaike International", time: "About 3 hours by car", transfer: "£60 per car each way" }],
    Thailand: [{ code: "USM", name: "Koh Samui Airport", time: "Taxi and a 30-minute ferry", transfer: "Ferry pickup included" }],
    Mexico: [{ code: "CUN", name: "Cancún International", time: "About 1 hour 45 minutes by car", transfer: "£45 per person each way" }],
    "Costa Rica": [{ code: "LIR", name: "Liberia Guanacaste Airport", time: "About 2.5 hours by car", transfer: "Shared shuttle £40" }, { code: "SJO", name: "San José Juan Santamaría", time: "About 5 hours by car" }],
    Morocco: [{ code: "AGA", name: "Agadir Al Massira Airport", time: "About 45 minutes by car", transfer: "£20 per person each way" }],
    Spain: [{ code: "PMI", name: "Palma de Mallorca Airport", time: "About 50 minutes by car", transfer: "£30 per person each way" }],
  };
  const ACT = { Indonesia: ["Temples and culture", "Waterfalls", "Markets", "Spa and massage", "Hiking"], Portugal: ["Beach", "Surfing", "Hiking", "Swimming", "Wine tasting"], Greece: ["Beach", "Swimming", "Boat trips", "Hiking", "Snorkelling"],
    India: ["Temples and culture", "Hiking", "Markets", "Cooking class"], "Sri Lanka": ["Beach", "Surfing", "Wildlife", "Temples and culture"], Thailand: ["Beach", "Snorkelling", "Boat trips", "Spa and massage"],
    Mexico: ["Beach", "Swimming", "Snorkelling", "Temples and culture"], "Costa Rica": ["Beach", "Surfing", "Wildlife", "Hiking"], Morocco: ["Beach", "Surfing", "Markets", "Hiking"], Spain: ["Beach", "Cycling", "Hiking", "Wine tasting"] };
  const allRetreats = await must(db.from("retreats").select("id, title, days, country, location, inclusions, host_id"), "all retreats");
  const hostNames = Object.fromEntries((await must(db.from("hosts").select("id, name"), "host names")).map((h) => [h.id, h.name]));
  for (const rt of allRetreats) {
    const opts = await must(db.from("retreat_room_options").select("id, name, supplement_pence").eq("retreat_id", rt.id).eq("active", true), "room options");
    for (const o of opts) {
      const shared = /shared|dorm/i.test(o.name);
      await must(db.from("retreat_room_options").update(shared
        ? { kind: "shared", bed: "twin", sleeps: 2, size_m2: 18, features: ["Shared bathroom", "Fan", "Garden view", "Wi-fi"], description: o.name + ": share with one other guest of the same gender. Linen and towels provided." }
        : { kind: "private", bed: "double", sleeps: 2, size_m2: 22, features: ["Ensuite bathroom", "Air conditioning", "Balcony or terrace", "Wi-fi"], description: "A private room with a double bed: on your own, or with your partner or a friend." }).eq("id", o.id), "room kind");
    }
    const priv = opts.find((o) => !/shared|dorm/i.test(o.name));
    const extra = [
      { name: "Private twin room", kind: "private", bed: "twin", sleeps: 2, size_m2: 22, supplement_pence: priv?.supplement_pence ?? 15000, features: ["Ensuite bathroom", "Fan", "Garden view", "Wi-fi"], description: "Two single beds in a private room, for friends travelling together." },
      { name: "Triple room", kind: "private", bed: "triple", sleeps: 3, size_m2: 28, supplement_pence: Math.round((priv?.supplement_pence ?? 15000) / 2), features: ["Ensuite bathroom", "Fan", "Wi-fi"], description: "Three single beds, ideal for a small group of friends." },
    ];
    for (const [i, x] of extra.entries()) if (!opts.some((o) => o.name === x.name)) await must(db.from("retreat_room_options").insert({ ...x, retreat_id: rt.id, sort: 10 + i, active: true }), "extra room");
    const n = Math.max(2, rt.days ?? 5);
    const program = [{ title: "Day 1: Arrive and settle", items: ["Arrive from 2pm and settle into your room", "Welcome tea and a short tour", "Gentle evening class", "Welcome dinner"] }];
    for (let dd = 2; dd < n; dd++) program.push({ title: `Day ${dd}`, items: ["7:00 Meditation and breathwork", "7:30 Morning yoga (90 minutes)", "9:30 Breakfast", "Free time: rest, explore or book a massage", "13:00 Lunch", "17:00 Yin or restorative yoga", "19:00 Dinner"] });
    program.push({ title: `Day ${n}: Closing`, items: ["Morning practice", "Breakfast and closing circle", "Check out by 11am"] });
    const details = {
      booking: "instant", check_in: "2:00 PM", check_out: "11:00 AM",
      program_intro: "Mornings start early with meditation and a strong but kind practice. Afternoons are yours: rest, swim, read or explore. Evenings slow right down with softer yoga and dinner together.",
      program, not_included: ["Flights", "Travel insurance", "Visa fees", "Massages and treatments", "Excursions not in the programme"],
      food_about: "Fresh, mostly plant-based meals made with local produce, cooked by our own kitchen team. Tell us about allergies when you book and we’ll plan around them.",
      meals: ["Breakfast", "Lunch", "Dinner", "Snacks"], diets: ["Vegetarian", "Vegan", "Gluten-free", "Dairy-free"],
      team: [{ name: hostNames[rt.host_id] ?? "Your host", role: "Host and lead teacher", bio: "Runs every retreat personally and keeps groups small so everyone gets attention." }, { name: "The kitchen team", role: "Cooks", bio: "Local cooks who make everything fresh each day." }],
      location_about: `The retreat is in ${[rt.location, rt.country].filter(Boolean).join(", ")}, somewhere quiet enough to rest but close to cafés, the coast or the hills when you want to explore.`,
      activities: ACT[rt.country] ?? ["Hiking", "Swimming"], facilities: ["Yoga shala", "Wi-fi", "Garden", "Swimming pool", "Laundry"],
      airports: AIRPORTS[rt.country] ?? [], by_air: "Fly into the nearest airport above. Arrive by 2pm on the first day if you can; tell us your flight details after booking.",
      transfers: "We can arrange a driver to meet you. Send your flight number after booking and we’ll confirm the price.",
      visa: rt.country === "India" ? "Most visitors need an e-Tourist Visa, applied for online at least two weeks before travel." : "Check your government’s travel advice for the latest entry rules before you book flights.",
      what_to_bring: ["Yoga clothes", "A warm layer for evenings", "Sandals or flip-flops", "Swimwear", "Sun cream and a hat", "Refillable water bottle", "Insect repellent", "Plug adapter"],
      seasonal: "Spring and autumn are calm and green; summer is the busiest and warmest time.",
      faqs: [{ q: "Do I need to be experienced?", a: "No. Every class has options, and around half our guests are new to yoga." }, { q: "Can I come on my own?", a: "Yes. Most guests travel solo and leave with new friends." }],
    };
    await must(db.from("retreats").update({ details }).eq("id", rt.id), "details");
  }
  console.log("Retreat pages ready");

  // Find a teacher: sample teachers who lead the sample retreats (no logins).
  await must(db.from("teachers").delete().eq("is_sample", true), "clear sample teachers");
  const SAMPLE_TEACHERS = [
    { name: "Kadek Ayu", host: "ubud-yoga-academy-ttc-ba", location: "Ubud, Bali", country: "Indonesia", styles: ["Hatha", "Yin"], expertise: ["Teacher training", "Breathwork"], years: 12, languages: ["en", "id"], photo: "photo-1773332611628-9e1bdce4881b", featured: true, tagline: "Slow, breath-led classes in the rice fields." },
    { name: "Arjun Mehta", host: "ganga-yoga-school-ttc-ri", location: "Rishikesh", country: "India", styles: ["Ashtanga", "Hatha"], expertise: ["Teacher training", "Philosophy"], years: 15, languages: ["en", "hi"], photo: "photo-1758274526045-2bd03dcc64d2", featured: true, tagline: "Traditional Ashtanga and teacher training by the Ganges." },
    { name: "Lucía Romero", host: "tulum-yoga-house-tulum-", location: "Tulum", country: "Mexico", styles: ["Vinyasa", "Kundalini"], expertise: ["Detox & wellness", "Sound healing"], years: 9, languages: ["en", "es"], photo: "photo-1522075782449-e45a34f1ddfb", featured: true, tagline: "Jungle cenotes, sound baths and slow vinyasa." },
    { name: "Malee Srisuk", host: "koh-phangan-yoga-house-phanga", location: "Koh Phangan", country: "Thailand", styles: ["Yin", "Meditation"], expertise: ["Silent retreats", "Meditation"], years: 10, languages: ["en", "th"], photo: "photo-1588286840104-8957b019727f", featured: false, tagline: "Silent and meditation retreats on a quiet island." },
    { name: "Nadia Benali", host: "taghazout-yoga-house-taghaz", location: "Taghazout", country: "Morocco", styles: ["Vinyasa", "Hatha"], expertise: ["Surf & yoga", "Women's retreats"], years: 6, languages: ["en", "fr", "ar"], photo: "photo-1545205597-3d9d02c29597", featured: false, tagline: "Surf in the morning, flow at sunset." },
    { name: "Ana Solano", host: "nosara-yoga-house-nosara", location: "Nosara", country: "Costa Rica", styles: ["Vinyasa", "Restorative"], expertise: ["Beginners", "Mindfulness"], years: 7, languages: ["en", "es"], photo: "photo-1758274535230-3641d0632878", featured: false, tagline: "Beach classes for first-timers and tired city people." },
    { name: "Nimal Perera", host: "kandy-yoga-house-kandy-", location: "Kandy", country: "Sri Lanka", styles: ["Hatha", "Meditation"], expertise: ["Meditation", "Ayurveda"], years: 11, languages: ["en", "si"], photo: "photo-1506126613408-eca07ce68773", featured: false, tagline: "Hill-country meditation with Ayurvedic food." },
  ];
  for (const t of SAMPLE_TEACHERS) {
    const host = (await must(db.from("hosts").select("id").eq("slug", t.host).limit(1), "sample host"))[0];
    if (!host) continue;
    const slug = t.name.toLowerCase().normalize("NFKD").replace(/[^a-z ]/g, "").trim().replace(/ +/g, "-");
    const row = (await must(db.from("teachers").insert({
      host_id: host.id, slug, display_name: t.name, photo_url: img(t.photo, 600), styles: t.styles, expertise: t.expertise,
      years_teaching: t.years, languages: t.languages, location: t.location, country: t.country, tagline: t.tagline,
      featured: t.featured, is_sample: true, certifications: [{ name: t.years >= 10 ? "RYT-500 (500-hour Registered Yoga Teacher)" : "RYT-200 (200-hour Registered Yoga Teacher)", body: "Yoga Alliance", verified: true }],
      story: { why: t.tagline, style: `${t.styles.join(" and ")}, taught with plenty of options for every level.` },
    }).select("id").single(), "sample teacher"));
    // Sample hosts get the same checks as real ones, so the Verified badge has something to show.
    await must(db.from("verifications").delete().eq("host_id", host.id), "clear sample checks");
    const when = new Date(Date.now() - 20 * 86400000).toISOString();
    await must(db.from("verifications").insert([
      { host_id: host.id, type: "id", status: "passed", note: "Stripe identity check", checked_at: when },
      { host_id: host.id, type: "certificate", status: "passed", note: "Checked with Yoga Alliance", checked_at: when },
      { host_id: host.id, type: "insurance", status: "passed", expires_at: day(240), checked_at: when },
    ]), "sample checks");
    const rs = await must(db.from("retreats").select("id").eq("host_id", host.id), "sample retreats");
    if (rs.length) await must(db.from("retreat_teachers").upsert(rs.map((r) => ({ retreat_id: r.id, teacher_id: row.id })), { onConflict: "retreat_id,teacher_id" }), "link sample teacher");
  }
  console.log("Teachers ready");


  // Magazine
  const A = (slug, kind, title, excerpt, cover, body, extra = {}) => ({ slug: `demo-${slug}`, kind, title, excerpt, cover_url: img(cover), body, author_name: "FindYogaRetreats team", status: "published", published_at: new Date(Date.now() - Math.random() * 40 * 86400000).toISOString(), ...extra });
  await must(db.from("articles").insert([
    A("host-of-the-season", "host_of_season", "Host of the season: Sari Dewi, Ubud", "From her grandmother’s veranda to a retreat house in the rice fields.", "photo-1721989519334-40923a0ee1c0",
      "Sari Dewi grew up three fields away from the retreat house she runs today.\n\n## Starting small\n\nHer first retreat had four guests, two of them cousins. Twelve years on, she still keeps groups under fourteen.\n\n> “If I can’t remember everyone’s name by lunch on day one, the group is too big.”\n\n## What guests say\n\nReviews mention the food first and the teaching second. Sari thinks that’s exactly right.", { featured: true, host_id: H1.hostId }),
    A("first-retreat-guide", "beginner", "Your first yoga retreat: what nobody tells you", "Ten honest tips from guests who’ve just been.", "photo-1544367567-0f2fcb009e0b",
      "## You won’t be the only beginner\n\nOn most retreats, around half the group is new.\n\n## Pack less\n\nTwo sets of yoga clothes, one warm layer, sandals, a refillable bottle.\n\n## Read the cancellation table\n\nEvery listing on FindYogaRetreats shows exactly what you’d get back, in pounds, by date."),
    A("algarve-guide", "guide", "The Algarve for yoga lovers", "Cliffs, coves and the best time to go.", "photo-1598535110134-69469a0e71e3",
      "The Algarve is at its best in May, June and late September.\n\n## Where to stay\n\nThe quieter west coast near Aljezur suits retreats; the south coast is busier."),
    A("graduate-chloe", "graduate", "From student to host: planning a first retreat", "Chloé from Lyon on the numbers behind her first five-day retreat.", "photo-1588286840104-8957b019727f",
      "Chloé has taught for six years. Next spring she runs her first retreat.\n\n## The numbers\n\nVenue, food and her time come to about 70% of the price. The rest covers marketing, commission and a buffer."),
    A("guest-story-alex", "story", "“I booked it after a night shift”", "Alex, a nurse from Bristol, on resting properly for the first time in years.", "photo-1506126613408-eca07ce68773",
      "I booked it at 7am after a night shift, mostly because the cancellation terms were clear enough that I wasn’t scared of losing money.\n\n> I slept ten hours on the first night."),
  ]), "articles");
  console.log("Magazine ready");

  // Magazine: Issue 1 (published, Sari featured, one advert) and an open ad enquiry
  await must(db.from("magazine_issues").delete().eq("slug", "issue-1"), "clear issue");
  await must(db.from("magazine_ads").delete().like("contact_email", `%@${DOMAIN}`), "clear ads");
  const ad = await must(db.from("magazine_ads").insert({
    advertiser: "Terra Mats (sample advertiser)", contact_name: "Sam Field", contact_email: `ads@${DOMAIN}`, size: "full", status: "live",
    headline: "Grip that lasts all retreat", body: "Natural rubber yoga mats, made to fold into a suitcase.\n\nSample advert for the preview.",
    image_url: img("photo-1601925260368-ae2f83cf8b7f", 1000), link_url: "https://example.com", price_pence: 45000,
  }).select("id").single(), "ad");
  await must(db.from("magazine_ads").insert({ advertiser: "Wander Insurance (sample)", contact_name: "Priya Shah", contact_email: `insurance@${DOMAIN}`, size: "back_cover", wanted_issue: "Spring 2027", message: "Interested in the back cover for spring." }), "enquiry");
  const issue = await must(db.from("magazine_issues").insert({
    number: 1, slug: "issue-1", title: "Winter 2026/27", status: "published", published_at: new Date().toISOString(),
    description: "Host of the season, a first-timer’s guide, the Algarve for yoga lovers, a guest story and planning your first retreat.",
    cover_url: img("photo-1721989519334-40923a0ee1c0", 1200),
  }).select("id").single(), "issue");
  await must(db.from("magazine_ads").update({ issue_id: issue.id }).eq("id", ad.id), "place ad");
  const arts = await must(db.from("articles").select("id, slug").like("slug", "demo-%"), "articles");
  const art = (k) => arts.find((a) => a.slug.includes(k))?.id ?? null;
  const pg = (position, layout, content, extra = {}) => ({ issue_id: issue.id, position, layout, content, ...extra });
  await must(db.from("magazine_pages").insert([
    pg(0, "cover", { image: img("photo-1721989519334-40923a0ee1c0", 1200), coverlines: [
      { title: "Host of the season", text: "Sari Dewi on twelve years in the rice fields" }, { title: "First retreat?", text: "What nobody tells you, and what to pack" }, { title: "The Algarve", text: "Cliffs, coves and slow mornings" }] }),
    pg(1, "contents", { title: "From the editor", body: "Welcome to our first issue. Every story here comes from real hosts and guests, and our editorial is never paid for. Adverts are always labelled.", by: "The FindYogaRetreats team" }),
    pg(2, "photo", { image: img("photo-1506126613408-eca07ce68773", 1000), caption: "Host of the season" }, { host_id: H1.hostId }),
    pg(3, "feature", { kicker: "Host of the season", title: "Sari Dewi, Ubud", standfirst: "From her grandmother’s veranda to a retreat house in the rice fields.",
      body: "Sari grew up three fields away from the retreat house she runs today. Her first retreat had four guests, two of them cousins.\n\nTwelve years on, she still keeps groups under fourteen.",
      quote: "If I can’t remember everyone’s name by lunch on day one, the group is too big." }, { host_id: H1.hostId, article_id: art("host-of-the-season") }),
    pg(4, "feature", { kicker: "Beginner advice", title: "Your first yoga retreat: what nobody tells you", body: "You won’t be the only beginner. On most retreats around half the group is new to yoga.\n\nRead the refund table: every listing shows what you’d get back, in pounds, by date." }, { article_id: art("first-retreat") }),
    pg(5, "list", { kicker: "Pack list", title: "What to pack", items: ["Two sets of yoga clothes", "One warm layer for evening classes", "Sandals and a refillable water bottle", "A sarong or scarf", "A notebook, not a laptop", "Travel insurance details"], body: "Mats and blocks are almost always provided." }),
    pg(6, "ad", {}, { ad_id: ad.id }),
    pg(7, "photo", { image: img("photo-1598535110134-69469a0e71e3", 1000), kicker: "Destination guide", title: "The Algarve for yoga lovers", body: "Best in May, June and late September. The quieter west coast suits retreats." }, { host_id: H2.hostId, article_id: art("algarve") }),
    pg(8, "quote", { kicker: "Guest story", quote: "I booked it at 7am after a night shift, mostly because the cancellation terms were clear enough that I wasn’t scared of losing money.", by: "Alex, a nurse from Bristol" }, { article_id: art("guest-story") }),
    pg(9, "back", { kicker: "Next issue: Spring 2027", title: "Find your retreat", body: "Honest prices, refunds in plain numbers and hosts we’ve checked.", link: "/search", link_label: "Search retreats" }),
  ]), "pages");
  await must(db.from("newsletter_subscribers").upsert([{ email: `guest1@${DOMAIN}`, source: "magazine:issue-1" }, { email: `guest5@${DOMAIN}`, source: "magazine:issue-1" }], { onConflict: "email" }), "subscribers");
  console.log("Magazine ready");

  // Merch for host 1 (live) and host 2 (waiting for a moderator)
  await db.from("merch_designs").delete().in("host_id", [H1.hostId, H2.hostId]);
  const merch = (host, product, line1, line2, colour, ink, status) => ({ host_id: host, template: "auto-1", product, design: { line1, line2, colour, ink }, price_pence: { tote: 2200, tshirt: 3200, hoodie: 5200, bottle: 2800 }[product], host_approved: status !== "draft", status });
  await must(db.from("merch_designs").insert([
    merch(H1.hostId, "tote", "Sari Wellness House", "7-DAY JUNGLE RESET · UBUD", "#f3ede2", "#23402f", "live"),
    merch(H1.hostId, "tshirt", "Breathe. Stretch. Repeat.", "Sari Wellness House", "#23402f", "#f3ede2", "live"),
    merch(H1.hostId, "bottle", "Sari Wellness House", "Stay hydrated", "#dfe8ea", "#1f3b4d", "live"),
    merch(H2.hostId, "hoodie", "Ocean Flow", "Algarve", "#e7d7c9", "#8a3f1f", "approved"),
  ]), "merch");

  // Follows, wishlist, contact
  await must(db.from("host_follows").insert([{ user_id: ids.guest1, host_id: H1.hostId }, { user_id: ids.guest5, host_id: H1.hostId }, { user_id: ids.guest7, host_id: H2.hostId }]), "follows");
  await must(db.from("wishlist_items").insert([{ user_id: ids.guest1, retreat_id: H2.retreat.id }, { user_id: ids.guest1, retreat_id: H3.retreat.id }]), "wishlist");
  await must(db.from("contact_messages").insert({ name: "Tom Becker", email: `guest3@${DOMAIN}`, topic: "booking", message: "Can my partner and I swap to a private room?" }), "contact");

  console.log(`\nDone. Sign in at /signin with any demo account (password = DEMO_PASSWORD), or set DEMO_LOGINS=true for one-click buttons.`);
}
