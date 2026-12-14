import test from "node:test";
import assert from "node:assert/strict";
import { FILIPINO_RECIPES } from "../data/filipinoRecipes.ts";
import { filterAllergens } from "../safety.ts";
import type { DatasetRecipe } from "../types.ts";
import {
  answerQuestionWithClassifier,
  getCatalogRecipes,
  matchRecipesWithML,
  passesSingleDiet,
  refineRecipeDeterministic,
} from "./engine.ts";

test("cooking time instruction does not change serving count", () => {
  const base = getCatalogRecipes("English").find((r) => r.id === "chicken-adobo")!;
  const refined = refineRecipeDeterministic(base, "simmer for 15 minutes", "English", []);
  assert.equal(refined.servings, base.servings);

  const scaledPeople = refineRecipeDeterministic(base, "for 6 people", "English", []);
  assert.equal(scaledPeople.servings, 6);

  const scaledTagalog = refineRecipeDeterministic(base, "para sa 4 na tao", "Tagalog", []);
  assert.equal(scaledTagalog.servings, 4);
});

test("ingredient removal skips stop-words like 'the' and uses word boundaries", () => {
  const bicol = getCatalogRecipes("English").find((r) => r.id === "bicol-express")!;
  assert.ok(
    bicol.ingredients.some((i) => /sili|chili/i.test(i.name)),
    "expected Bicol Express to include chili"
  );

  const removedChili = refineRecipeDeterministic(bicol, "remove the chili", "English", []);
  assert.equal(
    removedChili.ingredients.some((i) => /sili|chili/i.test(i.name)),
    false
  );

  const adobo = getCatalogRecipes("English").find((r) => r.id === "chicken-adobo")!;
  const origCount = adobo.ingredients.length;
  // "oregano" and "menudo" end in "no" — must not trigger ingredient removal
  const untouched = refineRecipeDeterministic(adobo, "add oregano or menudo style", "English", []);
  assert.equal(untouched.ingredients.length, origCount);

  const noMoreGarlic = refineRecipeDeterministic(adobo, "no more garlic", "English", []);
  assert.equal(
    noMoreGarlic.ingredients.some((i) => /garlic|bawang/i.test(i.name)),
    false
  );
});

test("vegan filter allows coconut cream and peanut butter while rejecting cow dairy", () => {
  const template = FILIPINO_RECIPES[0];
  const makeVeganCandidate = (ingName: string, canonical = "pantry"): DatasetRecipe => ({
    ...template,
    id: "synthetic-vegan-test",
    allergen_tags: [],
    dietary_tags: {
      has_pork: false,
      has_seafood: false,
      has_meat: false,
      is_vegetarian: true,
    },
    ingredients: [
      {
        name: ingName,
        canonical,
        quantity: 1,
        unit: "cup",
        amount: "1 cup",
        essential: true,
      },
    ],
  });

  assert.equal(passesSingleDiet(makeVeganCandidate("coconut cream"), "Vegan"), true);
  assert.equal(passesSingleDiet(makeVeganCandidate("coconut milk"), "Vegan"), true);
  assert.equal(passesSingleDiet(makeVeganCandidate("peanut butter", "peanuts"), "Vegan"), true);
  assert.equal(passesSingleDiet(makeVeganCandidate("evaporated milk", "gatas"), "Vegan"), false);
  assert.equal(passesSingleDiet(makeVeganCandidate("butter"), "Vegan"), false);
  assert.equal(passesSingleDiet(makeVeganCandidate("cheddar cheese"), "Vegan"), false);

  const veganMatches = matchRecipesWithML({
    ingredients: ["kalabasa", "sitaw", "gata"],
    minutes: 45,
    servings: 2,
    diet: "Vegan",
    diets: ["Vegan"],
    allergies: [],
    equipment: ["stove"],
    lang: "English",
  });
  assert.ok(veganMatches.some((r) => r.id === "ginataang-kalabasa-sitaw"));
});

test("Q&A classifier refuses low-confidence guesses with an unsure fallback", () => {
  const adobo = getCatalogRecipes("English").find((r) => r.id === "chicken-adobo")!;

  const gibberish = answerQuestionWithClassifier(adobo, [], "asdf qwerty", "English");
  assert.equal(gibberish.intent, "unsure");
  assert.match(gibberish.answer, /not sure/i);

  const unknownSalt = answerQuestionWithClassifier(adobo, [], "how much salt should i add", "English");
  assert.equal(unknownSalt.intent, "unsure");
  assert.match(unknownSalt.answer, /not sure/i);

  const airFryer = answerQuestionWithClassifier(adobo, [], "can i cook this in an air fryer", "English");
  assert.equal(airFryer.intent, "equipment_adaptation");

  const offTopic = answerQuestionWithClassifier(adobo, [], "who won the basketball game yesterday", "English");
  assert.equal(offTopic.intent, "off_topic");
});

test("Q&A answers are localized into Tagalog and Cebuano for all intents", () => {
  const adobo = getCatalogRecipes("English").find((r) => r.id === "chicken-adobo")!;
  const prompts = [
    "can i cook this in an air fryer",
    "what can i substitute for soy sauce",
    "how long can i store leftovers",
    "how do i know chicken is safe and cooked",
    "how many minutes does this take",
    "how can i make this less spicy",
    "how do i double for 6 people",
    "who won the basketball game",
    "asdf qwerty",
  ];

  for (const q of prompts) {
    const tl = answerQuestionWithClassifier(adobo, [], q, "Tagalog");
    const ceb = answerQuestionWithClassifier(adobo, [], q, "Cebuano");
    const en = answerQuestionWithClassifier(adobo, [], q, "English");
    assert.notEqual(tl.answer, en.answer, `Tagalog should differ from English for "${q}"`);
    assert.notEqual(ceb.answer, en.answer, `Cebuano should differ from English for "${q}"`);
  }
});

test("filterAllergens catches declared allergens on cached recipe hits", () => {
  const kareKare = getCatalogRecipes("English").find((r) => r.id === "pork-kare-kare")!;
  const sinigang = getCatalogRecipes("English").find((r) => r.id === "sinigang-na-baboy")!;
  const safe = filterAllergens([kareKare, sinigang], ["peanut"]);
  assert.equal(safe.some((r) => r.id === "pork-kare-kare"), false);
  assert.equal(safe.some((r) => r.id === "sinigang-na-baboy"), true);
});

test("all 52 recipes have unbundled, scalable ingredients and key step ingredients included", () => {
  assert.equal(FILIPINO_RECIPES.length, 52);
  for (const recipe of FILIPINO_RECIPES) {
    assert.ok(recipe.ingredients.length >= 4, `${recipe.id} should list full ingredients`);
    for (const ing of recipe.ingredients) {
      assert.equal(
        /[&+]/.test(ing.name) || /[&+]/.test(ing.unit),
        false,
        `${recipe.id} still has bundled ingredient "${ing.name}" (${ing.unit})`
      );
      if (ing.quantity === null) {
        assert.equal(
          /\d/.test(ing.amount),
          false,
          `${recipe.id} has numeric amount "${ing.amount}" without scalable quantity on "${ing.name}"`
        );
      }
    }
  }

  const curry = FILIPINO_RECIPES.find((r) => r.id === "pinoy-chicken-curry")!;
  assert.ok(curry.ingredients.some((i) => /curry powder/i.test(i.name)));

  const humba = FILIPINO_RECIPES.find((r) => r.id === "visayan-humba")!;
  assert.ok(humba.ingredients.some((i) => /brown sugar/i.test(i.name)));
  assert.ok(humba.ingredients.some((i) => /bay leaves|laurel/i.test(i.name)));

  const sinigangFish = FILIPINO_RECIPES.find((r) => r.id === "sinigang-na-isda")!;
  assert.ok(sinigangFish.ingredients.some((i) => /tamarind/i.test(i.name)));

  const tinapa = FILIPINO_RECIPES.find((r) => r.id === "tinapa-ensaladang-kamatis")!;
  assert.ok(tinapa.ingredients.some((i) => i.canonical === "kanin"));
});

test("catalog recipes expose rich recipe detail metadata, scale cleanly, and avoid Pork-free allergen false positives", () => {
  const catalog = getCatalogRecipes("English");
  const adobo = catalog.find((r) => r.id === "chicken-adobo")!;
  assert.ok(adobo.dietary_badges?.includes("Halal-friendly"));
  assert.ok(adobo.dietary_badges?.includes("Low-carb"));
  assert.ok(adobo.allergen_tags && adobo.allergen_tags.length > 0);
  assert.ok(adobo.equipment_notes && Object.keys(adobo.equipment_notes).length > 0);
  assert.ok(adobo.ingredients.some((i) => i.canonical === "pantry"));

  // "Pork-free" dietary badge must NOT trigger false-positive exclusion when avoiding pork
  const withPorkFreeBadge = {
    ...adobo,
    dietary_badges: ["Pork-free", ...(adobo.dietary_badges ?? [])],
  };
  const porkFreeFiltered = filterAllergens([withPorkFreeBadge], ["pork"]);
  assert.equal(porkFreeFiltered.length, 1);

  // Scaling to 1 serving uses singular grammar and scales water/garlic proportionally
  const single = refineRecipeDeterministic(adobo, "for 1 serving", "English", []);
  assert.equal(single.servings, 1);
  assert.match(single.name, /\(1 serving\)$/);

  const batch = refineRecipeDeterministic(adobo, "for 6 people", "English", []);
  assert.equal(batch.servings, 6);
  const garlicSingle = single.ingredients.find((i) => i.canonical === "bawang")!;
  const garlicBatch = batch.ingredients.find((i) => i.canonical === "bawang")!;
  assert.notEqual(garlicSingle.amount, garlicBatch.amount);
});

