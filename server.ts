import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";
import express from "express";
import {
  answerQuestionWithClassifier,
  getCatalogRecipes,
  getDatasetStats,
  matchRecipesWithML,
  recommendCompanionIngredients,
  refineRecipeDeterministic,
} from "./server/ml/engine.ts";
import { classifyIngredientsFromHsv, type HsvSample } from "./server/ml/vision.ts";
import { filterAllergens, UnsafeResultError } from "./server/safety.ts";
import {
  addHistoryForUser,
  cacheGet,
  cachePut,
  deleteSavedForUser,
  isAccountSystemEnabled,
  listHistoryForUser,
  listSavedForUser,
  refreshUserSession,
  saveRecipeForUser,
  signInUser,
  signUpUser,
} from "./server/supabase.ts";
import type { ChatMessage, GenerateOptions, Recipe } from "./server/types.ts";

if (process.argv.includes("--prod") && !process.env.NODE_ENV) {
  process.env.NODE_ENV = "production";
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({ error: "Invalid JSON request body." });
      return;
    }
    next(err);
  }
);

function getJsonBody(req: express.Request): Record<string, unknown> {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  return {};
}

function computeCacheKey(opts: GenerateOptions): string {
  const normalized = {
    algoVersion: "ml-v8",
    diet: opts.diet,
    diets: [...(opts.diets ?? [])].sort(),
    lang: opts.lang,
    region: opts.region ?? "All",
    weightKg: opts.weightKg ?? null,
    weightGoal: opts.weightGoal ?? "maintain",
    minutes: opts.minutes,
    servings: opts.servings,
    ingredients: [...opts.ingredients].sort(),
    allergies: [...opts.allergies].sort(),
    equipment: [...opts.equipment].sort(),
  };
  const keys = Object.keys(normalized).sort() as (keyof typeof normalized)[];
  const sortedObj: Record<string, unknown> = {};
  for (const k of keys) {
    sortedObj[k] = normalized[k];
  }
  return crypto.createHash("sha256").update(JSON.stringify(sortedObj)).digest("hex");
}

function getBearerToken(req: express.Request): string {
  const auth = req.headers.authorization ?? "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

app.get("/api/config", (_req, res) => {
  const cooldownSeconds = Number(process.env.AI_COOLDOWN_SECONDS ?? 1);
  res.json({
    dbEnabled: isAccountSystemEnabled(),
    cooldownSeconds: Number.isFinite(cooldownSeconds) ? cooldownSeconds : 1,
    scanConfigured: true,
    computeRegion:
      process.env.CLOUD_RUN_REGION ||
      process.env.GOOGLE_CLOUD_REGION ||
      process.env.RENDER_REGION ||
      "asia-east1",
    datasetStats: getDatasetStats(),
  });
});

app.get("/api/dataset", (req, res) => {
  const lang = typeof req.query.lang === "string" ? req.query.lang : "English";
  res.json({
    stats: getDatasetStats(),
    recipes: getCatalogRecipes(lang),
  });
});

app.post("/api/recipes/companions", (req, res) => {
  const { ingredients } = getJsonBody(req) as { ingredients?: unknown };
  if (!Array.isArray(ingredients)) {
    res.status(400).json({ error: "An ingredients array is required." });
    return;
  }
  const suggestions = recommendCompanionIngredients(
    ingredients.map((item) => String(item)),
    5
  );
  res.json({ suggestions });
});

app.post("/api/recipes/generate", async (req, res) => {
  const body = getJsonBody(req) as Partial<GenerateOptions>;
  const rawWeight = body.weightKg as unknown;
  const parsedWeight =
    typeof rawWeight === "number"
      ? rawWeight
      : typeof rawWeight === "string" && rawWeight.trim() !== ""
      ? Number(rawWeight)
      : null;
  const weightGoal =
    body.weightGoal === "lose" || body.weightGoal === "gain" ? body.weightGoal : "maintain";

  const opts: GenerateOptions = {
    ingredients: Array.isArray(body.ingredients) ? body.ingredients.map(String) : [],
    minutes: Number(body.minutes ?? 30),
    servings: Number(body.servings ?? 2),
    diet: String(body.diet ?? "None"),
    diets: Array.isArray(body.diets) ? body.diets.map(String) : undefined,
    allergies: Array.isArray(body.allergies) ? body.allergies.map(String) : [],
    equipment:
      Array.isArray(body.equipment) && body.equipment.length > 0
        ? body.equipment.map(String)
        : ["stove"],
    lang: String(body.lang ?? "English"),
    region: body.region ? String(body.region) : "All",
    weightKg: parsedWeight !== null && Number.isFinite(parsedWeight) ? parsedWeight : null,
    weightGoal,
  };

  if (opts.ingredients.length === 0) {
    res.status(400).json({ error: "At least one ingredient is required." });
    return;
  }

  const key = computeCacheKey(opts);
  const token = getBearerToken(req);

  const cached = await cacheGet(key);
  if (cached !== null) {
    const safeCached = filterAllergens(cached, opts.allergies);
    if (safeCached.length === cached.length) {
      if (token && safeCached.length > 0) {
        await addHistoryForUser(token, opts.ingredients.join(", "), safeCached);
      }
      res.json({ recipes: safeCached, cached: true });
      return;
    }
  }

  const recipes = filterAllergens(matchRecipesWithML(opts), opts.allergies);
  if (recipes.length > 0) {
    await cachePut(key, recipes);
    if (token) {
      await addHistoryForUser(token, opts.ingredients.join(", "), recipes);
    }
  }
  res.json({ recipes, cached: false });
});

app.post("/api/recipes/refine", (req, res) => {
  const { recipe, instruction, lang, allergies } = getJsonBody(req) as {
    recipe?: Recipe;
    instruction?: unknown;
    lang?: string;
    allergies?: unknown;
  };

  if (!recipe || typeof recipe !== "object" || typeof instruction !== "string" || !instruction.trim()) {
    res.status(400).json({ error: "Recipe and instruction are required." });
    return;
  }

  try {
    const updated = refineRecipeDeterministic(
      recipe,
      instruction.trim().slice(0, 200),
      typeof lang === "string" ? lang : "English",
      Array.isArray(allergies) ? allergies.map(String) : []
    );
    res.json({ recipe: updated });
  } catch (err) {
    if (err instanceof UnsafeResultError) {
      res.status(422).json({ code: "UNSAFE_RESULT", error: err.message });
      return;
    }
    res.status(500).json({ error: "Unexpected error refining recipe." });
  }
});

app.post("/api/recipes/ask", (req, res) => {
  const { recipe, history, question, lang } = getJsonBody(req) as {
    recipe?: Recipe;
    history?: ChatMessage[];
    question?: unknown;
    lang?: string;
  };

  if (!recipe || typeof recipe !== "object" || typeof question !== "string" || !question.trim()) {
    res.status(400).json({ error: "Recipe and question are required." });
    return;
  }

  const result = answerQuestionWithClassifier(
    recipe,
    Array.isArray(history) ? history : [],
    question.trim().slice(0, 300),
    typeof lang === "string" ? lang : "English"
  );
  res.json(result);
});

app.post("/api/recipes/scan", (req, res) => {
  const { hsvClusters } = getJsonBody(req) as {
    hsvClusters?: HsvSample[];
  };

  if (!Array.isArray(hsvClusters)) {
    res.status(400).json({ error: "HSV color feature clusters are required." });
    return;
  }

  const detections = classifyIngredientsFromHsv(hsvClusters);
  res.json({
    ingredients: detections.map((d) => d.ingredient),
    detections,
  });
});

// Auth routes (Supabase HTTP)
app.post("/api/auth/signin", async (req, res) => {
  const { email, password } = getJsonBody(req) as { email?: unknown; password?: unknown };
  if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
    res.status(400).json({ ok: false, message: "Email and password are required." });
    return;
  }
  const result = await signInUser(email.trim(), password);
  if (!result.ok) {
    res.status(401).json({ ok: false, message: result.message });
    return;
  }
  res.json(result);
});

app.post("/api/auth/signup", async (req, res) => {
  const { email, password } = getJsonBody(req) as { email?: unknown; password?: unknown };
  if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
    res.status(400).json({ status: "error", message: "Email and password are required." });
    return;
  }
  const result = await signUpUser(email.trim(), password);
  res.json(result);
});

app.post("/api/auth/refresh", async (req, res) => {
  const { refreshToken } = getJsonBody(req) as { refreshToken?: unknown };
  if (typeof refreshToken !== "string" || !refreshToken.trim()) {
    res.status(400).json({ ok: false, message: "Refresh token is required." });
    return;
  }
  const result = await refreshUserSession(refreshToken);
  if (!result) {
    res.status(401).json({ ok: false });
    return;
  }
  res.json({ ok: true, ...result });
});

// Saved recipes routes
app.get("/api/saved", async (req, res) => {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ rows: [] });
    return;
  }
  const rows = await listSavedForUser(token);
  res.json({ rows });
});

app.post("/api/saved", async (req, res) => {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ status: "error" });
    return;
  }
  const { recipe } = getJsonBody(req) as { recipe?: Recipe };
  if (!recipe || typeof recipe !== "object") {
    res.status(400).json({ status: "error" });
    return;
  }
  const status = await saveRecipeForUser(token, recipe);
  res.json({ status });
});

app.delete("/api/saved/:id", async (req, res) => {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false });
    return;
  }
  const ok = await deleteSavedForUser(token, req.params.id);
  res.json({ ok });
});

// History routes
app.get("/api/history", async (req, res) => {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ rows: [] });
    return;
  }
  const rows = await listHistoryForUser(token);
  res.json({ rows });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production" || process.argv.includes("--prod");
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(
      `Unsay Lutuon? non-generative ML server (${isProd ? "production" : "development"}) listening on http://0.0.0.0:${port}`
    );
  });
}

startServer();
