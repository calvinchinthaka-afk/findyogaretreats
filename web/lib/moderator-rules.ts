// What our moderators check, in one place. The staff page, the listing decision and the picture check all read from here.
// The wording follows the promises on the For hosts page: change both together.
export type Rule = { key: string; text: string; how?: string };
export type RuleGroup = { key: "pictures" | "listing" | "host" | "teacher" | "messages" | "reviews" | "doubt"; title: string; when: string; rules: Rule[] };

export const RULES: RuleGroup[] = [
  { key: "pictures", title: "Pictures and videos", when: "Every picture and video on a listing, room, teacher page or profile.", rules: [
    { key: "logos", text: "No logos or watermarks", how: "Look in the corners and along the bottom edge. Open the picture full size if you’re not sure. Watch videos to the end." },
    { key: "words", text: "No added text, QR codes, phone numbers or web addresses" },
    { key: "own", text: "They look like the host’s own photos, not stock photos", how: "Be careful if one looks like an advert, or if the plants, light or buildings don’t suit the country. Ask the host for another photo of the same spot." },
    { key: "place", text: "They show this venue, its rooms, food, classes or people", how: "Compare them with each other and with what you saw on the video call." },
    { key: "edited", text: "Nothing looks computer-made or heavily edited", how: "Look closely at hands, faces, signs and straight lines." },
    { key: "people", text: "Guests have agreed to be shown, and nobody under 18 can be recognised", how: "If you see a guest or a child, ask the host for written consent first. For a child it must come from a parent or guardian." },
  ] },
  { key: "listing", title: "Retreat listings", when: "Before you approve a new listing or a change to one.", rules: [
    { key: "original", text: "The words describe this retreat and aren’t copied", how: "Put one full sentence into a search engine. If it’s on someone else’s site, ask the host about it." },
    { key: "qualified", text: "A qualified teacher leads the yoga" },
    { key: "sense", text: "The price, deposit, dates, place and what’s included make sense together", how: "Ask the host if the price looks far too low for what’s included." },
    { key: "booking", text: "It doesn’t ask guests to pay or book anywhere else" },
    { key: "medical", text: "No medical claims, and no “healing” promises we can’t check" },
  ] },
  { key: "host", title: "Is this host genuine?", when: "Before a host is verified. Check again if their name, bank or venue changes.", rules: [
    { key: "stripe", text: "Stripe has passed their ID and bank account" },
    { key: "names", text: "The names on the account, certificate and insurance match", how: "If they don’t, ask why and write the answer in the note. A business name or married name is a fair reason." },
    { key: "register", text: "You found the teacher on the public register yourself", how: "Go to the issuing body’s own website. Don’t use a link or phone number printed on the document." },
    { key: "insurer", text: "The insurer confirmed the cover", how: "It should cover teaching yoga at this venue and in this country, on the retreat dates, for at least £5 million or the local equivalent." },
    { key: "venue", text: "You saw the venue on a live video call, and it matches the photos", how: "Ask them to walk from the shala to a bedroom without stopping the video." },
    { key: "online", text: "Their website and social pages belong to them", how: "Look for older posts and real classes, not only new pages with a few photos." },
  ] },
  { key: "teacher", title: "Teacher pages", when: "When a teacher page is added or changed.", rules: [
    { key: "person", text: "The photo shows one real person, and it’s this teacher", how: "Compare it with the video call or their social pages." },
    { key: "certificate", text: "You can find their main certificate on the public register" },
    { key: "agreed", text: "If a host made the page, the teacher has agreed to it", how: "If you’re not sure, ask the host to put you in touch with the teacher." },
    { key: "contact", text: "No contact details, links to book elsewhere or health promises in the text" },
  ] },
  { key: "messages", title: "Messages, Community and reports", when: "When something is held, flagged or reported.", rules: [
    { key: "details", text: "Keep back phone numbers, emails, links and social names sent before a booking", how: "If it’s only a price, a time or a flight number, deliver it." },
    { key: "around", text: "Nobody is asked to pay or book outside the site", how: "If a host does it, remind them of the rule. If they do it again, tell an admin." },
    { key: "honest", text: "Community posts by hosts are helpful and honest, not adverts" },
    { key: "kind", text: "Nothing is abusive, hateful or illegal", how: "Remove it first, then tell an admin." },
    { key: "danger", text: "Deal with scam and safety reports before anything else" },
    { key: "trust", text: "Only mark a host as Trusted when all their checks have passed, their reviews are good and nothing has been flagged", how: "You can change it back at any time on the host’s page." },
  ] },
  { key: "reviews", title: "Reviews", when: "When someone reports a review.", rules: [
    { key: "stayed", text: "It comes from a guest who booked and stayed", how: "The site only accepts a review that belongs to a booking, one for each booking." },
    { key: "ownreview", text: "Hosts don’t review their own retreat or offer anything for a review", how: "The site stops a host from booking their own retreat." },
    { key: "bad", text: "A low score or a complaint is never a reason to remove a review" },
    { key: "remove", text: "Only remove hate speech, personal details, or something that isn’t about the retreat" },
  ] },
  { key: "doubt", title: "If something doesn’t add up", when: "Any time you’re not sure.", rules: [
    { key: "ask", text: "Ask the host a plain question first", how: "Most odd things have a simple answer." },
    { key: "wait", text: "Don’t approve anything while you wait for the answer", how: "Choose “Changes needed” and say what you need to see." },
    { key: "urgent", text: "If you think it’s a scam, or someone could be hurt, tell an admin straight away", how: "A host can be suspended from their page. That hides all their listings." },
    { key: "private", text: "Never send documents or guest details outside the site" },
    { key: "write", text: "Write down what you checked and why you decided", how: "Use the note box. It stays in the activity log." },
  ] },
];

type Key = RuleGroup["key"];
export const rulesFor = (...groups: Key[]): Rule[] => RULES.filter((g) => groups.includes(g.key)).flatMap((g) => g.rules);
/** The points a moderator hasn't ticked yet. Each tick box is called ok_<key>. */
export const unticked = (f: FormData, ...groups: Key[]): string[] => rulesFor(...groups).map((r) => r.key).filter((k) => f.get(`ok_${k}`) !== "on");

/** Why a picture was taken down, as told to its owner. */
export const PICTURE_REASONS: Record<string, string> = {
  logos: "It has a logo or watermark.", words: "It shows text, a QR code or contact details.", own: "It looks like a stock photo or someone else’s picture.",
  people: "It shows a guest or a child, and we need their written consent first.",
  place: "It doesn’t show this place or person.", edited: "It looks computer-made or heavily edited.",
};
