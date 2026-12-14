// Non-Generative Computer Vision: HSV Color-Space Nearest-Neighbor Ingredient Classifier
// Operates on quantized HSV chromatic samples extracted from the user's photo on the client.

export interface HsvSample {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
  weight: number; // 0..1 cluster pixel share
}

export interface VisionPrototype {
  ingredient: string;
  label: string;
  h: number;
  s: number;
  v: number;
  tolerance: number;
}

const VISION_PROTOTYPES: VisionPrototype[] = [
  { ingredient: "kamatis", label: "kamatis (tomato)", h: 8, s: 75, v: 75, tolerance: 35 },
  { ingredient: "sili", label: "sili (red chili)", h: 2, s: 82, v: 65, tolerance: 32 },
  { ingredient: "hotdog", label: "hotdog", h: 352, s: 68, v: 70, tolerance: 34 },
  { ingredient: "talong", label: "talong (eggplant)", h: 285, s: 48, v: 36, tolerance: 38 },
  { ingredient: "sibuyas", label: "sibuyas (red onion)", h: 325, s: 44, v: 46, tolerance: 36 },
  { ingredient: "kangkong", label: "kangkong (leafy greens)", h: 118, s: 58, v: 46, tolerance: 38 },
  { ingredient: "sitaw", label: "sitaw (string beans)", h: 102, s: 52, v: 54, tolerance: 36 },
  { ingredient: "ampalaya", label: "ampalaya (bitter gourd)", h: 95, s: 48, v: 48, tolerance: 35 },
  { ingredient: "repolyo", label: "repolyo (cabbage)", h: 88, s: 32, v: 74, tolerance: 32 },
  { ingredient: "kalabasa", label: "kalabasa (squash)", h: 32, s: 72, v: 78, tolerance: 32 },
  { ingredient: "carrots", label: "carrots", h: 24, s: 80, v: 80, tolerance: 30 },
  { ingredient: "mais", label: "mais (corn)", h: 48, s: 75, v: 85, tolerance: 30 },
  { ingredient: "patatas", label: "patatas (potato)", h: 36, s: 34, v: 66, tolerance: 30 },
  { ingredient: "luya", label: "luya (ginger)", h: 40, s: 38, v: 70, tolerance: 30 },
  { ingredient: "itlog", label: "itlog (egg)", h: 34, s: 22, v: 84, tolerance: 28 },
  { ingredient: "bawang", label: "bawang (garlic)", h: 42, s: 12, v: 88, tolerance: 26 },
  { ingredient: "tokwa", label: "tokwa (tofu)", h: 44, s: 14, v: 86, tolerance: 26 },
  { ingredient: "manok", label: "manok (chicken)", h: 22, s: 24, v: 80, tolerance: 28 },
  { ingredient: "baboy", label: "baboy (pork)", h: 350, s: 28, v: 72, tolerance: 30 },
  { ingredient: "isda", label: "isda (fish)", h: 205, s: 18, v: 62, tolerance: 34 },
];

function circularHueDistance(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2);
  return Math.min(diff, 360 - diff);
}

function hsvDistance(a: HsvSample, b: VisionPrototype): number {
  // Weight hue less when saturation is very low (neutral whites/creams)
  const satFactor = Math.min(a.s, b.s) / 100;
  const dh = (circularHueDistance(a.h, b.h) / 180) * 100 * (0.4 + 0.6 * satFactor);
  const ds = Math.abs(a.s - b.s) * 0.7;
  const dv = Math.abs(a.v - b.v) * 0.6;
  return Math.sqrt(dh * dh + ds * ds + dv * dv);
}

export interface DetectedVisualIngredient {
  ingredient: string;
  confidence: number;
}

/**
 * Classifies extracted dominant HSV color clusters from an image using
 * Nearest-Neighbor similarity in HSV color space. Zero generative AI.
 */
export function classifyIngredientsFromHsv(
  clusters: HsvSample[]
): DetectedVisualIngredient[] {
  if (!Array.isArray(clusters) || clusters.length === 0) {
    return [];
  }

  const bestScores = new Map<string, number>();

  for (const cluster of clusters) {
    if (cluster.weight < 0.02) continue;

    // Score top prototypes closest to this color cluster
    const ranked = VISION_PROTOTYPES.map((proto) => {
      const dist = hsvDistance(cluster, proto);
      const similarity = Math.max(0, 1 - dist / (proto.tolerance * 1.6));
      return {
        ingredient: proto.ingredient,
        score: similarity * (0.6 + 0.4 * Math.min(1, cluster.weight * 3)),
      };
    })
      .filter((r) => r.score > 0.35)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    for (const match of ranked) {
      const prev = bestScores.get(match.ingredient) ?? 0;
      if (match.score > prev) {
        bestScores.set(match.ingredient, match.score);
      }
    }
  }

  return Array.from(bestScores.entries())
    .map(([ingredient, score]) => ({
      ingredient,
      confidence: Math.min(96, Math.max(40, Math.round(score * 100))),
    }))
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 6);
}
