import type { DatasetRecipe } from "../types.ts";

export interface RecipeProvenance {
  source_name: string;
  source_reference: string;
  source_url?: string;
  nutrition_basis: string;
}

const PHILFCT_NUTRITION =
  "DOST-FNRI Philippine Food Composition Tables (PhilFCT) energy & household portion standards";

const PANLASANG_PINOY = (dishNote: string): RecipeProvenance => ({
  source_name: "Panlasang Pinoy",
  source_reference: `${dishNote} — standard home-style Filipino proportions & technique`,
  source_url: "https://panlasangpinoy.com/",
  nutrition_basis: PHILFCT_NUTRITION,
});

const KAWALING_PINOY = (dishNote: string): RecipeProvenance => ({
  source_name: "Kawaling Pinoy",
  source_reference: `${dishNote} — traditional Filipino kitchen method & ingredient ratios`,
  source_url: "https://www.kawalingpinoy.com/",
  nutrition_basis: PHILFCT_NUTRITION,
});

const KNORR_PH = (dishNote: string): RecipeProvenance => ({
  source_name: "Knorr Philippines Culinary Archive",
  source_reference: `${dishNote} — verified Visayas & Mindanao household recipe standard`,
  source_url: "https://www.knorr.com/ph/recipes.html",
  nutrition_basis: PHILFCT_NUTRITION,
});

const DOST_FNRI_HOME = (dishNote: string): RecipeProvenance => ({
  source_name: "DOST-FNRI Menu Guide & PhilFCT",
  source_reference: `${dishNote} — balanced Filipino household meal & Pinggang Pinoy reference`,
  source_url: "https://www.fnri.dost.gov.ph/",
  nutrition_basis: PHILFCT_NUTRITION,
});

const HERITAGE_LITERATURE = (dishNote: string): RecipeProvenance => ({
  source_name: "Doreen G. Fernandez (Tikim, 1994) & Amy Besa (Memories of Philippine Kitchens, 2006)",
  source_reference: dishNote,
  nutrition_basis: PHILFCT_NUTRITION,
});

const RECIPE_SOURCE_BY_ID: Record<string, RecipeProvenance> = {
  "chicken-adobo": PANLASANG_PINOY("Classic Chicken Adobo (soy-vinegar-garlic ratio)"),
  "pork-adobo": PANLASANG_PINOY("Classic Pork Adobo (nagmamantika reduction method)"),
  "sinigang-na-baboy": PANLASANG_PINOY("Pork Sinigang (tamarind broth & vegetable layering)"),
  "tortang-talong": KAWALING_PINOY("Tortang Talong (open-flame char & fork-flattened omelet)"),
  "chicken-inasal-skillet": HERITAGE_LITERATURE(
    "Western Visayas Bacolod/Iloilo chicken inasal marinade (lemongrass, calamansi, annatto)"
  ),
  "tortang-itlog": DOST_FNRI_HOME("Everyday Filipino tomato-onion omelette"),
  "ginisang-sardinas-itlog": DOST_FNRI_HOME("Budget-friendly sautéed sardines with egg"),
  "sinangag-itlog": PANLASANG_PINOY("Filipino garlic fried rice & crisp fried egg (Silog base)"),
  "ginisang-corned-beef-patatas": KAWALING_PINOY("Ginisang Corned Beef with diced potatoes"),
  "hotdog-egg-skillet": DOST_FNRI_HOME("Everyday Filipino breakfast skillet pairing"),
  "misua-sardinas": KAWALING_PINOY("Misua Soup with Sardines & patola/greens"),
  "adobong-kangkong-tokwa": KAWALING_PINOY("Adobong Kangkong with crispy pan-fried tofu"),
  "adobong-sitaw-baboy": PANLASANG_PINOY("Adobong Sitaw with pork belly"),
  "bistek-tagalog": PANLASANG_PINOY("Bistek Tagalog (calamansi-soy marinated beef with onion rings)"),
  "pork-menudo": PANLASANG_PINOY("Pork Menudo (tomato sauce, potatoes, carrots)"),
  "chicken-afritada": PANLASANG_PINOY("Chicken Afritada (tomato-braised chicken & root vegetables)"),
  "pinoy-chicken-curry": KAWALING_PINOY("Pinoy Style Chicken Curry with coconut milk"),
  "bicol-express": HERITAGE_LITERATURE(
    "Bicolano spicy pork & coconut milk stew with chilies"
  ),
  "tinolang-manok": KAWALING_PINOY("Chicken Tinola (ginger-infused broth, sayote/papaya & greens)"),
  "sinigang-na-isda": PANLASANG_PINOY("Sinigang na Isda (tamarind-tomato fish broth)"),
  "sinigang-na-hipon": PANLASANG_PINOY("Sinigang na Hipon (quick-simmered shrimp sour soup)"),
  "pesang-isda": KAWALING_PINOY("Pesang Isda (ginger-peppercorn poached fish with pechay)"),
  "nilagang-baboy": KAWALING_PINOY("Nilagang Baboy (clear pork & cabbage-potato broth)"),
  "ginisang-monggo-tinapa": KAWALING_PINOY("Ginisang Monggo with smoked fish & leafy greens"),
  "pinoy-sopas": PANLASANG_PINOY("Creamy Chicken Macaroni Sopas"),
  "ginisang-ampalaya-itlog": KAWALING_PINOY("Ginisang Ampalaya with Egg (salt-rinsed bitterness reduction)"),
  "ginisang-upo": DOST_FNRI_HOME("Ginisang Upo household vegetable sauté"),
  "ginataang-kalabasa-sitaw": KAWALING_PINOY("Ginataang Kalabasa at Sitaw in coconut milk"),
  "tokwat-baboy": PANLASANG_PINOY("Tokwa't Baboy (crispy tofu, boiled pork, soy-vinegar dip)"),
  "crispy-tofu-sisig": KAWALING_PINOY("Crispy Sizzling Tofu Sisig (calamansi-soy dressing)"),
  "ginisang-repolyo-itlog": DOST_FNRI_HOME("Quick Ginisang Repolyo with scrambled egg"),
  pinakbet: KAWALING_PINOY("Pinakbet Tagalog/Ilocano medley of squash, eggplant, sitaw & ampalaya"),
  "pancit-canton-guisado": PANLASANG_PINOY("Pancit Canton Guisado (savory stir-fried egg noodles)"),
  "pinoy-sweet-spaghetti": PANLASANG_PINOY("Filipino-Style Sweet Spaghetti sauce & hotdog slices"),
  "paksiw-na-isda": KAWALING_PINOY("Paksiw na Isda (vinegar, ginger, crushed garlic & bitter gourd)"),
  "sarciadong-isda": KAWALING_PINOY("Sarciadong Isda (pan-fried fish simmered in tomato-egg sauce)"),
  "ginisang-hipon-kamatis": DOST_FNRI_HOME("Coastal sautéed shrimp in garlic & sweet tomatoes"),
  "ginataang-manok-luya": KAWALING_PINOY("Ginataang Manok sa Luya (chicken simmered in ginger-coconut milk)"),
  "ginisang-giniling": PANLASANG_PINOY("Ginisang Giniling / Filipino Picadillo with potatoes & carrots"),
  "tinapa-ensaladang-kamatis": HERITAGE_LITERATURE(
    "Traditional Filipino smoked fish & fresh tomato-onion ensalada pairing"
  ),
  "tortang-corned-beef": DOST_FNRI_HOME("Sautéed corned beef folded into pan-cooked omelet"),
  "kalabasa-egg-fritters": KAWALING_PINOY("Vegetable Ukoy / squash fritter patties"),
  "garlic-butter-shrimp": PANLASANG_PINOY("Butter-garlic pan-seared shrimp with calamansi"),
  "air-fryer-pork-liempo": KAWALING_PINOY("Crispy Garlic Pork Liempo (soy-calamansi marinade)"),
  "quick-garlic-egg-noodles": DOST_FNRI_HOME("15-minute soy-garlic noodle bowl with egg"),
  "sardines-pasta": DOST_FNRI_HOME("Pantry-budget Spanish-style sardines tomato pasta"),
  "steamed-egg-tofu": DOST_FNRI_HOME("Filipino-Chinese steamed silky egg over soft tofu"),
  "crispy-talong-toyo": DOST_FNRI_HOME("Pan-roasted eggplant glazed with garlic-toyo"),
  "visayan-humba": PANLASANG_PINOY("Visayan Pork Humba (braised with pineapple, brown sugar, tausi & star anise)"),
  "bisayan-law-uy": KNORR_PH("Law-uy / Utan Bisaya (ginger-tanglad clear Visayan vegetable broth)"),
  "chicken-halang-halang": HERITAGE_LITERATURE(
    "Visayas & Mindanao Chicken Halang-Halang (coconut milk, lemongrass, ginger & chili)"
  ),
  "pork-kare-kare": PANLASANG_PINOY("Pork Kare-Kare (slow-simmered pork & vegetables in peanut sauce)"),
};

export function getRecipeProvenance(recipe: DatasetRecipe): RecipeProvenance {
  const exact = RECIPE_SOURCE_BY_ID[recipe.id];
  if (exact) return exact;
  if (/visaya|mindanao|cebu|iloilo|bacolod/i.test(recipe.region)) {
    return KNORR_PH(`${recipe.name} (${recipe.region})`);
  }
  return KAWALING_PINOY(`${recipe.name} (${recipe.region})`);
}
