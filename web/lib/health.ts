// Medical claims and healing promises (For hosts: "We won't list"). A person decides; this only points them out.
const ILL = "(?:anxiety|depression|trauma|ptsd|stress|insomnia|burn-?out|grief|pain|back pain|injur(?:y|ies)|illness(?:es)?|disease|cancer|diabetes|arthritis|asthma|infertility|addiction|adhd|migraines?|blood pressure|menopause)";
const RULES: RegExp[] = [
  /\b(?:cures?|cured|curing)\b(?!\s+(?:ham|meats?|fish|salmon|bacon|olives))[^.!?\n]{0,30}/gi,
  new RegExp(`\\b(?:heals?|healing|treats?|treating|reverses?|reversing|eliminates?|ends?|gets? rid of)\\s+(?:your\\s+|all\\s+|any\\s+|chronic\\s+)?${ILL}\\b`, "gi"),
  /\b(?:guaranteed?|promises?)\s+(?:to\s+)?(?:heal(?:ing)?|recovery|weight loss)\b/gi,
  /\b(?:clinically|medically|scientifically)\s+proven\b/gi,
  /\b(?:come off|stop taking|replaces?|instead of)\s+(?:your\s+|the\s+|a\s+)?(?:medication|medicine|therapy|doctor)\b/gi,
];
export const healthClaims = (text: string | null | undefined): string[] => (text ? [...new Set(RULES.flatMap((re) => [...text.matchAll(re)].map((m) => m[0].trim())))] : []);
