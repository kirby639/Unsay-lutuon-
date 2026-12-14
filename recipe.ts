import { t } from "../i18n";
import type { DishImageKey, HsvSample, Lang, Recipe } from "../types";
import heroFeastImg from "../assets/images/hero_filipino_feast_1797004691491.jpg";
import sinigangImg from "../assets/images/dish_sinigang_baboy_1797004690486.jpg";
import tortangTalongImg from "../assets/images/dish_tortang_talong_1797004692178.jpg";
import inasalImg from "../assets/images/dish_chicken_inasal_1797004701099.jpg";
import afritadaImg from "../assets/images/dish_chicken_afritada_1797046057430.jpg";
import tinolaImg from "../assets/images/dish_tinolang_manok_1797046057447.jpg";
import pancitImg from "../assets/images/dish_pancit_canton_1797046058062.jpg";
import silogImg from "../assets/images/dish_silog_almusal_1797046059737.jpg";
import ginataanImg from "../assets/images/dish_ginataan_curry_1797046059196.jpg";
import seafoodImg from "../assets/images/dish_seafood_paksiw_1797046060766.jpg";
import pinakbetImg from "../assets/images/dish_pinakbet_1797046634235.jpg";
import tokwaImg from "../assets/images/dish_tokwa_baboy_1797046635822.jpg";
import spaghettiImg from "../assets/images/dish_pinoy_spaghetti_1797046634318.jpg";
import bistekImg from "../assets/images/dish_bistek_tagalog_1797046635496.jpg";
import kareKareImg from "../assets/images/dish_kare_kare_1797046635426.jpg";
import nilagaImg from "../assets/images/dish_nilagang_baboy_1797046635354.jpg";
import tortangItlogImg from "../assets/images/dish_tortang_itlog_1797171666522.jpg";
import ginisangSardinasImg from "../assets/images/dish_ginisang_sardinas_1797171666941.jpg";
import cornedBeefPatatasImg from "../assets/images/dish_corned_beef_patatas_1797171666965.jpg";
import hotdogSilogImg from "../assets/images/dish_hotdog_silog_1797171668447.jpg";
import misuaSardinasImg from "../assets/images/dish_misua_sardinas_1797171666568.jpg";
import kangkongTokwaImg from "../assets/images/dish_kangkong_tokwa_1797171668211.jpg";
import sinangagItlogImg from "../assets/images/dish_sinangag_itlog_1797179490647.jpg";
import porkMenudoImg from "../assets/images/dish_pork_menudo_1797179488103.jpg";
import bicolExpressImg from "../assets/images/dish_bicol_express_1797179489719.jpg";
import ginisangMonggoImg from "../assets/images/dish_ginisang_monggo_1797179490468.jpg";
import chickenSopasImg from "../assets/images/dish_chicken_sopas_1797179489430.jpg";
import sinigangHiponImg from "../assets/images/dish_sinigang_hipon_1797179491378.jpg";

export const HERO_IMAGE_SRC = heroFeastImg;

export const DISH_IMAGES: Record<DishImageKey, string> = {
  adobo: heroFeastImg,
  sinigang: sinigangImg,
  tortang_talong: tortangTalongImg,
  inasal: inasalImg,
  afritada: afritadaImg,
  tinola: tinolaImg,
  pancit: pancitImg,
  silog: silogImg,
  ginataan: ginataanImg,
  seafood: seafoodImg,
  pinakbet: pinakbetImg,
  tokwa: tokwaImg,
  spaghetti: spaghettiImg,
  bistek: bistekImg,
  kare_kare: kareKareImg,
  nilaga: nilagaImg,
  tortang_itlog: tortangItlogImg,
  ginisang_sardinas: ginisangSardinasImg,
  corned_beef_patatas: cornedBeefPatatasImg,
  hotdog_silog: hotdogSilogImg,
  misua_sardinas: misuaSardinasImg,
  kangkong_tokwa: kangkongTokwaImg,
  sinangag_itlog: sinangagItlogImg,
  pork_menudo: porkMenudoImg,
  bicol_express: bicolExpressImg,
  ginisang_monggo: ginisangMonggoImg,
  chicken_sopas: chickenSopasImg,
  sinigang_hipon: sinigangHiponImg,
};

const EXACT_DISH_IMAGE_BY_ID: Record<string, DishImageKey> = {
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

export function resolveDishImageKey(recipe: Recipe): DishImageKey | undefined {
  if (recipe.id && EXACT_DISH_IMAGE_BY_ID[recipe.id]) {
    return EXACT_DISH_IMAGE_BY_ID[recipe.id];
  }
  if (recipe.imageKey && DISH_IMAGES[recipe.imageKey] && !recipe.id) {
    return recipe.imageKey;
  }
  const name = recipe.name.toLowerCase();
  if (name === "tortang itlog") return "tortang_itlog";
  if (name.includes("ginisang sardinas")) return "ginisang_sardinas";
  if (name.includes("corned beef with patatas")) return "corned_beef_patatas";
  if (name.includes("hotdog & egg")) return "hotdog_silog";
  if (name.includes("misua with sardinas")) return "misua_sardinas";
  if (name.includes("adobong kangkong with tokwa")) return "kangkong_tokwa";
  if (name.includes("sinangag")) return "sinangag_itlog";
  if (name === "pork menudo") return "pork_menudo";
  if (name === "bicol express") return "bicol_express";
  if (name.includes("ginisang monggo")) return "ginisang_monggo";
  if (name === "chicken sopas") return "chicken_sopas";
  if (name === "sinigang na hipon") return "sinigang_hipon";
  if (name === "chicken adobo") return "adobo";
  if (name === "sinigang na baboy") return "sinigang";
  if (name === "tortang talong") return "tortang_talong";
  if (name.includes("chicken inasal")) return "inasal";
  if (name === "chicken afritada") return "afritada";
  if (name === "tinolang manok") return "tinola";
  if (name.includes("pancit canton")) return "pancit";
  if (name === "pinoy chicken curry") return "ginataan";
  if (name === "pinakbet") return "pinakbet";
  if (name.includes("tokwa't baboy")) return "tokwa";
  if (name.includes("pinoy style spaghetti")) return "spaghetti";
  if (name === "bistek tagalog") return "bistek";
  if (name.includes("kare-kare")) return "kare_kare";
  if (name === "nilagang baboy") return "nilaga";
  return undefined;
}

export function cleanList(values: string[]): string[] {
  const out: string[] = [];
  for (const raw of values) {
    const v = raw.trim().toLowerCase().slice(0, 40);
    if (v && !out.includes(v)) {
      out.push(v);
    }
  }
  return out.slice(0, 20);
}

export function recipeLabel(r: Recipe, lang: Lang): string {
  return `${r.name} · ${r.cooking_time_minutes} ${t("min", lang)} · ${r.difficulty}`;
}

export function recipeText(r: Recipe, lang: Lang): string {
  const servings = r.servings ?? r.base_servings ?? 2;
  const servingUnit = servings === 1 ? t("serving_singular", lang) : t("serving_plural", lang);
  const metaParts = [
    r.region,
    r.category,
    `${servings} ${servingUnit}`,
    `${r.cooking_time_minutes} ${t("min", lang)}`,
    r.difficulty,
    r.calories_per_serving ? `~${r.calories_per_serving} kcal` : null,
  ].filter(Boolean);

  const lines: string[] = [r.name, metaParts.join(" · "), "", r.description];

  if (r.flavor_profile) {
    lines.push(`${t("flavor_label", lang)}: ${r.flavor_profile}`);
  }
  if (r.dietary_badges && r.dietary_badges.length > 0) {
    lines.push(`${t("dietary_fit", lang)}: ${r.dietary_badges.join(" · ")}`);
  }
  if (r.allergen_tags !== undefined) {
    const formattedAllergens = r.allergen_tags.map(
      (tag) => tag.charAt(0).toUpperCase() + tag.slice(1)
    );
    lines.push(
      `${t("allergens_label", lang)}: ${
        formattedAllergens.length > 0 ? formattedAllergens.join(", ") : t("allergens_none", lang)
      }`
    );
  }

  lines.push("", `${t("ingredients", lang)} (${servings} ${servingUnit}):`);
  for (const ing of r.ingredients) {
    lines.push(`- ${ing.amount} ${ing.name}`);
  }

  lines.push("", `${t("steps", lang)}:`);
  r.steps.forEach((step, idx) => {
    lines.push(`${idx + 1}. ${step}`);
  });

  if (r.equipment_notes && Object.keys(r.equipment_notes).length > 0) {
    lines.push("", `${t("equipment_methods", lang)}:`);
    for (const [eq, note] of Object.entries(r.equipment_notes)) {
      lines.push(`- ${eq.charAt(0).toUpperCase() + eq.slice(1)}: ${note}`);
    }
  }

  if (r.substitutes && r.substitutes.length > 0) {
    lines.push("", `${t("substitutes", lang)}:`);
    for (const sub of r.substitutes) {
      lines.push(`- ${sub}`);
    }
  }
  if (r.food_safety_note) {
    lines.push("", `${t("safety", lang)}: ${r.food_safety_note}`);
  }
  if (r.source_name) {
    lines.push(
      "",
      `${t("source_label", lang)}: ${r.source_name}${r.source_url ? ` (${r.source_url})` : ""}`
    );
  }
  return lines.join("\n");
}

export function recipeFilename(r: Recipe): string {
  const slug = r.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "recipe"}.txt`;
}

export function downloadRecipe(r: Recipe, lang: Lang): void {
  const content = recipeText(r, lang);
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = recipeFilename(r);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) {
      h = ((gn - bn) / d) % 6;
    } else if (max === gn) {
      h = (bn - rn) / d + 2;
    } else {
      h = (rn - gn) / d + 4;
    }
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : Math.round((d / max) * 100);
  const v = Math.round(max * 100);
  return { h, s, v };
}

/**
 * Extracts dominant quantized HSV color clusters from an image in-browser
 * so the server's HSV K-Nearest-Neighbor Vision Classifier can detect ingredients
 * without using any generative AI.
 */
export async function extractHsvClustersFromImage(file: File): Promise<HsvSample[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not decode image."));
      img.onload = () => {
        const size = 48;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        const buckets = new Map<
          string,
          { count: number; hSum: number; sSum: number; vSum: number }
        >();
        let validPixels = 0;

        for (let i = 0; i < data.length; i += 4) {
          const { h, s, v } = rgbToHsv(data[i], data[i + 1], data[i + 2]);
          // Skip deep black shadows and pure sterile white backgrounds
          if (v < 15 || (s < 8 && v > 92)) continue;
          validPixels += 1;

          const hBin = Math.floor(h / 24);
          const sBin = Math.floor(s / 25);
          const vBin = Math.floor(v / 25);
          const key = `${hBin}-${sBin}-${vBin}`;
          const prev = buckets.get(key) ?? { count: 0, hSum: 0, sSum: 0, vSum: 0 };
          buckets.set(key, {
            count: prev.count + 1,
            hSum: prev.hSum + h,
            sSum: prev.sSum + s,
            vSum: prev.vSum + v,
          });
        }

        if (validPixels === 0) {
          resolve([]);
          return;
        }

        const clusters: HsvSample[] = Array.from(buckets.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 12)
          .map((b) => ({
            h: Math.round(b.hSum / b.count),
            s: Math.round(b.sSum / b.count),
            v: Math.round(b.vSum / b.count),
            weight: b.count / validPixels,
          }));

        resolve(clusters);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
