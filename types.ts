export interface Ingredient {
  name: string;
  amount: string;
  essential?: boolean;
  canonical?: string;
}

export interface DatasetIngredient {
  name: string;
  canonical: string;
  quantity: number | null;
  unit: string;
  amount: string;
  essential: boolean;
}

export type WeightGoal = "lose" | "maintain" | "gain";

export interface MatchBreakdown {
  score: number;
  pantryMatchPercent: number;
  cosineSimilarityPercent: number;
  matchedIngredients: string[];
  missingIngredients: string[];
  reason: string;
  targetMealCalories?: number;
  weightGuidance?: string;
}

export type DishImageKey =
  | "adobo"
  | "sinigang"
  | "tortang_talong"
  | "inasal"
  | "afritada"
  | "tinola"
  | "pancit"
  | "silog"
  | "ginataan"
  | "seafood"
  | "pinakbet"
  | "tokwa"
  | "spaghetti"
  | "bistek"
  | "kare_kare"
  | "nilaga"
  | "tortang_itlog"
  | "ginisang_sardinas"
  | "corned_beef_patatas"
  | "hotdog_silog"
  | "misua_sardinas"
  | "kangkong_tokwa"
  | "sinangag_itlog"
  | "pork_menudo"
  | "bicol_express"
  | "ginisang_monggo"
  | "chicken_sopas"
  | "sinigang_hipon";

export interface Recipe {
  id?: string;
  name: string;
  region?: string;
  category?: string;
  description: string;
  cooking_time_minutes: number;
  difficulty: string;
  servings?: number;
  base_servings?: number;
  calories_per_serving?: number;
  flavor_profile?: string;
  imageKey?: DishImageKey;
  allergen_tags?: string[];
  dietary_badges?: string[];
  equipment?: string[];
  equipment_notes?: Record<string, string>;
  source_name?: string;
  source_reference?: string;
  source_url?: string;
  nutrition_basis?: string;
  ingredients: Ingredient[];
  steps: string[];
  substitutes: string[];
  food_safety_note: string;
  match?: MatchBreakdown;
}

export interface DatasetRecipe {
  id: string;
  name: string;
  region: string;
  category: "Ulam" | "Sabaw" | "Gulay" | "Almusal" | "Merienda";
  description: string;
  description_tl: string;
  description_ceb: string;
  cooking_time_minutes: number;
  difficulty: "Easy" | "Medium" | "Hard";
  base_servings: number;
  calories_per_serving: number;
  flavor_profile: string;
  imageKey?: DishImageKey;
  source_name?: string;
  source_reference?: string;
  source_url?: string;
  nutrition_basis?: string;
  dietary_tags: {
    has_pork: boolean;
    has_seafood: boolean;
    has_meat: boolean;
    is_vegetarian: boolean;
  };
  allergen_tags: string[];
  equipment: string[];
  equipment_notes: Record<string, string>;
  ingredients: DatasetIngredient[];
  steps: string[];
  substitutes: string[];
  food_safety_note: string;
}

export interface GenerateOptions {
  ingredients: string[];
  minutes: number;
  servings: number;
  diet: string;
  diets?: string[];
  allergies: string[];
  equipment: string[];
  lang: string;
  region?: string;
  weightKg?: number | null;
  weightGoal?: WeightGoal;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface DatasetStats {
  totalRecipes: number;
  totalIngredientAliases: number;
  regionsCount: number;
  categories: string[];
  languages: string[];
}
