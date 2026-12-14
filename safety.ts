import { expandAllergenTerms } from "./data/ingredients.ts";
import type { Recipe } from "./types.ts";

export class UnsafeResultError extends Error {
  constructor(message = "That change would include a declared allergen.") {
    super(message);
    this.name = "UnsafeResultError";
  }
}

export function violates(recipe: Recipe, allergies: string[]): boolean {
  const expanded = expandAllergenTerms(allergies);
  if (expanded.length === 0) return false;
  const text = JSON.stringify({
    name: recipe.name,
    description: recipe.description,
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    substitutes: recipe.substitutes,
    allergen_tags: recipe.allergen_tags,
    food_safety_note: recipe.food_safety_note,
  }).toLowerCase();
  return expanded.some((term) => text.includes(term));
}

export function filterAllergens(recipes: Recipe[], allergies: string[]): Recipe[] {
  if (!allergies || allergies.length === 0) {
    return recipes;
  }
  return recipes.filter((r) => !violates(r, allergies));
}
