import { useState } from "react";
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Utensils,
} from "lucide-react";
import { t } from "../i18n";
import type { ChatMessage, Ingredient, Lang, Recipe } from "../types";
import { downloadRecipe, resolveDishImageKey } from "../utils/recipe";
import { DishPhoto } from "./DishPhoto";

interface RecipeCardProps {
  recipe: Recipe;
  lang: Lang;
  expanded: boolean;
  onToggle: () => void;
  isLoggedIn: boolean;
  onSave?: (recipe: Recipe) => Promise<void>;
  onRemove?: () => Promise<void>;
  onRefine?: (instruction: string) => Promise<string | null>;
  chatHistory?: ChatMessage[];
  onAsk?: (question: string) => Promise<string | null>;
}

function formatEquipmentName(eq: string): string {
  return eq
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatAllergenLabel(tag: string): string {
  return tag.charAt(0).toUpperCase() + tag.slice(1);
}

function isIngredientOnHand(ing: Ingredient, matchedList?: string[]): boolean {
  if (!matchedList || matchedList.length === 0) return false;
  if (!ing.canonical || ing.canonical === "pantry") return false;
  const matchedSet = new Set(matchedList.map((m) => m.toLowerCase()));
  if (matchedSet.has(ing.canonical.toLowerCase())) return true;
  const words = ing.name.toLowerCase().split(/[^a-z0-9]+/);
  return words.some((w) => w.length >= 3 && matchedSet.has(w));
}

export function RecipeCard({
  recipe,
  lang,
  expanded,
  onToggle,
  isLoggedIn,
  onSave,
  onRemove,
  onRefine,
  chatHistory = [],
  onAsk,
}: RecipeCardProps) {
  const [refineText, setRefineText] = useState("");
  const [refining, setRefining] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);

  const [questionText, setQuestionText] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [copiedIngredients, setCopiedIngredients] = useState(false);

  const runRefine = async (instruction: string) => {
    if (!onRefine || !instruction.trim() || refining) return;
    setRefineError(null);
    setRefining(true);
    try {
      const err = await onRefine(instruction.trim());
      if (err) {
        setRefineError(err);
      } else {
        setRefineText("");
      }
    } finally {
      setRefining(false);
    }
  };

  const runAsk = async (question: string) => {
    if (!onAsk || !question.trim() || asking) return;
    setAskError(null);
    setAsking(true);
    try {
      const err = await onAsk(question.trim());
      if (err) {
        setAskError(err);
      } else {
        setQuestionText("");
      }
    } finally {
      setAsking(false);
    }
  };

  const handleSave = async () => {
    if (!onSave || saving) return;
    setSaving(true);
    try {
      await onSave(recipe);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyIngredients = async () => {
    const lines = recipe.ingredients.map((ing) => `${ing.amount} ${ing.name}`.trim());
    const text = `${recipe.name} (${currentServings} ${servingUnit})\n${lines.map((l) => `- ${l}`).join("\n")}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "absolute";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedIngredients(true);
      window.setTimeout(() => setCopiedIngredients(false), 2000);
    } catch {
      // Ignore clipboard failures silently in restricted contexts
    }
  };

  const toggleStep = (idx: number) => {
    setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const currentServings = recipe.servings ?? recipe.base_servings ?? 2;
  const servingUnit =
    currentServings === 1 ? t("serving_singular", lang) : t("serving_plural", lang);
  const resolvedImageKey = resolveDishImageKey(recipe);

  const hasGroupingMeta = recipe.ingredients.some((i) => i.canonical !== undefined);
  const mainIngredients = hasGroupingMeta
    ? recipe.ingredients.filter((i) => i.canonical !== "pantry")
    : recipe.ingredients;
  const pantryIngredients = hasGroupingMeta
    ? recipe.ingredients.filter((i) => i.canonical === "pantry")
    : [];
  const showGroupedIngredients =
    mainIngredients.length > 0 && pantryIngredients.length > 0;

  const doneCount = recipe.steps.reduce(
    (count, _, idx) => (checkedSteps[idx] ? count + 1 : count),
    0
  );
  const progressPct =
    recipe.steps.length > 0 ? Math.round((doneCount / recipe.steps.length) * 100) : 0;

  const equipmentEntries = recipe.equipment_notes
    ? Object.entries(recipe.equipment_notes).filter(([, note]) => Boolean(note))
    : [];

  const formattedAllergens = (recipe.allergen_tags ?? []).map(formatAllergenLabel);
  const hasDietaryOrAllergenInfo =
    (recipe.dietary_badges && recipe.dietary_badges.length > 0) ||
    recipe.allergen_tags !== undefined;

  const quickPeoplePrompt =
    lang === "Tagalog"
      ? `para sa ${currentServings + 2} na tao`
      : lang === "Cebuano"
      ? `para sa ${currentServings + 2} ka tawo`
      : `for ${currentServings + 2} people`;
  const quickMildPrompt =
    lang === "Tagalog"
      ? "hindi maanghang"
      : lang === "Cebuano"
      ? "dili anghang"
      : "less spicy";

  const renderIngredientRow = (ing: Ingredient, key: string) => {
    const onHand = isIngredientOnHand(ing, recipe.match?.matchedIngredients);
    return (
      <li
        key={key}
        className="flex items-baseline justify-between gap-3 py-1.5 border-b border-[#F3F1EC] last:border-b-0"
      >
        <span className="text-[#1A1816] flex items-baseline gap-1.5 min-w-0">
          {onHand && (
            <Check
              className="w-3.5 h-3.5 text-[#2F6846] shrink-0 translate-y-0.5"
              aria-label={t("on_hand", lang)}
            />
          )}
          <span className="break-words">{ing.name}</span>
        </span>
        <span className="font-mono-num text-xs text-[#5C5852] shrink-0 whitespace-nowrap">
          {ing.amount}
        </span>
      </li>
    );
  };

  return (
    <article className="border border-[#E5E2DA] rounded-xl bg-white overflow-hidden transition-colors">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-[#FAF9F6] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B43E14]"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          {!expanded && (
            <div className="w-16 h-12 rounded-lg overflow-hidden border border-[#E5E2DA] shrink-0 hidden sm:block">
              <DishPhoto
                imageKey={resolvedImageKey}
                alt={recipe.name}
                category={recipe.category}
                region={recipe.region}
                flavorProfile={recipe.flavor_profile}
                compact
                className="w-full h-full"
              />
            </div>
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5C5852]">
              {recipe.region && <span>{recipe.region}</span>}
              {recipe.region && recipe.category && <span aria-hidden="true">·</span>}
              {recipe.category && <span>{recipe.category}</span>}
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {recipe.cooking_time_minutes} {t("min", lang)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{recipe.difficulty}</span>
              {recipe.calories_per_serving && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">~{recipe.calories_per_serving} kcal</span>
                </>
              )}
            </div>
            <h3 className="font-display text-lg font-semibold text-[#1A1816] leading-snug">
              {recipe.name}
            </h3>
            {recipe.match && (
              <p className="text-xs text-[#B43E14] font-medium font-mono-num">
                {recipe.match.reason}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 pt-1">
          {recipe.match && (
            <span className="font-mono-num text-sm font-semibold text-[#1A1816]">
              {recipe.match.pantryMatchPercent}%
            </span>
          )}
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-[#5C5852]" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[#5C5852]" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-5 pb-5 pt-3 border-t border-[#E5E2DA] space-y-5 text-[15px]">
          <div className="overflow-hidden rounded-lg border border-[#E5E2DA] aspect-[16/9] max-h-[260px] w-full">
            <DishPhoto
              imageKey={resolvedImageKey}
              alt={recipe.name}
              category={recipe.category}
              region={recipe.region}
              flavorProfile={recipe.flavor_profile}
              className="w-full h-full"
            />
          </div>

          <p className="text-[#1A1816] leading-relaxed">{recipe.description}</p>

          {/* Quick Culinary Specs Grid (zero pills, 1px hairline structure) */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#E5E2DA] border border-[#E5E2DA] rounded-lg overflow-hidden">
            <div className="bg-[#FAF9F6] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-[#5C5852] uppercase tracking-wider">
                {t("yield_label", lang)}
              </dt>
              <dd className="text-sm font-semibold text-[#1A1816] font-mono-num mt-0.5">
                {currentServings} {servingUnit}
              </dd>
            </div>
            <div className="bg-[#FAF9F6] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-[#5C5852] uppercase tracking-wider">
                {t("time_level_label", lang)}
              </dt>
              <dd className="text-sm font-semibold text-[#1A1816] mt-0.5">
                <span className="font-mono-num">
                  {recipe.cooking_time_minutes} {t("min", lang)}
                </span>{" "}
                · {recipe.difficulty}
              </dd>
            </div>
            <div className="bg-[#FAF9F6] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-[#5C5852] uppercase tracking-wider">
                {t("flavor_label", lang)}
              </dt>
              <dd className="text-sm font-semibold text-[#1A1816] mt-0.5 leading-snug">
                {recipe.flavor_profile || "—"}
              </dd>
            </div>
            <div className="bg-[#FAF9F6] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-[#5C5852] uppercase tracking-wider">
                {t("calories_label", lang)}
              </dt>
              <dd className="text-sm font-semibold text-[#1A1816] font-mono-num mt-0.5">
                {recipe.calories_per_serving ? `~${recipe.calories_per_serving} kcal` : "—"}
              </dd>
            </div>
          </dl>

          {/* Dietary Fit & Allergen Disclosures (clean typographic list, zero pills) */}
          {hasDietaryOrAllergenInfo && (
            <div className="rounded-lg border border-[#E5E2DA] bg-white px-3.5 py-2.5 text-xs space-y-1">
              {recipe.dietary_badges && recipe.dietary_badges.length > 0 && (
                <p className="text-[#5C5852]">
                  <span className="font-semibold text-[#1A1816]">
                    {t("dietary_fit", lang)}:{" "}
                  </span>
                  <span>{recipe.dietary_badges.join(" · ")}</span>
                </p>
              )}
              {recipe.allergen_tags !== undefined && (
                <p>
                  <span className="font-semibold text-[#1A1816]">
                    {t("allergens_label", lang)}:{" "}
                  </span>
                  <span
                    className={
                      formattedAllergens.length > 0
                        ? "text-[#B43E14] font-medium"
                        : "text-[#5C5852]"
                    }
                  >
                    {formattedAllergens.length > 0
                      ? formattedAllergens.join(", ")
                      : t("allergens_none", lang)}
                  </span>
                </p>
              )}
            </div>
          )}

          {recipe.match && (
            <div className="rounded-lg bg-[#FAF9F6] border border-[#E5E2DA] p-3.5 text-xs text-[#5C5852] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#1A1816]">{t("ml_breakdown", lang)}</span>
                <span className="font-mono-num font-semibold text-[#B43E14]">
                  {recipe.match.pantryMatchPercent}% pantry match ·{" "}
                  {recipe.match.cosineSimilarityPercent ?? 0}% TF-IDF vector
                </span>
              </div>
              {recipe.match.matchedIngredients.length > 0 && (
                <p>
                  <span className="font-medium text-[#1A1816]">{t("on_hand", lang)}: </span>
                  {recipe.match.matchedIngredients.join(", ")}
                </p>
              )}
              {recipe.match.missingIngredients.length > 0 && (
                <p>
                  <span className="font-medium text-[#1A1816]">{t("needed", lang)}: </span>
                  {recipe.match.missingIngredients.join(", ")}
                </p>
              )}
              {recipe.match.weightGuidance && (
                <p>
                  <span className="font-medium text-[#1A1816]">{t("weight_fit", lang)}: </span>
                  {recipe.match.weightGuidance}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-sm text-[#1A1816]">
                  {t("ingredients", lang)}{" "}
                  <span className="font-mono-num text-xs font-normal text-[#5C5852] whitespace-nowrap">
                    ({currentServings} {servingUnit})
                  </span>
                </h4>
                <button
                  type="button"
                  onClick={handleCopyIngredients}
                  aria-label={`${t("copy_ingredients", lang)} — ${recipe.name}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-xs font-medium text-[#1A1816] transition-colors cursor-pointer shrink-0"
                >
                  {copiedIngredients ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#2F6846]" />
                      <span className="text-[#2F6846]">{t("copied", lang)}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#5C5852]" />
                      <span>{t("copy_ingredients", lang)}</span>
                    </>
                  )}
                </button>
              </div>

              {showGroupedIngredients ? (
                <div className="space-y-3.5">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C5852] mb-1">
                      {t("core_ingredients", lang)}
                    </p>
                    <ul className="text-sm">
                      {mainIngredients.map((ing, idx) =>
                        renderIngredientRow(ing, `main-${idx}-${ing.name}`)
                      )}
                    </ul>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C5852] mb-1">
                      {t("pantry_seasonings", lang)}
                    </p>
                    <ul className="text-sm">
                      {pantryIngredients.map((ing, idx) =>
                        renderIngredientRow(ing, `pantry-${idx}-${ing.name}`)
                      )}
                    </ul>
                  </div>
                </div>
              ) : (
                <ul className="text-sm">
                  {recipe.ingredients.map((ing, idx) =>
                    renderIngredientRow(ing, `flat-${idx}-${ing.name}`)
                  )}
                </ul>
              )}
            </div>

            <div className="md:col-span-7">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h4 className="font-semibold text-sm text-[#1A1816]">{t("steps", lang)}</h4>
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="font-mono-num text-[#5C5852]">
                    {doneCount}/{recipe.steps.length} {t("steps_done", lang)}
                  </span>
                  {doneCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setCheckedSteps({})}
                      className="inline-flex items-center gap-1 text-[#B43E14] hover:underline font-medium cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{t("reset_steps", lang)}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="h-1 w-full bg-[#F3F1EC] overflow-hidden mb-3" aria-hidden="true">
                <div
                  className="h-full bg-[#B43E14] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <ol className="space-y-2.5 text-sm">
                {recipe.steps.map((step, idx) => {
                  const done = Boolean(checkedSteps[idx]);
                  return (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => toggleStep(idx)}
                        aria-pressed={done}
                        className="w-full flex items-start gap-2.5 text-left cursor-pointer group"
                      >
                        <span
                          className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 font-mono-num text-xs transition-colors ${
                            done
                              ? "bg-[#1A1816] border-[#1A1816] text-white"
                              : "border-[#D5D0C5] text-[#5C5852] group-hover:border-[#B43E14]"
                          }`}
                        >
                          {done ? <Check className="w-3 h-3" /> : idx + 1}
                        </span>
                        <span
                          className={`leading-relaxed ${
                            done ? "line-through text-[#8C877E]" : "text-[#1A1816]"
                          }`}
                        >
                          {step}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {equipmentEntries.length > 0 && (
            <div className="rounded-lg bg-[#FAF9F6] border border-[#E5E2DA] px-3.5 py-3 text-xs space-y-2">
              <div className="flex items-center gap-2 text-[#1A1816] font-semibold">
                <Utensils className="w-3.5 h-3.5 text-[#B43E14] shrink-0" />
                <span>{t("equipment_methods", lang)}</span>
              </div>
              <dl className="space-y-1.5 text-[#5C5852]">
                {(!recipe.equipment || recipe.equipment.includes("stove")) && (
                  <div className="flex flex-col sm:flex-row sm:gap-2">
                    <dt className="font-semibold text-[#1A1816] shrink-0">
                      {t("stovetop_method", lang)}:
                    </dt>
                    <dd>
                      <span className="font-mono-num">
                        {recipe.cooking_time_minutes} {t("min", lang)}
                      </span>{" "}
                      ({recipe.difficulty})
                    </dd>
                  </div>
                )}
                {equipmentEntries.map(([eq, note]) => (
                  <div key={eq} className="flex flex-col sm:flex-row sm:gap-2">
                    <dt className="font-semibold text-[#1A1816] shrink-0">
                      {formatEquipmentName(eq)}:
                    </dt>
                    <dd className="leading-relaxed">{note}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {recipe.substitutes && recipe.substitutes.length > 0 && (
            <div className="pt-1">
              <h4 className="font-semibold text-sm text-[#1A1816] mb-1.5">
                {t("substitutes", lang)}
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-sm text-[#5C5852]">
                {recipe.substitutes.map((sub, idx) => (
                  <li key={idx}>{sub}</li>
                ))}
              </ul>
            </div>
          )}

          {recipe.food_safety_note && (
            <div className="flex items-start gap-2.5 rounded-lg bg-[#FAF9F6] border border-[#E5E2DA] px-3.5 py-2.5 text-sm text-[#1A1816]">
              <ShieldAlert className="w-4 h-4 text-[#B43E14] shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold">{t("safety", lang)}:</strong>{" "}
                <span className="text-[#5C5852]">{recipe.food_safety_note}</span>
              </div>
            </div>
          )}

          {(recipe.source_name || recipe.nutrition_basis) && (
            <div className="flex items-start gap-2.5 rounded-lg bg-[#FAF9F6] border border-[#E5E2DA] px-3.5 py-2.5 text-xs text-[#5C5852]">
              <BookOpen className="w-4 h-4 text-[#B43E14] shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                {recipe.source_name && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#1A1816]">
                    <span className="font-semibold">{t("source_label", lang)}:</span>
                    {recipe.source_url ? (
                      <a
                        href={recipe.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#B43E14] hover:underline"
                      >
                        <span>{recipe.source_name}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="font-medium">{recipe.source_name}</span>
                    )}
                  </div>
                )}
                {recipe.source_reference && <p>{recipe.source_reference}</p>}
                {recipe.nutrition_basis && (
                  <p>
                    <span className="font-semibold text-[#1A1816]">
                      {t("nutrition_basis_label", lang)}:
                    </span>{" "}
                    {recipe.nutrition_basis}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {onSave && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#FAF9F6] text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Bookmark className="w-4 h-4 text-[#B43E14]" />
                {isLoggedIn ? t("save", lang) : t("login_to_save", lang)}
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadRecipe(recipe, lang)}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#FAF9F6] text-sm font-medium text-[#1A1816] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-[#5C5852]" />
              {t("download", lang)}
            </button>

            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#FEF2F2] text-[#991B1B] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                {t("remove", lang)}
              </button>
            )}

            {onSave && !isLoggedIn && (
              <span className="text-xs text-[#5C5852]">{t("login_needed", lang)}</span>
            )}
          </div>

          {onRefine && (
            <div className="pt-4 border-t border-[#E5E2DA] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-semibold text-[#1A1816]">
                  {t("refine", lang)}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    quickPeoplePrompt,
                    quickMildPrompt,
                    "air fryer",
                    "rice cooker",
                  ].map((quick) => (
                    <button
                      key={quick}
                      type="button"
                      onClick={() => runRefine(quick)}
                      disabled={refining}
                      className="px-2.5 py-1 text-xs font-medium rounded-md border border-[#E5E2DA] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-[#1A1816] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {quick}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={refineText}
                  onChange={(e) => setRefineText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") runRefine(refineText);
                  }}
                  placeholder={t("refine_ph", lang)}
                  className="flex-1 min-h-[42px] px-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E14]/30"
                />
                <button
                  type="button"
                  onClick={() => runRefine(refineText)}
                  disabled={refining || !refineText.trim()}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#FAF9F6] text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {refining ? t("spinner", lang) : t("refine_btn", lang)}
                </button>
              </div>
              {refineError && (
                <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-sm text-[#991B1B]">
                  {refineError}
                </div>
              )}
            </div>
          )}

          {onAsk && (
            <div className="pt-4 border-t border-[#E5E2DA] space-y-2.5">
              {chatHistory.length > 0 && (
                <div className="space-y-2">
                  {chatHistory.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-lg px-3.5 py-2.5 text-sm ${
                        m.role === "user"
                          ? "bg-[#F3F1EC] text-[#1A1816]"
                          : "bg-[#FAF9F6] border border-[#E5E2DA] text-[#1A1816]"
                      }`}
                    >
                      <span className="font-semibold mr-1.5">
                        {m.role === "user" ? t("you_label", lang) : t("guide_label", lang)}
                      </span>
                      <span className="whitespace-pre-wrap">{m.content}</span>
                    </div>
                  ))}
                </div>
              )}

              <label className="block text-sm font-semibold text-[#1A1816]">
                {t("ask", lang)}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") runAsk(questionText);
                  }}
                  placeholder={t("ask_ph", lang)}
                  className="flex-1 min-h-[42px] px-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E14]/30"
                />
                <button
                  type="button"
                  onClick={() => runAsk(questionText)}
                  disabled={asking || !questionText.trim()}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#FAF9F6] text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {asking ? t("spinner", lang) : t("ask_btn", lang)}
                </button>
              </div>
              {askError && (
                <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-sm text-[#991B1B]">
                  {askError}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
