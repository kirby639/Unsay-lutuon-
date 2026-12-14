// Tri-lingual (English, Tagalog, Cebuano) ingredient normalization and synonym dictionary

export interface IngredientMeta {
  canonical: string;
  english: string;
  cebuano: string;
  category: "protein" | "vegetable" | "pantry" | "grain" | "dairy";
  aliases: string[];
}

export const INGREDIENT_ONTOLOGY: IngredientMeta[] = [
  {
    canonical: "itlog",
    english: "egg",
    cebuano: "itlog",
    category: "protein",
    aliases: ["itlog", "egg", "eggs", "salted egg", "itlog na maalat"],
  },
  {
    canonical: "manok",
    english: "chicken",
    cebuano: "manok",
    category: "protein",
    aliases: ["manok", "chicken", "chicken breast", "chicken thigh", "chicken wings", "karne ng manok"],
  },
  {
    canonical: "baboy",
    english: "pork",
    cebuano: "baboy",
    category: "protein",
    aliases: ["baboy", "pork", "pork belly", "liempo", "kasim", "pork chop", "giniling na baboy", "ground pork"],
  },
  {
    canonical: "baka",
    english: "beef",
    cebuano: "baka",
    category: "protein",
    aliases: ["baka", "beef", "beef sirloin", "ground beef", "karne ng baka", "brisket"],
  },
  {
    canonical: "isda",
    english: "fish",
    cebuano: "isda",
    category: "protein",
    aliases: ["isda", "fish", "bangus", "milkfish", "tilapia", "galunggong", "tuna", "mackerel", "lapu-lapu"],
  },
  {
    canonical: "sardinas",
    english: "canned sardines",
    cebuano: "sardinas",
    category: "protein",
    aliases: ["sardinas", "sardines", "canned sardines"],
  },
  {
    canonical: "hotdog",
    english: "hotdog",
    cebuano: "hotdog",
    category: "protein",
    aliases: ["hotdog", "hotdogs", "sausage", "longganisa"],
  },
  {
    canonical: "corned beef",
    english: "corned beef",
    cebuano: "corned beef",
    category: "protein",
    aliases: ["corned beef", "canned beef"],
  },
  {
    canonical: "tinapa",
    english: "smoked fish",
    cebuano: "tinapa",
    category: "protein",
    aliases: ["tinapa", "smoked fish", "tuyo", "dried fish", "bulad", "daing"],
  },
  {
    canonical: "hipon",
    english: "shrimp",
    cebuano: "pasayan",
    category: "protein",
    aliases: ["hipon", "shrimp", "prawns", "pasayan", "suaje", "pusit", "squid", "nukos"],
  },
  {
    canonical: "tokwa",
    english: "tofu",
    cebuano: "tokwa",
    category: "protein",
    aliases: ["tokwa", "tofu", "firm tofu", "tahure"],
  },
  {
    canonical: "kamatis",
    english: "tomato",
    cebuano: "kamatis",
    category: "vegetable",
    aliases: ["kamatis", "tomato", "tomatoes"],
  },
  {
    canonical: "sibuyas",
    english: "onion",
    cebuano: "sibuyas",
    category: "vegetable",
    aliases: ["sibuyas", "onion", "onions", "red onion", "bombay", "ahos nga pula"],
  },
  {
    canonical: "bawang",
    english: "garlic",
    cebuano: "ahos",
    category: "vegetable",
    aliases: ["bawang", "garlic", "ahos"],
  },
  {
    canonical: "luya",
    english: "ginger",
    cebuano: "luy-a",
    category: "vegetable",
    aliases: ["luya", "ginger", "luy-a"],
  },
  {
    canonical: "sili",
    english: "chili",
    cebuano: "sili",
    category: "vegetable",
    aliases: ["sili", "chili", "chili pepper", "siling labuyo", "siling haba", "jalapeno"],
  },
  {
    canonical: "repolyo",
    english: "cabbage",
    cebuano: "repolyo",
    category: "vegetable",
    aliases: ["repolyo", "cabbage", "pechay", "bok choy"],
  },
  {
    canonical: "kangkong",
    english: "water spinach",
    cebuano: "tangkong",
    category: "vegetable",
    aliases: ["kangkong", "water spinach", "tangkong", "spinach", "malunggay", "kamunggay"],
  },
  {
    canonical: "talong",
    english: "eggplant",
    cebuano: "talong",
    category: "vegetable",
    aliases: ["talong", "eggplant", "eggplants", "aubergine"],
  },
  {
    canonical: "patatas",
    english: "potato",
    cebuano: "patatas",
    category: "vegetable",
    aliases: ["patatas", "potato", "potatoes"],
  },
  {
    canonical: "carrots",
    english: "carrot",
    cebuano: "karots",
    category: "vegetable",
    aliases: ["carrots", "carrot", "karots"],
  },
  {
    canonical: "kalabasa",
    english: "squash",
    cebuano: "kalabasa",
    category: "vegetable",
    aliases: ["kalabasa", "squash", "pumpkin", "kabocha"],
  },
  {
    canonical: "sitaw",
    english: "string beans",
    cebuano: "batong",
    category: "vegetable",
    aliases: ["sitaw", "string beans", "long beans", "batong", "green beans", "baguio beans"],
  },
  {
    canonical: "ampalaya",
    english: "bitter gourd",
    cebuano: "paliya",
    category: "vegetable",
    aliases: ["ampalaya", "bitter gourd", "bitter melon", "paliya"],
  },
  {
    canonical: "upo",
    english: "bottle gourd",
    cebuano: "upo",
    category: "vegetable",
    aliases: ["upo", "bottle gourd", "sayote", "chayote"],
  },
  {
    canonical: "mais",
    english: "corn",
    cebuano: "mais",
    category: "vegetable",
    aliases: ["mais", "corn", "sweet corn"],
  },
  {
    canonical: "kanin",
    english: "rice",
    cebuano: "kan-on",
    category: "grain",
    aliases: ["kanin", "rice", "cooked rice", "bahaw", "kan-on", "bugas", "leftover rice"],
  },
  {
    canonical: "pasta",
    english: "pasta",
    cebuano: "pasta",
    category: "grain",
    aliases: ["pasta", "spaghetti", "macaroni", "noodles", "pancit", "bihon", "canton", "sotanghon"],
  },
  {
    canonical: "gatas",
    english: "milk",
    cebuano: "gatas",
    category: "dairy",
    aliases: ["gatas", "milk", "evaporated milk", "condensed milk", "gata", "coconut milk", "tuno"],
  },
  {
    canonical: "toyo",
    english: "soy sauce",
    cebuano: "toyo",
    category: "pantry",
    aliases: ["toyo", "soy sauce"],
  },
  {
    canonical: "suka",
    english: "vinegar",
    cebuano: "suka",
    category: "pantry",
    aliases: ["suka", "vinegar", "cane vinegar", "calamansi", "kalamansi", "lemonsito"],
  },
  {
    canonical: "bagoong",
    english: "shrimp paste",
    cebuano: "ginamos",
    category: "pantry",
    aliases: ["bagoong", "shrimp paste", "ginamos", "alamang", "patis", "fish sauce"],
  },
  {
    canonical: "monggo",
    english: "mung beans",
    cebuano: "monggos",
    category: "protein",
    aliases: ["monggo", "munggo", "mung beans", "monggos"],
  },
  {
    canonical: "peanuts",
    english: "peanuts",
    cebuano: "mani",
    category: "pantry",
    aliases: ["peanuts", "peanut", "mani", "peanut butter"],
  },
];

// Build fast lookup map from any alias to canonical Filipino name
const ALIAS_MAP = new Map<string, string>();
for (const entry of INGREDIENT_ONTOLOGY) {
  ALIAS_MAP.set(entry.canonical.toLowerCase(), entry.canonical);
  for (const alias of entry.aliases) {
    ALIAS_MAP.set(alias.toLowerCase(), entry.canonical);
  }
}

export function normalizeIngredientName(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return "";
  const exact = ALIAS_MAP.get(cleaned);
  if (exact) return exact;
  // Strip trailing 's' for simple English plurals
  if (cleaned.length > 3 && cleaned.endsWith("s")) {
    const singular = ALIAS_MAP.get(cleaned.slice(0, -1));
    if (singular) return singular;
  }
  return cleaned;
}

export const ALLERGEN_SYNONYMS: Record<string, string[]> = {
  peanut: ["peanut", "peanuts", "mani", "peanut butter", "kare-kare"],
  peanuts: ["peanut", "peanuts", "mani", "peanut butter", "kare-kare"],
  mani: ["peanut", "peanuts", "mani", "peanut butter"],
  egg: ["egg", "eggs", "itlog", "mayonnaise"],
  eggs: ["egg", "eggs", "itlog", "mayonnaise"],
  itlog: ["egg", "eggs", "itlog", "mayonnaise"],
  shrimp: ["shrimp", "hipon", "pasayan", "bagoong", "alamang", "shellfish", "seafood"],
  hipon: ["shrimp", "hipon", "pasayan", "bagoong", "alamang", "shellfish", "seafood"],
  pasayan: ["shrimp", "hipon", "pasayan", "bagoong", "alamang", "shellfish"],
  shellfish: ["shrimp", "hipon", "pasayan", "pusit", "squid", "bagoong", "alamang", "oyster", "crab", "shellfish"],
  seafood: ["fish", "isda", "sardinas", "tinapa", "tuyo", "patis", "bagoong", "hipon", "shrimp", "pusit", "squid", "seafood"],
  fish: ["fish", "isda", "bangus", "tilapia", "galunggong", "sardinas", "tinapa", "tuyo", "patis"],
  isda: ["fish", "isda", "bangus", "tilapia", "galunggong", "sardinas", "tinapa", "tuyo", "patis"],
  dairy: ["milk", "gatas", "butter", "cheese", "cream", "dairy", "evaporated milk"],
  milk: ["milk", "gatas", "butter", "cheese", "cream", "dairy", "evaporated milk"],
  gatas: ["milk", "gatas", "butter", "cheese", "cream", "dairy"],
  soy: ["soy", "toyo", "soy sauce", "tokwa", "tofu", "tausi"],
  toyo: ["soy", "toyo", "soy sauce", "tokwa", "tofu"],
  gluten: ["gluten", "wheat", "flour", "pasta", "noodles", "bread", "toyo", "soy sauce"],
  pork: ["pork", "baboy", "liempo", "bacon", "ham", "hotdog", "longganisa"],
  baboy: ["pork", "baboy", "liempo", "bacon", "ham", "hotdog", "longganisa"],
};

export function expandAllergenTerms(rawAllergies: string[]): string[] {
  const terms = new Set<string>();
  for (const raw of rawAllergies) {
    const clean = raw.trim().toLowerCase();
    if (!clean) continue;
    const stemmed = clean.length > 3 && clean.endsWith("s") ? clean.slice(0, -1) : clean;
    terms.add(clean);
    terms.add(stemmed);
    const canonical = normalizeIngredientName(clean);
    if (canonical) terms.add(canonical);
    for (const key of [clean, stemmed, canonical]) {
      const syns = ALLERGEN_SYNONYMS[key];
      if (syns) {
        for (const s of syns) terms.add(s);
      }
    }
  }
  return Array.from(terms);
}
