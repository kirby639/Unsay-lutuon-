import type { Recipe } from "./types.ts";

export const SAMPLE_RECIPES: Recipe[] = [
  {
    name: "Tortang Itlog",
    description: "Simple Filipino omelette with tomato and onion.",
    cooking_time_minutes: 15,
    difficulty: "Easy",
    ingredients: [
      { name: "itlog", amount: "3 pcs" },
      { name: "kamatis", amount: "1 small, diced" },
      { name: "sibuyas", amount: "1/2, chopped" },
      { name: "asin", amount: "to taste" },
    ],
    steps: [
      "Beat the eggs with salt.",
      "Mix in the tomato and onion.",
      "Fry in a little oil until golden on both sides.",
    ],
    substitutes: ["No kamatis? Use any chopped vegetable you have."],
    food_safety_note: "Cook the egg until fully set.",
  },
  {
    name: "Ginisang Sardinas with Itlog",
    description: "Sauteed canned sardines with egg, great with rice.",
    cooking_time_minutes: 15,
    difficulty: "Easy",
    ingredients: [
      { name: "sardinas", amount: "1 can" },
      { name: "itlog", amount: "2 pcs" },
      { name: "bawang", amount: "3 cloves" },
      { name: "kamatis", amount: "1 pc" },
    ],
    steps: [
      "Saute garlic and tomato in oil.",
      "Add the sardines and simmer for 3 minutes.",
      "Pour in the beaten eggs and stir until cooked.",
    ],
    substitutes: ["No sardinas? Use canned tuna."],
    food_safety_note: "Cook the egg until fully set.",
  },
];
