// Everything beyond the basics on a retreat page. Hosts fill it in; it is checked with the listing.
export type ProgramDay = { title: string; items: string[]; photo?: string };
export type TeamMember = { name: string; role: string; bio: string; photo?: string };
export type Airport = { code: string; name: string; time: string; transfer?: string };
export type FAQ = { q: string; a: string };
export type Extra = { name: string; price: string; about?: string };

export type RetreatDetails = {
  not_included?: string[];
  check_in?: string; check_out?: string;
  program_intro?: string; program?: ProgramDay[];
  food_about?: string; meals?: string[]; diets?: string[]; food_photos?: string[]; food_photo_meals?: Record<string, string[]>;
  team?: TeamMember[];
  location_about?: string; activities?: string[]; facilities?: string[];
  airports?: Airport[]; by_air?: string; transfers?: string; by_train?: string; by_bus?: string; by_car?: string;
  visa?: string; what_to_bring?: string[]; seasonal?: string; weather?: string;
  booking?: "instant" | "request";
  faqs?: FAQ[];
  min_group?: number; max_group?: number; languages?: string; video_url?: string; extras?: Extra[];
  guests?: "everyone" | "women" | "men"; suits?: string[]; age_min?: number; age_max?: number;
  levels?: string[]; no_experience?: boolean; special?: string; atmosphere?: string[]; surroundings?: string[];
  same_every_day?: boolean; drinks?: string[]; by_taxi?: string; vaccinations?: string; insurance?: "recommended" | "required";
};

/** Kinds of retreat. The keys are stored and used in search, so they never change. */
export const TYPE_LABEL: Record<string, string> = {
  beginner: "Beginner friendly", women_only: "Women only", meditation_silent: "Meditation & silent", detox_wellness: "Detox & wellness",
  surf_yoga: "Surf & yoga", luxury: "Luxury", teacher_training: "Teacher training",
  couples: "Couples", family: "Family", solo: "Solo travellers", friends: "Friends and groups", weekend: "Weekend break", rest: "Rest and sleep", spa: "Spa",
  digital_detox: "Digital detox", breathwork: "Breathwork", sound: "Sound baths", yin_restorative: "Yin and restorative", ayurveda: "Ayurveda", spiritual: "Spiritual",
  ashram: "Ashram stay", nature: "Nature and eco", beach: "Beach", mountain: "Mountain", hiking: "Hiking and yoga", ski: "Ski and yoga", adventure: "Adventure", fitness: "Fitness",
  pilates: "Pilates", dance: "Dance and movement", creative: "Art and writing", food: "Food and cooking", pregnancy: "Pregnancy", over_50: "Over 50s", corporate: "Work teams", budget: "Budget",
};
/** Styles to choose from. Hosts can add their own. */
export const STYLE_IDEAS = ["Hatha", "Vinyasa", "Yin", "Ashtanga", "Restorative", "Iyengar", "Kundalini", "Power", "Hot", "Slow flow", "Gentle", "Sivananda", "Jivamukti", "Anusara", "Bikram", "Yoga Nidra", "Yin Yang", "Mysore", "Rocket", "Mandala", "Dharma", "Forrest", "Kripalu", "Viniyoga", "Scaravelli", "Integral", "Tantra", "Raja", "Bhakti", "Aerial", "Acro", "Chair", "SUP", "Pre-natal", "Post-natal", "Kids", "Family", "Seniors", "Trauma-informed", "Therapeutic", "Somatic", "Yoga for back care", "Pranayama", "Meditation", "Yogalates", "Partner"];

export const MEALS = ["Breakfast", "Brunch", "Lunch", "Dinner", "Snacks", "Juices and smoothies"];
export const DIETS = ["Vegetarian", "Vegan", "Gluten-free", "Dairy-free", "Nut-free", "Organic", "Pescatarian", "Halal", "Kosher", "Ayurvedic", "Raw food", "Sugar-conscious", "Keto-friendly", "Low FODMAP", "Egg-free", "Low fat", "Paleo-friendly", "Diabetic-friendly"];
export const ACTIVITIES = ["Beach", "Swimming", "Surfing", "Snorkelling", "Stand-up paddleboarding", "Hiking", "Cycling", "Horse riding", "Kayaking", "Waterfalls", "Temples and culture", "Markets", "Cooking class", "Spa and massage", "Wildlife", "Boat trips", "Museums", "Wine tasting", "Rock climbing", "Camping", "Safari", "Fishing", "Skiing and snowboarding"];
export const FACILITIES = ["Yoga shala", "Wi-fi", "Swimming pool", "Garden", "Spa", "Sauna", "Hot tub", "Restaurant", "Kitchen", "Laundry", "Air conditioning", "Library", "Free parking", "Lounge", "Terrace", "Beach access", "Gym", "Meditation garden", "Heating", "Wheelchair access", "Lift", "Bicycle hire", "Electric car charger"];
export const DRINKS = ["Water", "Herbal tea", "Tea", "Coffee", "Fresh juice", "Smoothies", "Kombucha"];
export const SUITS = ["Solo travellers", "Couples", "Friends and groups", "Families with children", "LGBTQIA+ friendly", "Adults only", "Alcohol-free"];
export const ATMOSPHERE = ["Quiet and restful", "Warm and social", "Active and adventurous", "Spiritual", "Simple and close to nature", "Comfortable and luxurious", "Creative", "Small and personal"];
export const SURROUNDINGS = ["Beach", "Forest", "Mountains", "Lake or river", "Countryside", "Close to nature", "Island", "Jungle", "Desert", "Village", "City"];
export const LEVEL_NAMES: Record<string, string> = { beginner: "Beginners", intermediate: "Intermediate", advanced: "Advanced" };
export const GUESTS: Record<string, string> = { everyone: "Everyone", women: "Women only", men: "Men only" };
/** Addresses a picture can have: our own store, where it was made small and clean, or one of our example photos. Nothing that only looks like them. */
const EXAMPLE_PHOTO = /^https:\/\/images\.unsplash\.com\/[\w-][\w.-]*(?:\?[\w=&.%,:-]*)?$/;
export function keepsPhoto(u: string | null | undefined, store: string, buckets = ["retreat-photos", "profile-photos"]): boolean {
  if (!u) return false;
  if (EXAMPLE_PHOTO.test(u)) return true;
  const at = `${store}/storage/v1/object/public/`;
  return !!store && u.startsWith(at) && /^[\w-]+(?:\/[\w-][\w.-]*)+$/.test(u.slice(at.length)) && buckets.includes(u.slice(at.length).split("/")[0]);
}
export const isPhotoUrl = (u?: string | null): boolean => keepsPhoto(u, process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
/** Tap-to-add ideas. Hosts can edit every line afterwards. */
export const INCLUDED_IDEAS = ["All yoga classes", "Accommodation", "Breakfast", "All meals", "Tea, water and fruit", "Meditation sessions", "Breathwork", "Yoga mats and props", "Bed linen and towels", "Airport pickup", "Airport drop-off", "One massage", "Welcome gift", "Guided walk", "Sound bath", "Wi-fi", "Certificate"];
export const NOT_INCLUDED_IDEAS = ["Flights", "Travel insurance", "Visa fees", "Airport transfers", "Massages and treatments", "Trips not in the programme", "Lunch", "Dinner", "Alcoholic drinks", "Tips"];
/** Questions guests often ask. The host writes the answer. */
export const FAQ_IDEAS = ["Can I come on my own?", "Do I need any yoga experience?", "How old are most guests?", "How many people will be there?", "Can you arrange an airport transfer?", "Can I arrive early or stay longer?", "Can I join for part of the retreat?", "Will I have free time?", "Can you cook for my diet or allergy?", "Is there wi-fi?", "Do I need to bring a yoga mat?", "Can I share a room with a friend?", "Is the venue easy to get around with limited mobility?"];
export const BRING = ["Yoga clothes", "Your own mat (if you prefer)", "A warm layer for evenings", "Sandals or flip-flops", "Swimwear", "Sun cream and a hat", "Insect repellent", "Refillable water bottle", "Torch or head torch", "Journal and pen", "Earplugs", "Plug adapter", "Any medication you need", "Comfortable walking shoes", "Rain jacket", "Cash for extras"];

export const ROOM_KINDS: Record<string, string> = { shared: "Shared room", private: "Private room", dorm: "Dormitory", villa: "Private villa or house", tent: "Tent or glamping" };
export const BEDS: Record<string, string> = { double: "1 double bed", queen: "1 queen bed", king: "1 king bed", twin: "2 single beds (twin)", single: "1 single bed", triple: "3 single beds", bunks: "Bunk beds", mixed: "Mix of beds" };
/** Ready-made room choices: a name, and what it fills in. */
export const ROOM_IDEAS: { name: string; kind: string; bed: string; sleeps: number; feature?: string }[] = [
  { name: "Double room", kind: "private", bed: "double", sleeps: 2 }, { name: "Single room", kind: "private", bed: "single", sleeps: 1 }, { name: "Twin room", kind: "private", bed: "twin", sleeps: 2 },
  { name: "Double room, one person", kind: "private", bed: "double", sleeps: 1 }, { name: "Triple room", kind: "private", bed: "triple", sleeps: 3 }, { name: "Family room", kind: "private", bed: "mixed", sleeps: 4 },
  { name: "Garden view double", kind: "private", bed: "double", sleeps: 2, feature: "Garden view" }, { name: "Sea view double", kind: "private", bed: "double", sleeps: 2, feature: "Sea view" }, { name: "Mountain view double", kind: "private", bed: "double", sleeps: 2, feature: "Mountain view" },
  { name: "Garden view twin", kind: "private", bed: "twin", sleeps: 2, feature: "Garden view" }, { name: "Sea view twin", kind: "private", bed: "twin", sleeps: 2, feature: "Sea view" },
  { name: "Double room with balcony", kind: "private", bed: "double", sleeps: 2, feature: "Balcony or terrace" }, { name: "Ensuite double", kind: "private", bed: "double", sleeps: 2, feature: "Ensuite bathroom" }, { name: "Suite", kind: "private", bed: "king", sleeps: 2, feature: "Ensuite bathroom" },
  { name: "Bed in a twin room", kind: "shared", bed: "twin", sleeps: 2 }, { name: "Bed in a triple room", kind: "shared", bed: "triple", sleeps: 3 }, { name: "Bed in a dormitory", kind: "dorm", bed: "bunks", sleeps: 6 },
  { name: "Bungalow", kind: "villa", bed: "double", sleeps: 2 }, { name: "Private villa", kind: "villa", bed: "double", sleeps: 2 }, { name: "Villa with private pool", kind: "villa", bed: "double", sleeps: 2, feature: "Private pool" }, { name: "Treehouse", kind: "villa", bed: "double", sleeps: 2 },
  { name: "Glamping tent", kind: "tent", bed: "double", sleeps: 2 }, { name: "Yurt", kind: "tent", bed: "double", sleeps: 2 }, { name: "Shared tent", kind: "tent", bed: "twin", sleeps: 2 },
];
export const ROOM_FEATURES = ["Ensuite bathroom", "Shared bathroom", "Air conditioning", "Fan", "Balcony or terrace", "Sea view", "Garden view", "Mountain view", "Wi-fi", "Desk", "Wardrobe", "Mosquito net", "Kettle", "Bathtub", "Private pool", "Kitchen"];

/** Plugs and voltage, so guests pack the right adapter. */
export const ELECTRICITY: Record<string, { plugs: string; volts: string }> = {
  "United Kingdom": { plugs: "G", volts: "230V" }, Ireland: { plugs: "G", volts: "230V" }, Portugal: { plugs: "C, F", volts: "230V" }, Spain: { plugs: "C, F", volts: "230V" },
  France: { plugs: "C, E", volts: "230V" }, Italy: { plugs: "C, F, L", volts: "230V" }, Greece: { plugs: "C, F", volts: "230V" }, Germany: { plugs: "C, F", volts: "230V" },
  Netherlands: { plugs: "C, F", volts: "230V" }, Morocco: { plugs: "C, E", volts: "220V" }, India: { plugs: "C, D, M", volts: "230V" }, "Sri Lanka": { plugs: "D, G, M", volts: "230V" },
  Indonesia: { plugs: "C, F", volts: "230V" }, Thailand: { plugs: "A, B, C, O", volts: "230V" }, Mexico: { plugs: "A, B", volts: "127V" }, "Costa Rica": { plugs: "A, B", volts: "120V" },
  "United States": { plugs: "A, B", volts: "120V" }, Nepal: { plugs: "C, D, M", volts: "230V" }, Peru: { plugs: "A, C", volts: "220V" }, Bali: { plugs: "C, F", volts: "230V" },
};

const lines = (f: FormData, k: string, max = 30) => String(f.get(k) ?? "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, max).map((x) => x.slice(0, 300));
const txt = (f: FormData, k: string, max = 4000) => { const v = String(f.get(k) ?? "").trim().slice(0, max); return v || undefined; };
const picks = (f: FormData, k: string, allowed: string[]) => f.getAll(k).map(String).filter((x) => allowed.includes(x));

const age = (f: FormData, k: string) => { const n = Math.round(Number(f.get(k))); return n > 0 && n <= 100 ? n : undefined; };
const count = (f: FormData, k: string) => { const n = Math.round(Number(f.get(k))); return n > 0 && n <= 200 ? n : undefined; };

/** A YouTube or Vimeo link turned into its privacy-friendly player address, or null for anything else. */
export function videoEmbed(link?: string | null): string | null {
  let u: URL;
  try { u = new URL(String(link ?? "").trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^(www|m)\./, "");
  const yt = host === "youtu.be" ? u.pathname.slice(1) : host === "youtube.com" ? u.searchParams.get("v") ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1] : null;
  if (yt) return /^[\w-]{11}$/.test(yt) ? `https://www.youtube-nocookie.com/embed/${yt}` : null;
  const vimeo = host === "vimeo.com" ? u.pathname.match(/^\/(\d+)/)?.[1] : null;
  return vimeo ? `https://player.vimeo.com/video/${vimeo}?dnt=1` : null;
}

/** Which meals each food photo shows. Only photos on this listing and meals we know are kept. */
function photoMeals(f: FormData, photos: string[]): Record<string, string[]> | undefined {
  let raw: unknown;
  try { raw = JSON.parse(String(f.get("food_photo_meals") || "{}")); } catch { return undefined; }
  const map = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = photos.flatMap((u) => { const picked = Object.hasOwn(map, u) && Array.isArray(map[u]) ? MEALS.filter((m) => (map[u] as unknown[]).includes(m)) : []; return picked.length ? [[u, picked] as const] : []; });
  return out.length ? Object.fromEntries(out) : undefined;
}

/** Read the host's form into details. Programme: "Day 1: Arrive" lines start a day; other lines are its items. */
export function detailsFromForm(f: FormData): RetreatDetails {
  const program: ProgramDay[] = [];
  const dayItems = f.getAll("day_items").map(String), dayPhotos = f.getAll("day_photo").map(String);
  f.getAll("day_title").map(String).slice(0, 60).forEach((t, i) => {
    const items = (dayItems[i] ?? "").split("\n").map((x) => x.trim().replace(/^[-•*]\s*/, "").slice(0, 300)).filter(Boolean).slice(0, 30);
    const title = t.trim().slice(0, 120), photo = isPhotoUrl(dayPhotos[i]) ? dayPhotos[i] : undefined;
    if (title || items.length || photo) program.push({ title: title || `Day ${i + 1}`, items, ...(photo ? { photo } : {}) });
  });
  for (const line of lines(f, "program", 200)) {
    if (/^(day|days)\s*\d/i.test(line) || line.endsWith(":")) program.push({ title: line.replace(/:$/, ""), items: [] });
    else if (program.length) program[program.length - 1].items.push(line.replace(/^[-•*]\s*/, ""));
    else program.push({ title: "Every day", items: [line.replace(/^[-•*]\s*/, "")] });
  }
  const team: TeamMember[] = f.getAll("team_name").map((n, i) => ({ name: String(n).trim().slice(0, 80), role: String(f.getAll("team_role")[i] ?? "").trim().slice(0, 80), bio: String(f.getAll("team_bio")[i] ?? "").trim().slice(0, 1500), photo: isPhotoUrl(String(f.getAll("team_photo")[i] ?? "")) ? String(f.getAll("team_photo")[i]) : undefined })).filter((t) => t.name);
  const airports: Airport[] = f.getAll("ap_code").map((c, i) => ({ code: String(c).trim().toUpperCase().slice(0, 4), name: String(f.getAll("ap_name")[i] ?? "").trim().slice(0, 120), time: String(f.getAll("ap_time")[i] ?? "").trim().slice(0, 60), transfer: String(f.getAll("ap_transfer")[i] ?? "").trim().slice(0, 120) || undefined })).filter((a) => a.code || a.name);
  const faqs: FAQ[] = f.getAll("faq_q").map((q, i) => ({ q: String(q).trim().slice(0, 200), a: String(f.getAll("faq_a")[i] ?? "").trim().slice(0, 1500) })).filter((x) => x.q && x.a);
  const extras: Extra[] = f.getAll("extra_name").map((n, i) => ({ name: String(n).trim().slice(0, 100), price: String(f.getAll("extra_price")[i] ?? "").trim().slice(0, 60), about: String(f.getAll("extra_about")[i] ?? "").trim().slice(0, 300) || undefined })).filter((x) => x.name).slice(0, 20);
  const min = count(f, "min_group"), max = count(f, "max_group");
  const video = txt(f, "video_url", 300);
  const ageLo = age(f, "age_min"), ageHi = age(f, "age_max");
  const guests = String(f.get("guests") ?? "");
  const foodPhotos = f.getAll("food_photos").map(String).filter(isPhotoUrl).slice(0, 12);
  return {
    min_group: min, max_group: max && min && max < min ? min : max, languages: txt(f, "retreat_languages", 300), video_url: videoEmbed(video) ? video : undefined, extras,
    guests: guests === "women" || guests === "men" ? guests : "everyone", suits: picks(f, "suits", SUITS), age_min: ageLo, age_max: ageHi && ageLo && ageHi < ageLo ? undefined : ageHi,
    levels: picks(f, "levels", Object.keys(LEVEL_NAMES)), no_experience: f.get("no_experience") === "on", special: txt(f, "special", 1500),
    atmosphere: picks(f, "atmosphere", ATMOSPHERE), surroundings: picks(f, "surroundings", SURROUNDINGS), same_every_day: f.get("same_every_day") === "on",
    drinks: picks(f, "drinks", DRINKS), by_taxi: txt(f, "by_taxi"), vaccinations: txt(f, "vaccinations"), insurance: f.get("insurance") === "required" ? "required" : "recommended",
    not_included: lines(f, "not_included"), check_in: txt(f, "check_in", 40), check_out: txt(f, "check_out", 40),
    program_intro: txt(f, "program_intro"), program,
    food_about: txt(f, "food_about"), meals: picks(f, "meals", MEALS), diets: picks(f, "diets", DIETS), food_photos: foodPhotos, food_photo_meals: photoMeals(f, foodPhotos),
    team, location_about: txt(f, "location_about"), activities: picks(f, "activities", ACTIVITIES), facilities: picks(f, "facilities", FACILITIES),
    airports, by_air: txt(f, "by_air"), transfers: txt(f, "transfers"), by_train: txt(f, "by_train"), by_bus: txt(f, "by_bus"), by_car: txt(f, "by_car"),
    visa: txt(f, "visa"), what_to_bring: picks(f, "what_to_bring", BRING), seasonal: txt(f, "seasonal"), weather: txt(f, "weather"),
    booking: f.get("booking") === "request" ? "request" : "instant", faqs,
  };
}

/** All free text in the details, for the contact-details scanner. */
export const detailsText = (d: RetreatDetails) => [d.program_intro, ...(d.program ?? []).flatMap((p) => [p.title, ...p.items]), d.food_about, ...(d.team ?? []).flatMap((t) => [t.name, t.role, t.bio]), d.location_about,
  d.by_air, d.transfers, d.by_train, d.by_bus, d.by_car, d.by_taxi, d.visa, d.vaccinations, d.special, d.check_in, d.check_out, ...(d.airports ?? []).flatMap((a) => [a.name, a.time, a.transfer]), d.seasonal, d.weather, ...(d.faqs ?? []).flatMap((x) => [x.q, x.a]), ...(d.not_included ?? []), d.languages, ...(d.extras ?? []).flatMap((x) => [x.name, x.price, x.about])].filter(Boolean).join("\n");

/** Everything in the details as plain rows, so moderators can read and compare it. */
export function detailsRows(d: RetreatDetails): [string, string][] {
  const rows: [string, string | undefined][] = [
    ["Booking", d.booking === "request" ? "Guests contact the host first" : "Instant"], ["Group size", groupText(d)], ["Languages", d.languages],
    ["Who can come", d.guests && GUESTS[d.guests]], ["Good for", d.suits?.join(", ")], ["Ages", ageText(d)], ["Levels", d.levels?.map((x) => LEVEL_NAMES[x]).join(", ")], ["No experience needed", d.no_experience ? "Yes" : ""],
    ["What makes it special", d.special], ["Atmosphere", d.atmosphere?.join(", ")], ["Surroundings", d.surroundings?.join(", ")], ["Video", d.video_url],
    ["Check-in and out", [d.check_in, d.check_out].filter(Boolean).join(" / ")], ["A typical day", d.program_intro],
    ["Programme", d.program?.map((p) => `${p.title}: ${p.items.join("; ")}${p.photo ? " (photo)" : ""}`).join("\n")], ["Not included", d.not_included?.join(", ")],
    ["Optional extras", d.extras?.map((x) => `${x.name} (${x.price || "no price"})${x.about ? `: ${x.about}` : ""}`).join("\n")],
    ["Food", d.food_about], ["Meals", d.meals?.join(", ")], ["Drinks", d.drinks?.join(", ")], ["Diets", d.diets?.join(", ")], ["Food photos", d.food_photos?.map((u, i) => `Photo ${i + 1}: ${d.food_photo_meals?.[u]?.join(", ") ?? "meal not set"}`).join("\n")],
    ["Team", d.team?.map((t) => `${t.name}, ${t.role}: ${t.bio}`).join("\n")], ["The area", d.location_about], ["Activities", d.activities?.join(", ")], ["Facilities", d.facilities?.join(", ")],
    ["Airports", d.airports?.map((a) => `${a.code} ${a.name}, ${a.time}${a.transfer ? `, ${a.transfer}` : ""}`).join("\n")],
    ["By air", d.by_air], ["Transfers", d.transfers], ["By train", d.by_train], ["By bus", d.by_bus], ["By car", d.by_car], ["By taxi", d.by_taxi], ["Visas", d.visa], ["Vaccinations", d.vaccinations], ["Travel insurance", d.insurance === "required" ? "Required" : ""],
    ["What to bring", d.what_to_bring?.join(", ")], ["Seasons", d.seasonal], ["Weather", d.weather], ["FAQs", d.faqs?.map((x) => `${x.q} ${x.a}`).join("\n")],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]?.trim());
}

export const groupText = (d: RetreatDetails) => d.min_group && d.max_group ? (d.min_group === d.max_group ? `${d.max_group} guests` : `${d.min_group} to ${d.max_group} guests`) : d.max_group ? `Up to ${d.max_group} guests` : d.min_group ? `From ${d.min_group} guests` : "";

export const ageText = (d: RetreatDetails) => d.age_min && d.age_max ? `${d.age_min} to ${d.age_max}` : d.age_min ? `${d.age_min} and over` : d.age_max ? `Up to ${d.age_max}` : "";

/** The levels a retreat takes. Older listings only have the single level. */
export function levelsOf(r: { level: string; details?: RetreatDetails | null }): string[] {
  return r.details?.levels?.length ? r.details.levels : r.level === "all" ? Object.keys(LEVEL_NAMES) : [r.level];
}
export function levelText(r: { level: string; details?: RetreatDetails | null }): string {
  const l = levelsOf(r);
  return l.length >= 3 ? "All levels" : l.length === 1 && l[0] === "beginner" ? "Beginners welcome" : l.map((x, i) => (i ? (LEVEL_NAMES[x] ?? x).toLowerCase() : LEVEL_NAMES[x] ?? x)).join(" and ");
}
