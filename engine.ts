import { FILIPINO_RECIPES } from "../data/filipinoRecipes.ts";
import {
  expandAllergenTerms,
  INGREDIENT_ONTOLOGY,
  normalizeIngredientName,
} from "../data/ingredients.ts";
import { getRecipeProvenance } from "../data/sources.ts";
import { UnsafeResultError, violates } from "../safety.ts";
import type {
  ChatMessage,
  DatasetRecipe,
  DatasetStats,
  DishImageKey,
  GenerateOptions,
  Recipe,
  WeightGoal,
} from "../types.ts";

// ---------------------------------------------------------------------------
// 1. TF-IDF Vector Space Model + Cosine Similarity
// ---------------------------------------------------------------------------

type SparseVector = Map<string, number>;

const KNOWN_CANONICALS = new Set(INGREDIENT_ONTOLOGY.map((m) => m.canonical));

const PRIMARY_ANCHOR_INGREDIENTS = new Set([
  "manok",
  "baboy",
  "baka",
  "isda",
  "sardinas",
  "hotdog",
  "corned beef",
  "tinapa",
  "hipon",
  "tokwa",
  "monggo",
  "itlog",
]);

const PANTRY_STAPLES = new Set([
  "bawang",
  "sibuyas",
  "luya",
  "toyo",
  "suka",
  "sili",
  "kamatis",
]);

function extractIngredientCanonicals(ing: { canonical: string; name: string }): string[] {
  if (ing.canonical === "pantry") return [];
  const results = new Set<string>([ing.canonical]);
  const mainPart = ing.name.replace(/\([^)]*\)/g, "").trim();
  const segments = mainPart
    .split(/[&,+]/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    const norm = normalizeIngredientName(seg);
    if (KNOWN_CANONICALS.has(norm)) {
      results.add(norm);
    }
  }
  return Array.from(results);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1);
}

function recipeToTokens(d: DatasetRecipe): string[] {
  const tokens: string[] = [];
  for (const ing of d.ingredients) {
    if (ing.canonical === "pantry") continue;
    const canonicals = extractIngredientCanonicals(ing);
    for (const canon of canonicals) {
      const repeats = PRIMARY_ANCHOR_INGREDIENTS.has(canon)
        ? 4
        : PANTRY_STAPLES.has(canon)
        ? 1
        : ing.essential
        ? 2
        : 1;
      for (let i = 0; i < repeats; i++) {
        tokens.push(canon);
      }
    }
    for (const word of tokenize(ing.name)) {
      tokens.push(word);
    }
  }
  for (const word of tokenize(`${d.name} ${d.category} ${d.flavor_profile} ${d.region}`)) {
    tokens.push(word);
  }
  return tokens;
}

class TfIdfModel {
  private idf = new Map<string, number>();
  private recipeVectors = new Map<string, SparseVector>();

  constructor(corpus: DatasetRecipe[]) {
    const docFreq = new Map<string, number>();
    const docTokens = new Map<string, string[]>();

    for (const doc of corpus) {
      const tokens = recipeToTokens(doc);
      docTokens.set(doc.id, tokens);
      const unique = new Set(tokens);
      for (const term of unique) {
        docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
      }
    }

    const totalDocs = corpus.length;
    for (const [term, df] of docFreq.entries()) {
      this.idf.set(term, Math.log((totalDocs + 1) / (df + 1)) + 1);
    }

    for (const doc of corpus) {
      const tokens = docTokens.get(doc.id) ?? [];
      this.recipeVectors.set(doc.id, this.vectorize(tokens));
    }
  }

  vectorize(tokens: string[]): SparseVector {
    const tf = new Map<string, number>();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }
    const vec: SparseVector = new Map();
    let normSq = 0;
    for (const [term, count] of tf.entries()) {
      const idfVal = this.idf.get(term) ?? 1;
      const weight = (1 + Math.log(count)) * idfVal;
      vec.set(term, weight);
      normSq += weight * weight;
    }
    const norm = Math.sqrt(normSq) || 1;
    for (const [term, w] of vec.entries()) {
      vec.set(term, w / norm);
    }
    return vec;
  }

  cosineSimilarity(queryVec: SparseVector, recipeId: string): number {
    const docVec = this.recipeVectors.get(recipeId);
    if (!docVec) return 0;
    let dot = 0;
    for (const [term, qWeight] of queryVec.entries()) {
      const dWeight = docVec.get(term);
      if (dWeight !== undefined) {
        dot += qWeight * dWeight;
      }
    }
    return Math.max(0, Math.min(1, dot));
  }
}

const tfidfModel = new TfIdfModel(FILIPINO_RECIPES);

// ---------------------------------------------------------------------------
// 2. Association-Rule Mining (Support, Confidence & Lift for Pantry Pairings)
// ---------------------------------------------------------------------------

export interface CompanionSuggestion {
  ingredient: string;
  confidence: number;
  lift: number;
  sharedDishes: number;
}

const recipeCanonicals = FILIPINO_RECIPES.map((r) => ({
  id: r.id,
  items: new Set(
    r.ingredients.filter((i) => i.canonical !== "pantry").map((i) => i.canonical)
  ),
}));

const itemSupportCount = new Map<string, number>();
for (const r of recipeCanonicals) {
  for (const item of r.items) {
    itemSupportCount.set(item, (itemSupportCount.get(item) ?? 0) + 1);
  }
}

export function recommendCompanionIngredients(
  selectedRaw: string[],
  limit = 5
): CompanionSuggestion[] {
  const selected = Array.from(
    new Set(selectedRaw.map(normalizeIngredientName).filter(Boolean))
  );
  if (selected.length === 0) return [];

  const selectedSet = new Set(selected);
  const totalDocs = recipeCanonicals.length;

  // Find dishes containing at least one selected ingredient
  const matchingDocs = recipeCanonicals.filter((r) =>
    selected.some((s) => r.items.has(s))
  );
  if (matchingDocs.length === 0) return [];

  const candidateStats = new Map<string, { coCount: number; scoreSum: number }>();
  for (const doc of matchingDocs) {
    const overlapCount = selected.filter((s) => doc.items.has(s)).length;
    for (const candidate of doc.items) {
      if (selectedSet.has(candidate)) continue;
      const prev = candidateStats.get(candidate) ?? { coCount: 0, scoreSum: 0 };
      candidateStats.set(candidate, {
        coCount: prev.coCount + 1,
        scoreSum: prev.scoreSum + overlapCount,
      });
    }
  }

  const suggestions: CompanionSuggestion[] = [];
  for (const [ingredient, stat] of candidateStats.entries()) {
    const confidence = stat.coCount / matchingDocs.length;
    const baseProb = (itemSupportCount.get(ingredient) ?? 1) / totalDocs;
    const lift = baseProb > 0 ? confidence / baseProb : 1;
    suggestions.push({
      ingredient,
      confidence: Math.round(confidence * 100),
      lift: Math.round(lift * 100) / 100,
      sharedDishes: stat.coCount,
    });
  }

  suggestions.sort((a, b) => {
    const scoreA = a.confidence * 0.65 + a.lift * 15;
    const scoreB = b.confidence * 0.65 + b.lift * 15;
    return scoreB - scoreA;
  });

  return suggestions.slice(0, limit);
}

// ---------------------------------------------------------------------------
// 3. Multinomial Naive Bayes Classifier for Cooking Q&A Intents
// ---------------------------------------------------------------------------

type QuestionIntent =
  | "equipment_adaptation"
  | "ingredient_substitution"
  | "storage_reheating"
  | "food_safety"
  | "cooking_time"
  | "spice_adjustment"
  | "portion_scaling"
  | "off_topic";

const INTENT_TRAINING_DATA: Record<QuestionIntent, string[]> = {
  equipment_adaptation: [
    "can i cook this in an air fryer",
    "how to make this in a rice cooker",
    "can i use an oven or microwave instead of stove",
    "what oven temperature should i use",
    "steamer instructions for this dish",
    "puwede ba ito lutuin sa rice cooker o air fryer",
    "pwede ba ni sa air fryer o kalan",
  ],
  ingredient_substitution: [
    "what can i substitute if i dont have tomato",
    "can i swap pork for tofu or chicken",
    "alternative ingredient for vinegar or soy sauce",
    "no kamatis what can i replace it with",
    "anong puwedeng pamalit sa sangkap",
    "unsay pwede ipuli nga sangkap",
  ],
  storage_reheating: [
    "how long can i store leftovers in the fridge",
    "can i freeze and reheat this dish tomorrow",
    "best way to keep leftovers fresh",
    "paano itabi at i-reheat ang tirang ulam",
    "unsaon pagtago sa sobra ug pag-init pag-usab",
  ],
  food_safety: [
    "how do i know the chicken or pork is safe and cooked",
    "is it safe if egg is slightly runny",
    "internal temperature food safety check",
    "paano malalaman kung luto na at ligtas kainin",
    "luwas ba kan-on ug unsaon pagkahibalo kung luto na",
  ],
  cooking_time: [
    "how many minutes does this take to cook",
    "can i make this faster in 15 minutes",
    "total preparation and simmering time",
    "ilang minuto ito lutuin",
    "pila ka minuto kini lutoon",
  ],
  spice_adjustment: [
    "how can i make this less spicy for kids",
    "how spicy is this dish can i remove chili",
    "paano gawing hindi maanghang",
    "unsaon paghimo nga dili halang",
  ],
  portion_scaling: [
    "how do i double the recipe for 6 people",
    "adjust serving size for more guests",
    "paano dagdagan ang serving para sa anim na tao",
    "unsaon pagpadako sa serving para sa daghang tawo",
  ],
  off_topic: [
    "who won the basketball game yesterday",
    "write me a poem about space and planets",
    "what is the weather forecast today",
    "solve this algebra calculus equation",
    "tell me a joke about computers",
  ],
};

const QA_STOPWORDS = new Set([
  "how",
  "much",
  "many",
  "should",
  "can",
  "could",
  "would",
  "will",
  "do",
  "does",
  "did",
  "is",
  "are",
  "was",
  "were",
  "be",
  "to",
  "of",
  "in",
  "on",
  "for",
  "with",
  "this",
  "that",
  "the",
  "and",
  "or",
  "if",
  "my",
  "you",
  "it",
  "what",
  "why",
  "when",
  "where",
  "me",
  "ba",
  "ko",
  "ni",
  "sa",
  "ang",
  "na",
  "nga",
  "ug",
  "og",
  "ito",
  "kini",
]);

function tokenizeQa(text: string): string[] {
  return tokenize(text).filter((t) => !QA_STOPWORDS.has(t));
}

class NaiveBayesClassifier {
  private vocab = new Set<string>();
  private classDocCounts = new Map<QuestionIntent, number>();
  private classWordCounts = new Map<QuestionIntent, Map<string, number>>();
  private classTotalWords = new Map<QuestionIntent, number>();
  private totalDocs = 0;

  constructor(data: Record<QuestionIntent, string[]>) {
    for (const [intent, samples] of Object.entries(data) as [
      QuestionIntent,
      string[]
    ][]) {
      this.classDocCounts.set(intent, samples.length);
      this.totalDocs += samples.length;
      const wordMap = new Map<string, number>();
      let totalWords = 0;
      for (const sample of samples) {
        for (const w of tokenizeQa(sample)) {
          this.vocab.add(w);
          wordMap.set(w, (wordMap.get(w) ?? 0) + 1);
          totalWords += 1;
        }
      }
      this.classWordCounts.set(intent, wordMap);
      this.classTotalWords.set(intent, totalWords);
    }
  }

  predict(text: string): { intent: QuestionIntent; confidence: number; knownHits: number } {
    const words = tokenizeQa(text);
    const knownHits = words.filter((w) => this.vocab.has(w)).length;
    const vocabSize = this.vocab.size || 1;
    const logScores: { intent: QuestionIntent; logProb: number }[] = [];

    for (const [intent, docCount] of this.classDocCounts.entries()) {
      let logProb = Math.log(docCount / this.totalDocs);
      const wordMap = this.classWordCounts.get(intent)!;
      const totalWords = this.classTotalWords.get(intent) ?? 0;

      for (const w of words) {
        const count = wordMap.get(w) ?? 0;
        // Laplace smoothing
        logProb += Math.log((count + 1) / (totalWords + vocabSize));
      }
      logScores.push({ intent, logProb });
    }

    logScores.sort((a, b) => b.logProb - a.logProb);
    const maxLog = logScores[0].logProb;
    const expSum = logScores.reduce((acc, s) => acc + Math.exp(s.logProb - maxLog), 0);
    const confidence = Math.exp(0) / expSum;

    return { intent: logScores[0].intent, confidence, knownHits };
  }
}

const intentClassifier = new NaiveBayesClassifier(INTENT_TRAINING_DATA);

// ---------------------------------------------------------------------------
// 4. Shared Helpers & Public API
// ---------------------------------------------------------------------------

const DIFFICULTY_TL: Record<string, string> = {
  Easy: "Madali",
  Medium: "Katamtaman",
  Hard: "Mahirap",
};

const DIFFICULTY_CEB: Record<string, string> = {
  Easy: "Sayon",
  Medium: "Kasarangan",
  Hard: "Lisod",
};

export function getDatasetStats(): DatasetStats {
  const regions = new Set(FILIPINO_RECIPES.map((r) => r.region));
  const categories = Array.from(new Set(FILIPINO_RECIPES.map((r) => r.category)));
  const totalAliases = INGREDIENT_ONTOLOGY.reduce(
    (acc, item) => acc + item.aliases.length,
    0
  );
  return {
    totalRecipes: FILIPINO_RECIPES.length,
    totalIngredientAliases: totalAliases,
    regionsCount: regions.size,
    categories,
    languages: ["English", "Tagalog", "Cebuano"],
  };
}

export function getCatalogRecipes(lang = "English"): Recipe[] {
  return FILIPINO_RECIPES.map((d) => toPublicRecipe(d, d.base_servings, lang, [], []));
}

function formatQuantity(qty: number): string {
  const rounded = Math.round(qty * 4) / 4;
  if (rounded <= 0) return "1/4";
  const whole = Math.floor(rounded);
  const frac = rounded - whole;
  const fracMap: Record<number, string> = {
    0.25: "1/4",
    0.5: "1/2",
    0.75: "3/4",
  };
  const fracStr = fracMap[frac] ?? "";
  if (whole === 0) return fracStr || rounded.toFixed(1);
  return fracStr ? `${whole} ${fracStr}` : String(whole);
}

function localizeDescription(d: DatasetRecipe, lang: string): string {
  if (lang === "Tagalog") return d.description_tl;
  if (lang === "Cebuano") return d.description_ceb;
  return d.description;
}

function localizeDifficulty(diff: string, lang: string): string {
  if (lang === "Tagalog") return DIFFICULTY_TL[diff] ?? diff;
  if (lang === "Cebuano") return DIFFICULTY_CEB[diff] ?? diff;
  return diff;
}

function localizeSafetyNote(note: string, lang: string): string {
  if (!note) return "";
  if (lang === "Tagalog") {
    return `${note} (Siguraduhing lutong-luto bago ihain.)`;
  }
  if (lang === "Cebuano") {
    return `${note} (Siguroa nga luto kaayo sa dili pa isilbi.)`;
  }
  return note;
}

function regionMatchBonus(dishRegion: string, targetRegion: string): number {
  const normTarget = targetRegion.trim().toLowerCase();
  if (!normTarget || normTarget === "all") return 0;

  const dr = dishRegion.toLowerCase();
  if (normTarget === "luzon" && /luzon|tagalog|ilocos|bicol|pampanga/.test(dr)) {
    return 0.38;
  }
  if (normTarget === "visayas" && /visaya|bacolod|iloilo|cebu/.test(dr)) {
    return 0.38;
  }
  if (normTarget === "mindanao" && /mindanao/.test(dr)) {
    return 0.38;
  }
  if (dr.includes("nationwide") || dr.includes("filipino-chinese")) {
    return 0;
  }
  return -0.12;
}

function isStandaloneGrainDish(d: DatasetRecipe): boolean {
  return (
    d.category === "Almusal" ||
    d.ingredients.some((i) => i.canonical === "kanin" || i.canonical === "pasta") ||
    /silog|lugaw|champorado|pancit|spaghetti|arroz|goto/i.test(d.name)
  );
}

function computeWeightFit(
  d: DatasetRecipe,
  weightKg: number | null | undefined,
  weightGoal: WeightGoal,
  lang: string
): { bonus: number; targetMealCalories?: number; guidance?: string } {
  if (typeof weightKg !== "number" || !Number.isFinite(weightKg) || weightKg < 25 || weightKg > 250) {
    return { bonus: 0 };
  }

  const kcalPerKg = weightGoal === "lose" ? 24 : weightGoal === "gain" ? 36 : 30;
  const mealBudget = Math.round((weightKg * kcalPerKg) / 3);
  const standalone = isStandaloneGrainDish(d);
  const dishTarget = standalone ? mealBudget : Math.max(150, mealBudget - 200);
  const diff = d.calories_per_serving - dishTarget;
  const ratio = Math.abs(diff) / Math.max(200, dishTarget);
  const bonus = Math.max(-0.22, 0.28 - ratio * 0.45);

  const kcal = d.calories_per_serving;
  let guidance: string;

  if (standalone) {
    if (diff > 110) {
      guidance =
        lang === "Tagalog"
          ? `~${kcal} kcal/serving vs ${mealBudget} kcal goal (${weightKg} kg) — bawasan nang kaunti ang kanin o serving.`
          : lang === "Cebuano"
          ? `~${kcal} kcal/serving vs ${mealBudget} kcal goal (${weightKg} kg) — gamaya lang ang takos sa kan-on o serving.`
          : `~${kcal} kcal/serving vs ${mealBudget} kcal/meal target (${weightKg} kg) — keep to a 3/4 serving to stay on target.`;
    } else if (diff < -120 && weightGoal === "gain") {
      guidance =
        lang === "Tagalog"
          ? `~${kcal} kcal/serving vs ${mealBudget} kcal goal (${weightKg} kg) — dagdagan ng itlog o 1.5 servings.`
          : lang === "Cebuano"
          ? `~${kcal} kcal/serving vs ${mealBudget} kcal goal (${weightKg} kg) — dugangi og itlog o 1.5 ka serving.`
          : `~${kcal} kcal/serving vs ${mealBudget} kcal/meal target (${weightKg} kg) — add a side egg or 1.5x portion to hit your gain goal.`;
    } else {
      guidance =
        lang === "Tagalog"
          ? `~${kcal} kcal/serving — sakto sa ${mealBudget} kcal/meal target para sa ${weightKg} kg.`
          : lang === "Cebuano"
          ? `~${kcal} kcal/serving — sakto sa ${mealBudget} kcal/meal target para sa ${weightKg} kg.`
          : `~${kcal} kcal/serving — aligns well with your ${mealBudget} kcal/meal target (${weightKg} kg).`;
    }
  } else {
    const withOneCupRice = kcal + 200;
    if (withOneCupRice > mealBudget + 100) {
      guidance =
        lang === "Tagalog"
          ? `~${kcal} kcal ulam + 1/2 cup kanin (~100 kcal) para manatili malapit sa ${mealBudget} kcal (${weightKg} kg).`
          : lang === "Cebuano"
          ? `~${kcal} kcal sud-an + 1/2 cup kan-on (~100 kcal) aron duol sa ${mealBudget} kcal (${weightKg} kg).`
          : `~${kcal} kcal ulam — pair with 1/2 cup rice (~100 kcal) to stay near ${mealBudget} kcal/meal (${weightKg} kg).`;
    } else if (withOneCupRice < mealBudget - 110 && weightGoal === "gain") {
      guidance =
        lang === "Tagalog"
          ? `~${kcal} kcal ulam + 1.5 cups kanin o extra protein para maabot ang ${mealBudget} kcal (${weightKg} kg).`
          : lang === "Cebuano"
          ? `~${kcal} kcal sud-an + 1.5 cups kan-on o dugang protein aron maabot ang ${mealBudget} kcal (${weightKg} kg).`
          : `~${kcal} kcal ulam — pair with 1.5 cups rice (~300 kcal) or extra protein toward ${mealBudget} kcal/meal (${weightKg} kg).`;
    } else {
      guidance =
        lang === "Tagalog"
          ? `~${kcal} kcal ulam + 1 cup kanin (~${withOneCupRice} kcal total) — bagay sa ${mealBudget} kcal target (${weightKg} kg).`
          : lang === "Cebuano"
          ? `~${kcal} kcal sud-an + 1 cup kan-on (~${withOneCupRice} kcal total) — haom sa ${mealBudget} kcal target (${weightKg} kg).`
          : `~${kcal} kcal ulam + 1 cup rice (~${withOneCupRice} kcal total) — fits your ${mealBudget} kcal/meal target (${weightKg} kg).`;
    }
  }

  return { bonus, targetMealCalories: mealBudget, guidance };
}

const EXACT_SERVER_IMAGE_BY_ID: Record<string, DishImageKey> = {
  "chicken-adobo": "adobo",
  "sinigang-na-baboy": "sinigang",
  "tortang-talong": "tortang_talong",
  "chicken-inasal-skillet": "inasal",
  "chicken-afritada": "afritada",
  "tinolang-manok": "tinola",
  "pancit-canton-guisado": "pancit",
  "sinangag-itlog": "sinangag_itlog",
  "pinoy-chicken-curry": "ginataan",
  pinakbet: "pinakbet",
  "tokwat-baboy": "tokwa",
  "pinoy-sweet-spaghetti": "spaghetti",
  "bistek-tagalog": "bistek",
  "pork-kare-kare": "kare_kare",
  "nilagang-baboy": "nilaga",
  "tortang-itlog": "tortang_itlog",
  "ginisang-sardinas-itlog": "ginisang_sardinas",
  "ginisang-corned-beef-patatas": "corned_beef_patatas",
  "hotdog-egg-skillet": "hotdog_silog",
  "misua-sardinas": "misua_sardinas",
  "adobong-kangkong-tokwa": "kangkong_tokwa",
  "pork-menudo": "pork_menudo",
  "bicol-express": "bicol_express",
  "ginisang-monggo-tinapa": "ginisang_monggo",
  "pinoy-sopas": "chicken_sopas",
  "sinigang-na-hipon": "sinigang_hipon",
};

function resolveServerImageKey(d: DatasetRecipe): DishImageKey | undefined {
  return d.imageKey ?? EXACT_SERVER_IMAGE_BY_ID[d.id];
}

function computeDietaryBadges(d: DatasetRecipe, lang: string): string[] {
  const badges: string[] = [];
  if (passesSingleDiet(d, "Vegan")) {
    badges.push("Vegan");
  } else if (passesSingleDiet(d, "Vegetarian")) {
    badges.push("Vegetarian");
  } else if (passesSingleDiet(d, "Pescatarian")) {
    badges.push("Pescatarian");
  }
  if (passesSingleDiet(d, "Halal-friendly")) {
    badges.push("Halal-friendly");
  } else if (passesSingleDiet(d, "No pork")) {
    badges.push(
      lang === "Tagalog" ? "Walang baboy" : lang === "Cebuano" ? "Walay baboy" : "Pork-free"
    );
  }
  if (passesSingleDiet(d, "Low-sodium")) {
    badges.push(
      lang === "Tagalog"
        ? "Mababa sa asin"
        : lang === "Cebuano"
        ? "Gamay og asin"
        : "Low-sodium"
    );
  }
  if (passesSingleDiet(d, "Low-carb")) {
    badges.push("Low-carb");
  }
  return badges;
}

function toPublicRecipe(
  d: DatasetRecipe,
  targetServings: number,
  lang: string,
  matchedIngredients: string[],
  missingIngredients: string[],
  score?: number,
  pantryMatchPercent?: number,
  cosineSimilarityPercent?: number,
  selectedEquipment: string[] = ["stove"],
  targetRegion = "All",
  targetMealCalories?: number,
  weightGuidance?: string
): Recipe {
  const scale = Math.max(0.25, targetServings / d.base_servings);
  const scaledIngredients = d.ingredients.map((item) => {
    if (item.quantity === null) {
      return {
        name: item.name,
        amount: item.amount,
        essential: item.essential,
        canonical: item.canonical,
      };
    }
    const scaled = formatQuantity(item.quantity * scale);
    return {
      name: item.name,
      amount: `${scaled}${item.unit ? ` ${item.unit}` : ""}`.trim(),
      essential: item.essential,
      canonical: item.canonical,
    };
  });

  const steps = [...d.steps];
  for (const eq of selectedEquipment) {
    if (eq !== "stove" && d.equipment_notes[eq]) {
      const prefix =
        lang === "Tagalog"
          ? `Paraan sa ${eq}: `
          : lang === "Cebuano"
          ? `Pamaagi sa ${eq}: `
          : `${eq.charAt(0).toUpperCase() + eq.slice(1)} method: `;
      steps.unshift(`${prefix}${d.equipment_notes[eq]}`);
      break;
    }
  }

  const regionalBoost = regionMatchBonus(d.region, targetRegion) > 0;
  const regionSuffix = regionalBoost ? ` · ${d.region}` : "";

  let reason = `${d.region} · ${d.cooking_time_minutes} min`;
  if (
    score !== undefined &&
    pantryMatchPercent !== undefined &&
    cosineSimilarityPercent !== undefined
  ) {
    if (lang === "Tagalog") {
      reason = `Tugma sa ${matchedIngredients.length} sangkap · TF-IDF similarity ${cosineSimilarityPercent}% · ${d.cooking_time_minutes} min${regionSuffix}`;
    } else if (lang === "Cebuano") {
      reason = `Nahaom sa ${matchedIngredients.length} ka sangkap · TF-IDF similarity ${cosineSimilarityPercent}% · ${d.cooking_time_minutes} min${regionSuffix}`;
    } else {
      reason = `${matchedIngredients.length} matched · TF-IDF vector ${cosineSimilarityPercent}% · ${d.cooking_time_minutes} min${regionSuffix}`;
    }
  }

  const provenance = getRecipeProvenance(d);

  return {
    id: d.id,
    name: d.name,
    region: d.region,
    category: d.category,
    description: localizeDescription(d, lang),
    cooking_time_minutes: d.cooking_time_minutes,
    difficulty: localizeDifficulty(d.difficulty, lang),
    servings: targetServings,
    base_servings: d.base_servings,
    calories_per_serving: d.calories_per_serving,
    flavor_profile: d.flavor_profile,
    imageKey: resolveServerImageKey(d),
    allergen_tags: d.allergen_tags,
    dietary_badges: computeDietaryBadges(d, lang),
    equipment: d.equipment,
    equipment_notes: d.equipment_notes,
    source_name: d.source_name ?? provenance.source_name,
    source_reference: d.source_reference ?? provenance.source_reference,
    source_url: d.source_url ?? provenance.source_url,
    nutrition_basis: d.nutrition_basis ?? provenance.nutrition_basis,
    ingredients: scaledIngredients,
    steps,
    substitutes: d.substitutes,
    food_safety_note: localizeSafetyNote(d.food_safety_note, lang),
    match:
      score !== undefined && pantryMatchPercent !== undefined
        ? {
            score: Math.round(score * 100) / 100,
            pantryMatchPercent,
            cosineSimilarityPercent: cosineSimilarityPercent ?? 0,
            matchedIngredients,
            missingIngredients,
            reason,
            targetMealCalories,
            weightGuidance,
          }
        : undefined,
  };
}

export function passesSingleDiet(d: DatasetRecipe, diet: string): boolean {
  const norm = diet.trim().toLowerCase();
  if (!norm || norm === "none") return true;

  if (norm === "no pork") return !d.dietary_tags.has_pork;

  if (norm === "halal-friendly" || norm === "halal") {
    if (d.dietary_tags.has_pork) return false;
    const text = JSON.stringify({ name: d.name, ingredients: d.ingredients, steps: d.steps }).toLowerCase();
    return !/\b(pork|baboy|liempo|ham|bacon|longganisa|wine|beer|mirin|rum|lard)\b/i.test(text);
  }

  if (norm === "no seafood") {
    if (d.dietary_tags.has_seafood) return false;
    if (d.allergen_tags.some((t) => ["fish", "seafood", "shellfish", "shrimp"].includes(t))) {
      return false;
    }
    return !d.ingredients.some(
      (i) =>
        i.canonical === "bagoong" ||
        i.canonical === "isda" ||
        i.canonical === "sardinas" ||
        i.canonical === "tinapa" ||
        i.canonical === "hipon" ||
        /patis|bagoong|fish sauce/i.test(i.name)
    );
  }

  if (norm === "pescatarian") {
    if (d.dietary_tags.has_pork) return false;
    return !d.ingredients.some((i) =>
      ["manok", "baboy", "baka", "hotdog", "corned beef"].includes(i.canonical)
    );
  }

  if (norm === "vegetarian") return d.dietary_tags.is_vegetarian;

  if (norm === "vegan") {
    if (!d.dietary_tags.is_vegetarian) return false;
    if (d.allergen_tags.includes("egg") || d.allergen_tags.includes("dairy")) return false;
    return !d.ingredients.some((i) => {
      const plantDairyStripped = i.name
        .toLowerCase()
        .replace(
          /\b(coconut\s+milk|coconut\s+cream|oat\s+milk|soy\s+milk|almond\s+milk|peanut\s+butter|almond\s+butter|cashew\s+butter|sunflower\s+butter|cocoa\s+butter|vegan\s+butter|vegan\s+cheese|cream\s+of\s+tartar)\b/gi,
          ""
        );
      const isCowDairy = /\b(butter|cheese|evaporated|condensed|cream|milk|whey|ghee|yogurt|mayo|mayonnaise)\b/i.test(
        plantDairyStripped
      );
      return (
        i.canonical === "itlog" ||
        i.canonical === "bagoong" ||
        /patis|bagoong|oyster/i.test(i.name) ||
        isCowDairy
      );
    });
  }

  if (norm === "low-sodium" || norm === "low sodium") {
    return !d.ingredients.some(
      (i) =>
        ["bagoong", "toyo", "tinapa", "hotdog", "corned beef"].includes(i.canonical) ||
        /patis|bagoong|soy sauce|toyo|oyster sauce/i.test(i.name)
    );
  }

  if (norm === "low-carb" || norm === "low carb") {
    return (
      !d.ingredients.some((i) => ["kanin", "pasta"].includes(i.canonical)) &&
      !/lugaw|champorado|silog|sinangag|arroz|pancit|spaghetti|turon|palabok/i.test(d.name)
    );
  }

  return true;
}

function passesDiets(d: DatasetRecipe, diet: string, diets?: string[]): boolean {
  const list =
    diets && diets.length > 0
      ? diets.filter((x) => x && x.toLowerCase() !== "none")
      : diet && diet.toLowerCase() !== "none"
      ? [diet]
      : [];
  if (list.length === 0) return true;
  return list.every((item) => passesSingleDiet(d, item));
}

function passesAllergies(d: DatasetRecipe, expandedTerms: string[]): boolean {
  if (expandedTerms.length === 0) return true;
  for (const tag of d.allergen_tags) {
    if (expandedTerms.includes(tag.toLowerCase())) {
      return false;
    }
  }
  const blob = JSON.stringify({
    name: d.name,
    ingredients: d.ingredients.map((i) => `${i.name} ${i.canonical}`),
    steps: d.steps,
  }).toLowerCase();
  return !expandedTerms.some((term) => blob.includes(term));
}

function passesEquipment(d: DatasetRecipe, equipment: string[]): boolean {
  if (!equipment || equipment.length === 0) return true;
  return equipment.some((eq) => d.equipment.includes(eq));
}

/**
 * Non-Generative Hybrid ML Ranker:
 * Combines TF-IDF Cosine Similarity + Weighted Essential-Ingredient Coverage +
 * Time-Budget Fitness + Two-Layer Allergen Guard.
 */
export function matchRecipesWithML(opts: GenerateOptions): Recipe[] {
  const normalizedUserIngredients = Array.from(
    new Set(opts.ingredients.map(normalizeIngredientName).filter(Boolean))
  );
  const expandedAllergies = expandAllergenTerms(opts.allergies ?? []);
  const selectedEquipment =
    opts.equipment && opts.equipment.length > 0 ? opts.equipment : ["stove"];
  const targetRegion = opts.region ?? "All";
  const weightGoal: WeightGoal = opts.weightGoal ?? "maintain";

  const queryVec = tfidfModel.vectorize(normalizedUserIngredients);

  const candidates = FILIPINO_RECIPES.filter(
    (d) =>
      passesDiets(d, opts.diet, opts.diets) &&
      passesAllergies(d, expandedAllergies) &&
      passesEquipment(d, selectedEquipment)
  );

  const userPrimaryProteins = normalizedUserIngredients.filter((u) =>
    PRIMARY_ANCHOR_INGREDIENTS.has(u)
  );

  const scored = candidates.map((d) => {
    const seenCanons = new Map<
      string,
      { essential: boolean; rawName: string; isCompound: boolean }
    >();
    for (const ing of d.ingredients) {
      if (ing.canonical === "pantry") continue;
      const extracted = extractIngredientCanonicals(ing);
      const isCompound = extracted.length > 1;
      for (const canon of extracted) {
        const existing = seenCanons.get(canon);
        if (!existing || (ing.essential && !existing.essential)) {
          seenCanons.set(canon, { essential: ing.essential, rawName: ing.name, isCompound });
        }
      }
    }

    let matchedWeight = 0;
    let totalWeight = 0;
    let missingPenalty = 0;
    const matchedNames: string[] = [];
    const missingPrimaryNames: string[] = [];
    const missingOtherNames: string[] = [];
    const dishEssentialPrimaries: string[] = [];

    for (const [canon, meta] of seenCanons.entries()) {
      const isPrimary = PRIMARY_ANCHOR_INGREDIENTS.has(canon);
      const isStaple = PANTRY_STAPLES.has(canon);
      if (isPrimary && meta.essential) {
        dishEssentialPrimaries.push(canon);
      }

      const weight = isPrimary ? 3.5 : isStaple ? 0.7 : meta.essential ? 2.2 : 1.0;
      totalWeight += weight;

      const nameWords = meta.rawName.toLowerCase().split(/[^a-z0-9]+/);
      const isMatched =
        normalizedUserIngredients.includes(canon) ||
        (!meta.isCompound &&
          normalizedUserIngredients.some(
            (u) => !KNOWN_CANONICALS.has(u) && nameWords.includes(u)
          ));

      if (isMatched) {
        matchedWeight += weight;
        if (!matchedNames.includes(canon)) {
          matchedNames.push(canon);
        }
      } else if (meta.essential) {
        if (isPrimary) {
          missingPrimaryNames.push(canon);
          missingPenalty += 0.45;
        } else if (isStaple) {
          missingOtherNames.push(canon);
          missingPenalty += 0.05;
        } else {
          missingOtherNames.push(canon);
          missingPenalty += 0.16;
        }
      }
    }

    const missingNames = [...missingPrimaryNames, ...missingOtherNames];

    let primaryAnchorBonus = 0;
    if (userPrimaryProteins.length > 0 && dishEssentialPrimaries.length > 0) {
      const matchesUserProtein = dishEssentialPrimaries.some((p) =>
        normalizedUserIngredients.includes(p)
      );
      primaryAnchorBonus = matchesUserProtein ? 0.55 : -0.95;
    }

    const weightedMatchRatio = totalWeight > 0 ? matchedWeight / totalWeight : 0;
    const userCoverage =
      normalizedUserIngredients.length > 0
        ? matchedNames.length / normalizedUserIngredients.length
        : 0;
    const cosineSim = tfidfModel.cosineSimilarity(queryVec, d.id);

    const timeDelta = d.cooking_time_minutes - opts.minutes;
    const timeBonus = timeDelta <= 0 ? 0.2 : Math.max(-0.35, -0.02 * timeDelta);
    const readyBonus = missingNames.length === 0 && matchedNames.length > 0 ? 0.28 : 0;
    const regionalBonus = regionMatchBonus(d.region, targetRegion);
    const weightFit = computeWeightFit(d, opts.weightKg, weightGoal, opts.lang);

    const score =
      cosineSim * 0.42 +
      weightedMatchRatio * 0.48 +
      userCoverage * 0.22 +
      primaryAnchorBonus +
      timeBonus +
      readyBonus +
      regionalBonus +
      weightFit.bonus -
      missingPenalty +
      (matchedNames.length > 0 ? 0.1 : -0.5);

    const pantryMatchPercent = Math.min(
      100,
      Math.max(0, Math.round(weightedMatchRatio * 100))
    );
    const cosineSimilarityPercent = Math.min(
      100,
      Math.max(0, Math.round(cosineSim * 100))
    );

    return {
      dataset: d,
      score,
      pantryMatchPercent,
      cosineSimilarityPercent,
      matchedNames,
      missingNames,
      targetMealCalories: weightFit.targetMealCalories,
      weightGuidance: weightFit.guidance,
    };
  });

  const positiveMatches = scored.filter((s) => s.matchedNames.length > 0);
  const pool = positiveMatches.length > 0 ? positiveMatches : scored;

  pool.sort((a, b) => {
    const aFitsTime = a.dataset.cooking_time_minutes <= opts.minutes ? 1 : 0;
    const bFitsTime = b.dataset.cooking_time_minutes <= opts.minutes ? 1 : 0;
    if (a.matchedNames.length > 0 && b.matchedNames.length > 0 && aFitsTime !== bFitsTime) {
      if (Math.abs(a.score - b.score) < 0.18) {
        return bFitsTime - aFitsTime;
      }
    }
    return b.score - a.score;
  });

  return pool
    .slice(0, 5)
    .map((item) =>
      toPublicRecipe(
        item.dataset,
        opts.servings,
        opts.lang,
        item.matchedNames,
        item.missingNames,
        item.score,
        item.pantryMatchPercent,
        item.cosineSimilarityPercent,
        selectedEquipment,
        targetRegion,
        item.targetMealCalories,
        item.weightGuidance
      )
    );
}

export function refineRecipeDeterministic(
  recipe: Recipe,
  instruction: string,
  lang: string,
  allergies: string[]
): Recipe {
  const lower = instruction.toLowerCase();
  const expandedAllergies = expandAllergenTerms(allergies);

  if (
    expandedAllergies.some((a) => {
      const regex = new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      return regex.test(lower) && !lower.includes(`no ${a}`) && !lower.includes(`without ${a}`);
    })
  ) {
    throw new UnsafeResultError("allergen in refined recipe");
  }

  let updated: Recipe = structuredClone(recipe);
  const sourceDataset = FILIPINO_RECIPES.find((d) => d.id === recipe.id || d.name === recipe.name);

  const servingMatch =
    lower.match(
      /(?:para sa|sa|for)?\s*(\d+)\s*(?:na\s+|ka\s+)?(?:people|persons?|servings?|tao|tawo|pax|guests?|portions?)\b/i
    ) ?? lower.match(/\b(?:servings?|portions?)\s*(?:to|=|:)?\s*(\d+)\b/i);
  if (servingMatch) {
    const newServings = Math.max(1, Math.min(20, Number(servingMatch[1])));
    const currentServings = recipe.servings ?? sourceDataset?.base_servings ?? 2;
    if (sourceDataset) {
      updated = toPublicRecipe(
        sourceDataset,
        newServings,
        lang,
        recipe.match?.matchedIngredients ?? [],
        recipe.match?.missingIngredients ?? [],
        recipe.match?.score,
        recipe.match?.pantryMatchPercent,
        recipe.match?.cosineSimilarityPercent,
        ["stove"],
        "All",
        recipe.match?.targetMealCalories,
        recipe.match?.weightGuidance
      );
      updated.name = `${sourceDataset.name} (${newServings} ${newServings === 1 ? "serving" : "servings"})`;
    } else {
      const ratio = newServings / currentServings;
      updated.servings = newServings;
      updated.name = `${recipe.name.replace(/\s*\(\d+\s*servings?\)/i, "")} (${newServings} ${newServings === 1 ? "serving" : "servings"})`;
      updated.ingredients = recipe.ingredients.map((i) => ({
        ...i,
        amount: i.amount.replace(/^(\d+(?:\.\d+)?)/, (m) =>
          formatQuantity(Number(m) * ratio)
        ),
      }));
    }
  } else if (/\bdouble\b/i.test(lower)) {
    const base = recipe.servings ?? 2;
    const newServings = Math.min(20, base * 2);
    if (sourceDataset) {
      updated = toPublicRecipe(
        sourceDataset,
        newServings,
        lang,
        recipe.match?.matchedIngredients ?? [],
        recipe.match?.missingIngredients ?? [],
        recipe.match?.score,
        recipe.match?.pantryMatchPercent,
        recipe.match?.cosineSimilarityPercent,
        ["stove"],
        "All",
        recipe.match?.targetMealCalories,
        recipe.match?.weightGuidance
      );
      updated.name = `${sourceDataset.name} (${newServings} ${newServings === 1 ? "serving" : "servings"})`;
    }
  }

  if (
    lower.includes("less spicy") ||
    lower.includes("not spicy") ||
    lower.includes("no chili") ||
    lower.includes("hindi maanghang") ||
    lower.includes("dili anghang") ||
    lower.includes("walang sili")
  ) {
    updated.ingredients = updated.ingredients.filter(
      (i) => !i.name.toLowerCase().includes("sili") && !i.name.toLowerCase().includes("chili")
    );
    updated.steps = [
      ...updated.steps.map((s) => s.replace(/chilies|chili/gi, "mild aromatics")),
      lang === "Tagalog"
        ? "Tinanggal ang sili para hindi maanghang."
        : lang === "Cebuano"
        ? "Gikuha ang sili aron dili halang."
        : "Chili omitted for a mild, non-spicy finish.",
    ];
  }

  for (const eq of ["air fryer", "rice cooker", "oven", "steamer", "microwave"]) {
    if (lower.includes(eq)) {
      const note = sourceDataset?.equipment_notes[eq];
      if (note) {
        const prefix =
          lang === "Tagalog"
            ? `Paraan sa ${eq}: `
            : lang === "Cebuano"
            ? `Pamaagi sa ${eq}: `
            : `Adapted for ${eq}: `;
        updated.steps = [`${prefix}${note}`, ...updated.steps];
      } else {
        const fallbackStep =
          lang === "Tagalog"
            ? `Paraan sa ${eq}: Ilagay ang mga sangkap sa heat-safe na lalagyan para sa ${eq} at lutuin sa katamtamang init hanggang lumambot.`
            : lang === "Cebuano"
            ? `Pamaagi sa ${eq}: Ibutang ang mga sangkap sa heat-safe nga sudlanan para sa ${eq} ug lutua sa kasarangan nga kainit hangtod mohumok.`
            : `Adapted for ${eq}: Sear or combine ingredients in a heat-safe ${eq} vessel and cook at medium heat until tender.`;
        updated.steps = [fallbackStep, ...updated.steps];
      }
      break;
    }
  }

  const REMOVAL_STOP_WORDS = new Set([
    "the",
    "a",
    "an",
    "any",
    "all",
    "some",
    "more",
    "extra",
    "ang",
    "ung",
    "yung",
    "sa",
    "mga",
    "ng",
    "og",
    "na",
  ]);
  const removeRegex = /\b(?:no|without|walang|walay|remove|omit|skip)\b\s+([a-z][a-z\s-]{0,40})/gi;
  let removeMatch: RegExpExecArray | null;
  while ((removeMatch = removeRegex.exec(lower)) !== null) {
    const tokens = removeMatch[1]
      .trim()
      .split(/\s+/)
      .filter((w) => w && !REMOVAL_STOP_WORDS.has(w));
    if (tokens.length === 0) continue;

    const twoWord = tokens.length >= 2 ? `${tokens[0]} ${tokens[1]}` : "";
    const rawTarget =
      twoWord && KNOWN_CANONICALS.has(normalizeIngredientName(twoWord)) ? twoWord : tokens[0];
    const target = normalizeIngredientName(rawTarget);
    if (!target) continue;

    updated.ingredients = updated.ingredients.filter((i) => {
      const ingLower = i.name.toLowerCase();
      return !ingLower.includes(rawTarget) && !ingLower.includes(target);
    });
  }

  if (violates(updated, allergies)) {
    throw new UnsafeResultError("allergen in refined recipe");
  }

  return updated;
}

const QA_CONFIDENCE_CUTOFF = 0.35;

/**
 * Answers cooking questions using Multinomial Naive Bayes Intent Classification
 * grounded directly in the dataset recipe attributes. Zero generative LLM.
 */
export function answerQuestionWithClassifier(
  recipe: Recipe,
  _history: ChatMessage[],
  question: string,
  lang: string
): { answer: string; intent: string; confidence: number } {
  const { intent, confidence, knownHits } = intentClassifier.predict(question);
  const confPct = Math.round(confidence * 100);
  const sourceDataset = FILIPINO_RECIPES.find((d) => d.id === recipe.id || d.name === recipe.name);
  const q = question.toLowerCase();

  if (knownHits === 0 || confidence < QA_CONFIDENCE_CUTOFF) {
    const unsureMsg =
      lang === "Tagalog"
        ? "Hindi ako sigurado kung paano sagutin iyan mula sa datos ng resipeng ito. Subukang magtanong tungkol sa gamit panluto (rice cooker, air fryer, oven), pamalit na sangkap, oras ng pagluluto, anghang, dami ng serving, pagtabi ng tira, o kaligtasan sa pagkain."
        : lang === "Cebuano"
        ? "Dili ko sigurado unsaon pagtubag niana base sa datos niini nga resipe. Sulayi pagpangutana bahin sa gamit sa pagluto (rice cooker, air fryer, oven), ipuli nga sangkap, oras sa pagluto, kahalang, kadaghanon sa serving, pagtago sa sobra, o kaluwasan sa pagkaon."
        : "I'm not sure how to answer that based on this recipe's data. Try asking about cooking equipment (rice cooker, air fryer, oven), ingredient substitutes, cooking time, spice level, serving size, leftover storage, or food safety.";
    return { answer: unsureMsg, intent: "unsure", confidence: knownHits === 0 ? 0 : confPct };
  }

  if (intent === "off_topic") {
    const msg =
      lang === "Tagalog"
        ? "Pasensya na, makakatulong lang ako sa mga tanong tungkol sa pagluluto at sa resipeng ito."
        : lang === "Cebuano"
        ? "Pasensya, makatabang lang ko sa mga pangutana bahin sa pagluto ug niini nga resipe."
        : "I can only help with cooking questions related to this recipe, such as equipment, substitutes, timing, storage, or food safety.";
    return { answer: msg, intent, confidence: confPct };
  }

  if (intent === "equipment_adaptation") {
    for (const eq of ["air fryer", "rice cooker", "oven", "steamer", "microwave"]) {
      if (q.includes(eq)) {
        const specific = sourceDataset?.equipment_notes[eq];
        if (lang === "Tagalog") {
          const base = `Para lutuin ang ${recipe.name} sa ${eq}, gumamit ng heat-safe na lalagyan at lutuin sa katamtamang init nang humigit-kumulang ${recipe.cooking_time_minutes} minuto hanggang maluto nang pantay.`;
          return {
            answer: specific ? `${base} (${eq} gabay: ${specific})` : base,
            intent,
            confidence: confPct,
          };
        }
        if (lang === "Cebuano") {
          const base = `Aron lutoon ang ${recipe.name} sa ${eq}, gamit og heat-safe nga sudlanan ug lutua sa kasarangan nga kainit sulod sa mga ${recipe.cooking_time_minutes} ka minuto hangtod maluto og tarong.`;
          return {
            answer: specific ? `${base} (${eq} giya: ${specific})` : base,
            intent,
            confidence: confPct,
          };
        }
        return {
          answer:
            specific ||
            `To adapt ${recipe.name} for a ${eq}, use a heat-safe vessel and cook in controlled intervals until ingredients reach full cooking temperature (~${recipe.cooking_time_minutes} min total).`,
          intent,
          confidence: confPct,
        };
      }
    }
    if (lang === "Tagalog") {
      const supportedEq = sourceDataset
        ? Object.keys(sourceDataset.equipment_notes).join(", ")
        : "rice cooker";
      return {
        answer: `Ang ${recipe.name} ay ginawa para sa kalan (${recipe.cooking_time_minutes} min) at puwede ring lutuin gamit ang ${supportedEq || "rice cooker"} sa katamtamang init.`,
        intent,
        confidence: confPct,
      };
    }
    if (lang === "Cebuano") {
      const supportedEq = sourceDataset
        ? Object.keys(sourceDataset.equipment_notes).join(", ")
        : "rice cooker";
      return {
        answer: `Ang ${recipe.name} gidisenyo para sa kalan (${recipe.cooking_time_minutes} min) ug mahimo usab lutoon gamit ang ${supportedEq || "rice cooker"} sa kasarangan nga kainit.`,
        intent,
        confidence: confPct,
      };
    }
    const availableNotes = sourceDataset
      ? Object.entries(sourceDataset.equipment_notes)
          .map(([eq, note]) => `${eq}: ${note}`)
          .join(" ")
      : "";
    return {
      answer:
        availableNotes ||
        `${recipe.name} is designed for stovetop cooking (${recipe.cooking_time_minutes} min) and can be adapted to a covered rice cooker pot on Cook mode.`,
      intent,
      confidence: confPct,
    };
  }

  if (intent === "ingredient_substitution") {
    const subs = recipe.substitutes ?? [];
    if (lang === "Tagalog") {
      const answer =
        subs.length > 0
          ? `Mga rekomendadong pamalit para sa ${recipe.name}: ${subs.join(" ")}`
          : `Puwedeng palitan ang mga gulay o pampalasa sa ${recipe.name} ng kung ano ang mayroon sa kusina basta mapanatili ang gisa ng bawang at sibuyas.`;
      return { answer, intent, confidence: confPct };
    }
    if (lang === "Cebuano") {
      const answer =
        subs.length > 0
          ? `Mga girekomendar nga ipuli para sa ${recipe.name}: ${subs.join(" ")}`
          : `Mahimo nimo pulihan ang mga utanon o panakot sa ${recipe.name} sa unsay anaa sa kusina basta magpabilin ang gisa sa ahos ug sibuyas.`;
      return { answer, intent, confidence: confPct };
    }
    const answer =
      subs.length > 0
        ? subs.join(" ")
        : `You can swap secondary vegetables or herbs in ${recipe.name} with what is in your fridge while keeping the garlic-onion base.`;
    return { answer, intent, confidence: confPct };
  }

  if (intent === "storage_reheating") {
    const answer =
      lang === "Tagalog"
        ? `Palamigin ang ${recipe.name} sa loob ng 2 oras, ilagay sa saradong lalagyan sa refrigerator hanggang 3 araw, at initin nang umuusok (74°C) bago ihain.`
        : lang === "Cebuano"
        ? `Pabugnawa ang ${recipe.name} sulod sa 2 ka oras, ibutang sa siradong sudlanan sa refrigerator hangtod 3 ka adlaw, ug inita pag-usab hangtod moaso (74°C) sa dili pa isilbi.`
        : `Cool ${recipe.name} within 2 hours, refrigerate in an airtight container for up to 3 days, and reheat until steaming hot (74°C) before serving.`;
    return { answer, intent, confidence: confPct };
  }

  if (intent === "food_safety") {
    const answer =
      lang === "Tagalog"
        ? `Siguraduhing lutong-luto, malambot, at umuusok ang lahat ng sangkap ng ${recipe.name} bago ihain. (${recipe.food_safety_note})`
        : lang === "Cebuano"
        ? `Siguroa nga luto kaayo, humok, ug init ang tanang sangkap sa ${recipe.name} sa dili pa isilbi. (${recipe.food_safety_note})`
        : recipe.food_safety_note ||
          `Cook all ingredients in ${recipe.name} thoroughly until steaming hot and tender.`;
    return { answer, intent, confidence: confPct };
  }

  if (intent === "cooking_time") {
    const answer =
      lang === "Tagalog"
        ? `Ang ${recipe.name} ay niluluto nang humigit-kumulang ${recipe.cooking_time_minutes} minuto (${localizeDifficulty(recipe.difficulty, lang)}).`
        : lang === "Cebuano"
        ? `Ang ${recipe.name} lutoon sulod sa mga ${recipe.cooking_time_minutes} ka minuto (${localizeDifficulty(recipe.difficulty, lang)}).`
        : `${recipe.name} takes approximately ${recipe.cooking_time_minutes} minutes (${recipe.difficulty}).`;
    return { answer, intent, confidence: confPct };
  }

  if (intent === "spice_adjustment") {
    const answer =
      lang === "Tagalog"
        ? `Alisin ang sili o paminta para hindi maanghang, o magdagdag ng tinadtad na siling labuyo sa huling 2 minuto kung gusto ng mas maanghang.`
        : lang === "Cebuano"
        ? `Kuhaa ang sili o paminta aron dili halang, o dugangi og tinadtad nga siling labuyo sa katapusang 2 ka minuto kung gusto og mas halang.`
        : `Omit sili or black pepper for a mild dish, or add chopped siling labuyo during the final 2 minutes for extra heat.`;
    return { answer, intent, confidence: confPct };
  }

  if (intent === "portion_scaling") {
    const answer =
      lang === "Tagalog"
        ? `Gamitin ang button na "para sa 6 na tao" o baguhin ang Servings sa mga kontrol ng Kusina para awtomatikong i-adjust ang sukat ng lahat ng ${recipe.ingredients.length} sangkap.`
        : lang === "Cebuano"
        ? `Gamita ang buton nga "para sa 6 ka tawo" o usba ang Servings sa mga kontrol sa Kusina aron awtomatikong ma-scale ang sukat sa tanang ${recipe.ingredients.length} ka sangkap.`
        : `Use the quick "for 6 people" button above or change the Servings input in the Kitchen controls to mathematically rescale all ${recipe.ingredients.length} ingredient quantities.`;
    return { answer, intent, confidence: confPct };
  }

  const fallback =
    lang === "Tagalog"
      ? `${recipe.name} (${recipe.cooking_time_minutes} min). ${recipe.food_safety_note}`.trim()
      : lang === "Cebuano"
      ? `${recipe.name} (${recipe.cooking_time_minutes} min). ${recipe.food_safety_note}`.trim()
      : `${recipe.name} (${recipe.cooking_time_minutes} min). ${recipe.substitutes[0] ?? ""} ${recipe.food_safety_note}`.trim();
  return { answer: fallback, intent, confidence: confPct };
}
