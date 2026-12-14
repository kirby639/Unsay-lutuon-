import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Camera,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Lock,
  Search,
  User,
  X,
} from "lucide-react";
import { DishPhoto } from "./components/DishPhoto";
import { RecipeCard } from "./components/RecipeCard";
import { LANGS, t } from "./i18n";
import type {
  ChatMessage,
  CompanionSuggestion,
  DatasetStats,
  HistoryRow,
  Lang,
  Recipe,
  SavedRow,
  UserSession,
  WeightGoal,
} from "./types";
import {
  cleanList,
  extractHsvClustersFromImage,
  HERO_IMAGE_SRC,
  resolveDishImageKey,
} from "./utils/recipe";

const COMMON = [
  "itlog",
  "kamatis",
  "sibuyas",
  "bawang",
  "sardinas",
  "hotdog",
  "corned beef",
  "manok",
  "baboy",
  "isda",
  "kanin",
  "repolyo",
  "kangkong",
  "talong",
  "patatas",
  "tokwa",
  "pasta",
  "gatas",
  "luya",
  "sili",
];

const DIET_OPTIONS = [
  { key: "no_pork", api: "No pork" },
  { key: "halal", api: "Halal-friendly" },
  { key: "no_seafood", api: "No seafood" },
  { key: "pescatarian", api: "Pescatarian" },
  { key: "vegetarian", api: "Vegetarian" },
  { key: "vegan", api: "Vegan" },
  { key: "low_sodium", api: "Low-sodium" },
  { key: "low_carb", api: "Low-carb" },
] as const;

type DietKey = (typeof DIET_OPTIONS)[number]["key"];
const DIET_API_MAP: Record<DietKey, string> = {
  no_pork: "No pork",
  halal: "Halal-friendly",
  no_seafood: "No seafood",
  pescatarian: "Pescatarian",
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  low_sodium: "Low-sodium",
  low_carb: "Low-carb",
};

const QUICK_ALLERGENS = ["hipon", "peanut", "egg", "dairy", "soy", "gluten"] as const;

const PANTRY_PRESETS: {
  id: string;
  label: string;
  items: string[];
  minutes: number;
  diets: DietKey[];
}[] = [
  {
    id: "budget",
    label: "Pantry Rescue",
    items: ["sardinas", "itlog", "kamatis", "bawang"],
    minutes: 15,
    diets: [],
  },
  {
    id: "chicken",
    label: "Weeknight Chicken",
    items: ["manok", "patatas", "bawang", "sibuyas"],
    minutes: 45,
    diets: [],
  },
  {
    id: "gulay",
    label: "Plant-Based Gulay",
    items: ["tokwa", "kangkong", "talong", "bawang"],
    minutes: 30,
    diets: ["vegetarian"],
  },
  {
    id: "silog",
    label: "Silog Breakfast",
    items: ["kanin", "itlog", "hotdog", "bawang"],
    minutes: 15,
    diets: [],
  },
];

const EQUIP_KEYS = [
  "stove",
  "rice_cooker",
  "oven",
  "microwave",
  "air_fryer",
  "steamer",
] as const;

const REGION_KEYS = ["all", "luzon", "visayas", "mindanao"] as const;
const REGION_API: Record<(typeof REGION_KEYS)[number], string> = {
  all: "All",
  luzon: "Luzon",
  visayas: "Visayas",
  mindanao: "Mindanao",
};

type AppPage = "home" | "kitchen" | "archive" | "account";
type WorkspaceTab = "saved" | "history" | "account";
type ArchiveFilter = "all" | "quick" | "vegetarian" | "sabaw" | "ulam" | "visayas_mindanao";

export function App() {
  const [lang, setLang] = useState<Lang>("English");
  const [activePage, setActivePage] = useState<AppPage>("home");
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("account");
  const [toast, setToast] = useState<string | null>(null);

  // Server config & dataset
  const [dbEnabled, setDbEnabled] = useState(false);
  const [scanConfigured, setScanConfigured] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(2);
  const [computeRegion, setComputeRegion] = useState("asia-east1");
  const [stats, setStats] = useState<DatasetStats>({
    totalRecipes: 52,
    totalIngredientAliases: 167,
    regionsCount: 15,
    categories: ["Ulam", "Sabaw", "Gulay", "Almusal", "Merienda"],
    languages: ["English", "Tagalog", "Cebuano"],
  });
  const [catalog, setCatalog] = useState<Recipe[]>([]);
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>("all");
  const [archiveSearch, setArchiveSearch] = useState("");
  const [showAllArchive, setShowAllArchive] = useState(false);
  const lastAiRef = useRef<number>(0);

  // Kitchen workbench state
  const [scanOpen, setScanOpen] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanDetections, setScanDetections] = useState<
    { ingredient: string; confidence: number }[]
  >([]);
  const [scanConfirmed, setScanConfirmed] = useState<string[]>([]);
  const [scanMsg, setScanMsg] = useState<{
    type: "success" | "info" | "error";
    text: string;
  } | null>(null);

  const [picked, setPicked] = useState<string[]>(["manok", "bawang", "kamatis"]);
  const [extra, setExtra] = useState("");
  const [companions, setCompanions] = useState<CompanionSuggestion[]>([]);
  const [minutes, setMinutes] = useState(45);
  const [servings, setServings] = useState(2);
  const [selectedDiets, setSelectedDiets] = useState<DietKey[]>([]);
  const [weightKgInput, setWeightKgInput] = useState("");
  const [weightGoal, setWeightGoal] = useState<WeightGoal>("maintain");
  const [region, setRegion] = useState<(typeof REGION_KEYS)[number]>("all");
  const [allergiesRaw, setAllergiesRaw] = useState("");
  const [equipment, setEquipment] = useState<string[]>(["stove"]);

  // Kitchen results state
  const [generating, setGenerating] = useState(false);
  const [cookBanner, setCookBanner] = useState<{
    type: "warning" | "error";
    text: string;
  } | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [activeAllergies, setActiveAllergies] = useState<string[]>([]);
  const [chatByIdx, setChatByIdx] = useState<Record<number, ChatMessage[]>>({});

  // Account, saved recipes & history (strictly requires login)
  const [session, setSession] = useState<UserSession | null>(() => {
    try {
      const raw = sessionStorage.getItem("unsay_lutuon_auth_session_v1");
      return raw ? (JSON.parse(raw) as UserSession) : null;
    } catch {
      return null;
    }
  });
  const [pendingSaveRecipe, setPendingSaveRecipe] = useState<Recipe | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [savedRows, setSavedRows] = useState<SavedRow[]>([]);
  const [openSavedId, setOpenSavedId] = useState<string | null>(null);
  const [historyRows, setHistoryRows] = useState<HistoryRow[]>([]);
  const [openHistoryId, setOpenHistoryId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const navigateTo = useCallback((page: AppPage, tab?: WorkspaceTab) => {
    setActivePage(page);
    if (tab) {
      setWorkspaceTab(tab);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    try {
      if (session) {
        sessionStorage.setItem("unsay_lutuon_auth_session_v1", JSON.stringify(session));
      } else {
        sessionStorage.removeItem("unsay_lutuon_auth_session_v1");
      }
    } catch {
      // ignore storage errors
    }
  }, [session]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then(
        (data: {
          dbEnabled?: boolean;
          scanConfigured?: boolean;
          cooldownSeconds?: number;
          computeRegion?: string;
          datasetStats?: DatasetStats;
        }) => {
          setDbEnabled(Boolean(data.dbEnabled));
          setScanConfigured(Boolean(data.scanConfigured));
          if (typeof data.cooldownSeconds === "number") {
            setCooldownSeconds(data.cooldownSeconds);
          }
          if (data.computeRegion) {
            setComputeRegion(data.computeRegion);
          }
          if (data.datasetStats) {
            setStats(data.datasetStats);
          }
        }
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch(`/api/dataset?lang=${encodeURIComponent(lang)}`)
      .then((r) => r.json())
      .then((data: { recipes?: Recipe[]; stats?: DatasetStats }) => {
        if (data.recipes) setCatalog(data.recipes);
        if (data.stats) setStats(data.stats);
      })
      .catch(() => {});
  }, [lang]);

  // Fetch Association-Rule companion suggestions whenever ingredients change
  useEffect(() => {
    const items = cleanList([...picked, ...extra.split(",")]);
    if (items.length === 0) {
      setCompanions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      fetch("/api/recipes/companions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredients: items }),
      })
        .then((r) => r.json())
        .then((data: { suggestions?: CompanionSuggestion[] }) => {
          setCompanions(data.suggestions ?? []);
        })
        .catch(() => {});
    }, 150);
    return () => window.clearTimeout(timer);
  }, [picked, extra]);

  // Pre-seed kitchen results once so opening the Kitchen Engine shows live matches immediately
  useEffect(() => {
    fetch("/api/recipes/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ingredients: ["manok", "bawang", "kamatis"],
        minutes: 45,
        servings: 2,
        diet: "None",
        region: "All",
        allergies: [],
        equipment: ["stove"],
        lang: "English",
      }),
    })
      .then((r) => r.json())
      .then((data: { recipes?: Recipe[] }) => {
        if (data.recipes && data.recipes.length > 0) {
          setRecipes(data.recipes);
          setOpenIdx(0);
        }
      })
      .catch(() => {});
  }, []);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}): Promise<Response> => {
      if (!session) {
        return fetch(url, init);
      }
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${session.accessToken}`);
      const res = await fetch(url, { ...init, headers });
      if (res.status === 401 && session.refreshToken) {
        const refreshRes = await fetch("/api/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        });
        if (refreshRes.ok) {
          const refreshed = (await refreshRes.json()) as UserSession & { ok: boolean };
          if (refreshed.ok) {
            setSession({
              user: refreshed.user,
              accessToken: refreshed.accessToken,
              refreshToken: refreshed.refreshToken,
            });
            headers.set("Authorization", `Bearer ${refreshed.accessToken}`);
            return fetch(url, { ...init, headers });
          }
        }
      }
      return res;
    },
    [session]
  );

  const loadCloudSavedAndHistory = useCallback(async () => {
    if (!session) return;
    try {
      const [sRes, hRes] = await Promise.all([
        authFetch("/api/saved"),
        authFetch("/api/history"),
      ]);
      if (sRes.ok) {
        const sData = (await sRes.json()) as { rows?: SavedRow[] };
        if (sData.rows) setSavedRows(sData.rows);
      }
      if (hRes.ok) {
        const hData = (await hRes.json()) as { rows?: HistoryRow[] };
        if (hData.rows) setHistoryRows(hData.rows);
      }
    } catch {
      // ignore
    }
  }, [authFetch, session]);

  useEffect(() => {
    if (!session) return;
    loadCloudSavedAndHistory();
  }, [session, loadCloudSavedAndHistory]);

  // Complete a queued save automatically right after the user signs in
  useEffect(() => {
    if (!session || !pendingSaveRecipe) return;
    const recipeToSave = pendingSaveRecipe;
    setPendingSaveRecipe(null);
    authFetch("/api/saved", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipe: recipeToSave }),
    })
      .then((res) => res.json())
      .then((data: { status?: "ok" | "dup" | "error" }) => {
        const msgKey =
          data.status === "ok"
            ? "saved_ok"
            : data.status === "dup"
            ? "already"
            : "save_err";
        showToast(t(msgKey, lang));
        loadCloudSavedAndHistory();
      })
      .catch(() => {
        showToast(t("save_err", lang));
      });
  }, [session, pendingSaveRecipe, authFetch, lang, showToast, loadCloudSavedAndHistory]);

  const isThrottled = (): boolean => {
    const now = Date.now();
    if (now - lastAiRef.current < cooldownSeconds * 1000) {
      setCookBanner({ type: "warning", text: t("cooldown", lang) });
      return true;
    }
    lastAiRef.current = now;
    return false;
  };

  const togglePicked = (item: string) => {
    setPicked((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const toggleEquipment = (item: string) => {
    setEquipment((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const toggleDiet = (key: DietKey) => {
    setSelectedDiets((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const toggleQuickAllergen = (term: string) => {
    const current = cleanList(allergiesRaw.split(","));
    const exists = current.some((x) => x.toLowerCase() === term.toLowerCase());
    const next = exists
      ? current.filter((x) => x.toLowerCase() !== term.toLowerCase())
      : [...current, term];
    setAllergiesRaw(next.join(", "));
  };

  const parsedWeightKg = useMemo(() => {
    const num = Number(weightKgInput.trim());
    if (!weightKgInput.trim() || !Number.isFinite(num) || num < 25 || num > 250) {
      return null;
    }
    return Math.round(num);
  }, [weightKgInput]);

  const mealCalorieEstimate = useMemo(() => {
    if (parsedWeightKg === null) return null;
    const factor = weightGoal === "lose" ? 24 : weightGoal === "gain" ? 36 : 30;
    return Math.round((parsedWeightKg * factor) / 3);
  }, [parsedWeightKg, weightGoal]);

  const runMatchWithParams = async (
    items: string[],
    targetMinutes: number,
    targetServings: number,
    targetDiets: DietKey[],
    targetRegion: (typeof REGION_KEYS)[number],
    targetAllergies: string[],
    targetEquip: string[],
    targetLang: Lang,
    targetWeightKg: number | null,
    targetWeightGoal: WeightGoal
  ) => {
    setCookBanner(null);
    if (items.length === 0) {
      setCookBanner({ type: "warning", text: t("add_one", targetLang) });
      return;
    }

    const equipList =
      targetEquip.length > 0 ? targetEquip.map((e) => e.replace(/_/g, " ")) : ["stove"];
    const dietList = targetDiets.map((d) => DIET_API_MAP[d]);

    setGenerating(true);
    try {
      const res = await authFetch("/api/recipes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredients: items,
          minutes: targetMinutes,
          servings: targetServings,
          diet: dietList[0] ?? "None",
          diets: dietList,
          region: REGION_API[targetRegion],
          allergies: targetAllergies,
          equipment: equipList,
          lang: targetLang,
          weightKg: targetWeightKg,
          weightGoal: targetWeightGoal,
        }),
      });
      const data = (await res.json()) as { recipes?: Recipe[] };
      const nextRecipes = data.recipes ?? [];
      if (nextRecipes.length === 0) {
        setCookBanner({ type: "warning", text: t("no_safe", targetLang) });
        setRecipes([]);
        return;
      }
      setRecipes(nextRecipes);
      setChatByIdx({});
      setOpenIdx(0);
      setActiveAllergies(targetAllergies);
      if (session) {
        loadCloudSavedAndHistory();
      }
    } catch {
      setCookBanner({ type: "error", text: t("ai_busy_short", targetLang) });
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerate = async () => {
    const items = cleanList([...picked, ...extra.split(",")]);
    const allergies = cleanList(allergiesRaw.split(","));
    await runMatchWithParams(
      items,
      minutes,
      servings,
      selectedDiets,
      region,
      allergies,
      equipment,
      lang,
      parsedWeightKg,
      weightGoal
    );
  };

  const applyPreset = async (preset: (typeof PANTRY_PRESETS)[number]) => {
    setPicked(preset.items);
    setExtra("");
    setMinutes(preset.minutes);
    setSelectedDiets([...preset.diets]);
    const allergies = cleanList(allergiesRaw.split(","));
    await runMatchWithParams(
      preset.items,
      preset.minutes,
      servings,
      [...preset.diets],
      region,
      allergies,
      equipment,
      lang,
      parsedWeightKg,
      weightGoal
    );
  };

  const handleScan = async () => {
    if (!photoFile || scanning) return;
    setScanMsg(null);
    setScanDetections([]);
    setScanConfirmed([]);
    if (isThrottled()) return;

    setScanning(true);
    try {
      const hsvClusters = await extractHsvClustersFromImage(photoFile);
      const res = await fetch("/api/recipes/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hsvClusters }),
      });
      if (!res.ok) {
        setScanMsg({ type: "error", text: t("ai_busy_short", lang) });
        return;
      }
      const data = (await res.json()) as {
        ingredients?: string[];
        detections?: { ingredient: string; confidence: number }[];
      };
      const detections =
        data.detections && data.detections.length > 0
          ? data.detections
          : (data.ingredients ?? []).map((ingredient) => ({ ingredient, confidence: 50 }));
      if (detections.length > 0) {
        setScanDetections(detections);
        setScanConfirmed([]);
      } else {
        setScanMsg({ type: "info", text: t("scan_none", lang) });
      }
    } catch {
      setScanMsg({ type: "error", text: t("ai_busy_short", lang) });
    } finally {
      setScanning(false);
    }
  };

  const toggleScanConfirmed = (ingredient: string) => {
    setScanConfirmed((prev) =>
      prev.includes(ingredient)
        ? prev.filter((item) => item !== ingredient)
        : [...prev, ingredient]
    );
  };

  const handleConfirmScanSelections = () => {
    if (scanConfirmed.length === 0) return;
    const toPicked = scanConfirmed.filter((item) => COMMON.includes(item));
    const toExtra = scanConfirmed.filter((item) => !COMMON.includes(item));
    if (toPicked.length > 0) {
      setPicked((prev) => cleanList([...prev, ...toPicked]));
    }
    if (toExtra.length > 0) {
      setExtra((prev) => cleanList([...prev.split(","), ...toExtra]).join(", "));
    }
    setScanMsg({ type: "success", text: `${t("scan_added", lang)}${scanConfirmed.join(", ")}` });
    setScanDetections([]);
    setScanConfirmed([]);
  };

  const handleSaveRecipe = async (recipe: Recipe) => {
    if (!session) {
      setPendingSaveRecipe(recipe);
      setAuthMode("login");
      setAuthMsg({
        type: "success",
        text: `${t("login_needed", lang)} (${recipe.name})`,
      });
      showToast(t("login_needed", lang));
      navigateTo("account", "account");
      return;
    }

    try {
      const res = await authFetch("/api/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipe }),
      });
      const data = (await res.json()) as { status?: "ok" | "dup" | "error" };
      const msgKey =
        data.status === "ok"
          ? "saved_ok"
          : data.status === "dup"
          ? "already"
          : "save_err";
      showToast(t(msgKey, lang));
      if (data.status === "ok") {
        loadCloudSavedAndHistory();
      }
    } catch {
      showToast(t("save_err", lang));
    }
  };

  const handleDeleteSaved = async (rowId: string) => {
    if (!session) return;
    await authFetch(`/api/saved/${encodeURIComponent(rowId)}`, { method: "DELETE" });
    setSavedRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  const handleRefineRecipe = async (
    idx: number,
    recipe: Recipe,
    instruction: string
  ): Promise<string | null> => {
    try {
      const res = await fetch("/api/recipes/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipe,
          instruction,
          lang,
          allergies: activeAllergies,
        }),
      });
      const data = (await res.json()) as { recipe?: Recipe; code?: string };
      if (!res.ok) {
        if (data.code === "UNSAFE_RESULT") {
          return t("unsafe_change", lang);
        }
        return t("ai_busy_short", lang);
      }
      if (data.recipe) {
        setRecipes((prev) => prev.map((r, i) => (i === idx ? data.recipe! : r)));
        setOpenIdx(idx);
      }
      return null;
    } catch {
      return t("ai_busy_short", lang);
    }
  };

  const handleAskQuestion = async (
    idx: number,
    recipe: Recipe,
    question: string
  ): Promise<string | null> => {
    const history = chatByIdx[idx] ?? [];
    try {
      const res = await fetch("/api/recipes/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipe,
          history,
          question,
          lang,
        }),
      });
      if (!res.ok) {
        return t("ai_busy_short", lang);
      }
      const data = (await res.json()) as { answer?: string };
      if (data.answer) {
        setChatByIdx((prev) => ({
          ...prev,
          [idx]: [
            ...(prev[idx] ?? []),
            { role: "user", content: question },
            { role: "assistant", content: data.answer! },
          ],
        }));
        setOpenIdx(idx);
      }
      return null;
    } catch {
      return t("ai_busy_short", lang);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    setAuthMsg(null);
    setAuthLoading(true);
    try {
      if (authMode === "login") {
        const res = await fetch("/api/auth/signin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const data = (await res.json()) as UserSession & { ok: boolean; message?: string };
        if (!res.ok || !data.ok) {
          setAuthMsg({ type: "error", text: data.message || t("login_failed", lang) });
          return;
        }
        setSession({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        });
        setPassword("");
        setWorkspaceTab("saved");
        showToast("Welcome back!");
      } else {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const data = (await res.json()) as {
          status: "in" | "confirm" | "error";
          message?: string;
          user?: UserSession["user"];
          accessToken?: string;
          refreshToken?: string;
        };
        if (data.status === "in" && data.user && data.accessToken) {
          setSession({
            user: data.user,
            accessToken: data.accessToken,
            refreshToken: data.refreshToken ?? "",
          });
          setPassword("");
          setWorkspaceTab("saved");
          showToast("Account created!");
        } else if (data.status === "confirm") {
          setAuthMsg({ type: "success", text: t("signup_confirm", lang) });
        } else {
          setAuthMsg({ type: "error", text: data.message || t("signup_failed", lang) });
        }
      }
    } catch {
      setAuthMsg({
        type: "error",
        text: authMode === "login" ? t("login_failed", lang) : t("signup_failed", lang),
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = archiveSearch.trim().toLowerCase();
    const matched = catalog.filter((r) => {
      if (archiveFilter === "quick" && r.cooking_time_minutes > 15) return false;
      if (
        archiveFilter === "vegetarian" &&
        !["Gulay", "Almusal", "Merienda"].includes(r.category ?? "") &&
        !r.name.toLowerCase().includes("tofu") &&
        !r.name.toLowerCase().includes("tokwa") &&
        !r.name.toLowerCase().includes("talong")
      ) {
        return false;
      }
      if (archiveFilter === "sabaw" && r.category !== "Sabaw") return false;
      if (archiveFilter === "ulam" && r.category !== "Ulam") return false;
      if (
        archiveFilter === "visayas_mindanao" &&
        !/visaya|mindanao|bacolod|iloilo|cebu/i.test(r.region ?? "")
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = `${r.name} ${r.region ?? ""} ${r.description} ${r.ingredients
        .map((i) => i.name)
        .join(" ")}`.toLowerCase();
      return haystack.includes(q);
    });
    return [...matched].sort(
      (a, b) => Number(Boolean(resolveDishImageKey(b))) - Number(Boolean(resolveDishImageKey(a)))
    );
  }, [catalog, archiveFilter, archiveSearch]);

  const visibleCatalog = showAllArchive ? filteredCatalog : filteredCatalog.slice(0, 9);

  const featuredShowcase = useMemo(() => {
    const keys: NonNullable<Recipe["imageKey"]>[] = [
      "sinigang",
      "tortang_talong",
      "inasal",
    ];
    return keys
      .map((k) => catalog.find((r) => r.imageKey === k))
      .filter((r): r is Recipe => Boolean(r));
  }, [catalog]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1A1816] flex flex-col">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-[#1A1816] text-[#FAF9F6] px-4 py-2.5 text-sm shadow-md">
          {toast}
        </div>
      )}

      {/* TOP BAR CONTRACT: 3 zones separated by gap-8 */}
      <header className="border-b border-[#E5E2DA] bg-[#FAF9F6]/95 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-[1200px] mx-auto px-5 lg:px-10 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigateTo("home")}
            className="font-display text-xl font-bold tracking-tight text-[#1A1816] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Unsay Lutuon?
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C5852]">
            <button
              type="button"
              onClick={() => navigateTo("home")}
              className={`hover:text-[#1A1816] underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === "home" ? "text-[#1A1816] underline" : ""
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => navigateTo("kitchen")}
              className={`hover:text-[#1A1816] underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === "kitchen" ? "text-[#1A1816] underline" : ""
              }`}
            >
              Kitchen Engine
            </button>
            <button
              type="button"
              onClick={() => navigateTo("archive")}
              className={`hover:text-[#1A1816] underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === "archive" ? "text-[#1A1816] underline" : ""
              }`}
            >
              Dish Archive
            </button>
            <button
              type="button"
              onClick={() => navigateTo("account", "saved")}
              className={`hover:text-[#1A1816] underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === "account" && workspaceTab !== "account"
                  ? "text-[#1A1816] underline"
                  : ""
              }`}
            >
              Cookbook
            </button>
          </nav>

          <div className="shrink-0 flex items-center gap-3">
            {session ? (
              <button
                type="button"
                onClick={() => navigateTo("account", "saved")}
                className="px-4 py-2 rounded-lg bg-[#1A1816] hover:bg-[#332F2B] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                My Cookbook ({savedRows.length})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  navigateTo("account", "account");
                }}
                className="px-4 py-2 rounded-lg bg-[#B43E14] hover:bg-[#93310E] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {t("login", lang)} / {t("signup", lang)}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* PAGE 1: PERSUASIVE EDITORIAL FRONT PAGE (NO RECIPE ENGINE CLUTTER) */}
      {activePage === "home" && (
        <main className="flex-1">
          {/* HERO SPLIT */}
          <section className="border-b border-[#E5E2DA] bg-white">
            <div className="max-w-[1200px] mx-auto px-5 lg:px-10 py-12 lg:py-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <p className="text-xs font-medium text-[#B43E14]">
                      {t("hero_eyebrow", lang)}
                    </p>
                    <h1 className="font-display text-[clamp(2.25rem,4vw,3.6rem)] font-bold leading-[1.08] tracking-tight text-[#1A1816] [text-wrap:balance]">
                      {t("hero_title", lang)}
                    </h1>
                    <p className="text-[15px] sm:text-base text-[#5C5852] leading-relaxed max-w-[56ch]">
                      {t("hero_sub", lang)}
                    </p>
                  </div>

                  <div className="space-y-5 pt-2">
                    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F3F1EC] border border-[#E5E2DA]">
                      {LANGS.map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => setLang(l)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            lang === l
                              ? "bg-white text-[#1A1816] shadow-xs"
                              : "text-[#5C5852] hover:text-[#1A1816]"
                          }`}
                        >
                          {l}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={() => navigateTo("kitchen")}
                        className="inline-flex items-center gap-2 min-h-[48px] px-6 py-2.5 rounded-lg bg-[#B43E14] hover:bg-[#93310E] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>Open Recipe Engine</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode("signup");
                          navigateTo("account", "account");
                        }}
                        className="inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-[#1A1816] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Create Free Account
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="overflow-hidden rounded-xl border border-[#E5E2DA] aspect-[16/10] lg:aspect-auto lg:h-full min-h-[320px]">
                    <DishPhoto
                      src={HERO_IMAGE_SRC}
                      alt="Authentic Filipino home dining table with braised chicken adobo, steamed jasmine rice, sliced kamatis, and calamansi"
                      className="w-full h-full"
                    />
                  </div>
                </div>
              </div>

              {/* 4-COLUMN PROOF STRIP */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-10 mt-10 border-t border-[#E5E2DA]">
                <div>
                  <div className="font-mono-num text-2xl sm:text-3xl font-semibold text-[#1A1816]">
                    {stats.totalRecipes}
                  </div>
                  <p className="text-xs sm:text-sm text-[#5C5852] mt-1">
                    Verified regional dishes across Luzon, Visayas &amp; Mindanao
                  </p>
                </div>
                <div>
                  <div className="font-mono-num text-2xl sm:text-3xl font-semibold text-[#1A1816]">
                    {stats.totalIngredientAliases}
                  </div>
                  <p className="text-xs sm:text-sm text-[#5C5852] mt-1">
                    English, Tagalog &amp; Cebuano kitchen ingredient aliases
                  </p>
                </div>
                <div>
                  <div className="font-mono-num text-2xl sm:text-3xl font-semibold text-[#1A1816]">
                    1–12
                  </div>
                  <p className="text-xs sm:text-sm text-[#5C5852] mt-1">
                    Automatic serving scaling &amp; body-weight meal targets
                  </p>
                </div>
                <div>
                  <div className="font-mono-num text-2xl sm:text-3xl font-semibold text-[#B43E14]">
                    8 Diets
                  </div>
                  <p className="text-xs sm:text-sm text-[#5C5852] mt-1">
                    Halal, Low-sodium, Vegan, Pescatarian &amp; allergen safety
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* WHY FILIPINO HOME COOKS CHOOSE UNSAY LUTUON */}
          <section className="max-w-[1200px] mx-auto px-5 lg:px-10 py-14 lg:py-20 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium text-[#B43E14]">
                01. Built for Real Filipino Kitchens
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1816] [text-wrap:balance]">
                Stop scrolling generic blogs when dinner needs to be on the table in 30 minutes
              </h2>
              <p className="text-sm sm:text-[15px] text-[#5C5852] leading-relaxed">
                Every home cook asks the same question every afternoon—&ldquo;Unsay lutuon?&rdquo;
                Instead of random guesswork or Western recipes that require hard-to-find herbs, our
                engine matches authentic local ulam, sabaw, and gulay directly to what you already
                bought from the palengke or sari-sari store.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-2.5">
                <span className="font-mono-num text-xs font-semibold text-[#B43E14]">01</span>
                <h3 className="font-display text-lg font-bold text-[#1A1816]">
                  Turn Leftovers Into Real Meals
                </h3>
                <p className="text-sm text-[#5C5852] leading-relaxed">
                  Have two eggs, sardines, or leftover kanin? See exact dishes you can cook right
                  now with zero extra grocery run—or one suggested pantry pairing.
                </p>
              </div>

              <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-2.5">
                <span className="font-mono-num text-xs font-semibold text-[#B43E14]">02</span>
                <h3 className="font-display text-lg font-bold text-[#1A1816]">
                  Speaks Cebuano, Tagalog &amp; English
                </h3>
                <p className="text-sm text-[#5C5852] leading-relaxed">
                  Type <em>ahos</em>, <em>luy-a</em>, <em>batong</em>, <em>pasayan</em>, or{" "}
                  <em>garlic</em>—our 167-alias Filipino ingredient dictionary normalizes every term
                  automatically.
                </p>
              </div>

              <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-2.5">
                <span className="font-mono-num text-xs font-semibold text-[#B43E14]">03</span>
                <h3 className="font-display text-lg font-bold text-[#1A1816]">
                  Tailored to Your Weight &amp; Health
                </h3>
                <p className="text-sm text-[#5C5852] leading-relaxed">
                  Enter your body weight in kg and combine Halal-friendly, Low-sodium, Low-carb, or
                  Vegan filters for smart calorie and rice-portion guidance.
                </p>
              </div>

              <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-2.5">
                <span className="font-mono-num text-xs font-semibold text-[#B43E14]">04</span>
                <h3 className="font-display text-lg font-bold text-[#1A1816]">
                  Personal Cloud Cookbook
                </h3>
                <p className="text-sm text-[#5C5852] leading-relaxed">
                  Sign up free to bookmark trusted family recipes, revisit past ingredient matches,
                  and sync your personal cookbook securely across devices.
                </p>
              </div>
            </div>
          </section>

          {/* SIGNATURE DISH SHOWCASE */}
          <section className="border-y border-[#E5E2DA] bg-white">
            <div className="max-w-[1200px] mx-auto px-5 lg:px-10 py-14 lg:py-20 space-y-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="max-w-xl space-y-2">
                  <p className="text-xs font-medium text-[#B43E14]">
                    02. Regional Culinary Archive
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1816] [text-wrap:balance]">
                    Signature flavors from Luzon, Visayas, and Mindanao
                  </h2>
                  <p className="text-sm text-[#5C5852]">
                    Every recipe includes verified ingredient weights, rice-cooker and air-fryer
                    adaptations, food safety checks, and authentic regional substitutions.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigateTo("archive")}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#B43E14] hover:text-[#93310E] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Browse all {stats.totalRecipes} dishes</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {featuredShowcase.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {featuredShowcase.map((dish) => (
                    <button
                      key={dish.id ?? dish.name}
                      type="button"
                      onClick={() => {
                        setRecipes([dish]);
                        setOpenIdx(0);
                        navigateTo("kitchen");
                      }}
                      className="group text-left rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] overflow-hidden hover:border-[#B43E14]/50 transition-colors cursor-pointer flex flex-col"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden border-b border-[#E5E2DA]">
                        <DishPhoto
                          imageKey={resolveDishImageKey(dish)}
                          alt={dish.name}
                          category={dish.category}
                          region={dish.region}
                          flavorProfile={dish.flavor_profile}
                          className="w-full h-full group-hover:scale-[1.02] transition-transform duration-200"
                        />
                      </div>
                      <div className="p-4 space-y-1.5 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-xs text-[#5C5852] font-mono-num">
                            {dish.region} · {dish.cooking_time_minutes} min
                          </div>
                          <h3 className="font-display text-lg font-bold text-[#1A1816] mt-1">
                            {dish.name}
                          </h3>
                          <p className="text-xs text-[#5C5852] line-clamp-2 mt-1">
                            {dish.description}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#B43E14] pt-2 inline-flex items-center gap-1">
                          Preview in Kitchen Engine <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* NON-GENERATIVE AI ARCHITECTURE (CONTRAST BAND) */}
          <section className="bg-[#1A1816] text-[#FAF9F6]">
            <div className="max-w-[1200px] mx-auto px-5 lg:px-10 py-14 lg:py-20 space-y-10">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-medium text-[#E88D67]">03. Non-Generative AI Engine</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold [text-wrap:balance]">
                  Predictive machine learning models over verified culinary data—zero generative AI
                </h2>
                <p className="text-sm sm:text-[15px] text-[#C8C2B8] leading-relaxed">
                  Every recommendation, companion suggestion, photo scan, and cooking Q&amp;A
                  answer runs on classical deterministic machine learning hosted directly in this
                  Asia-Pacific Node.js server (
                  <span className="font-mono-num text-[#FAF9F6]">{computeRegion}</span>) over our
                  curated Filipino culinary dataset—zero external US generative LLM calls.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="rounded-xl border border-[#332F2B] bg-[#23201D] p-5 space-y-2">
                  <h3 className="font-semibold text-base text-white">
                    01. TF-IDF &amp; Cosine Vectorizer
                  </h3>
                  <p className="text-sm text-[#C8C2B8] leading-relaxed">
                    Converts {stats.totalIngredientAliases} tri-lingual ingredient aliases and dish
                    attributes into L2-normalized sparse vectors for exact cosine similarity
                    ranking.
                  </p>
                </div>

                <div className="rounded-xl border border-[#332F2B] bg-[#23201D] p-5 space-y-2">
                  <h3 className="font-semibold text-base text-white">
                    02. Association-Rule Predictor
                  </h3>
                  <p className="text-sm text-[#C8C2B8] leading-relaxed">
                    Computes pairwise support, confidence, and lift across all {stats.totalRecipes}{" "}
                    dishes to suggest high-compatibility companion ingredients as you pick.
                  </p>
                </div>

                <div className="rounded-xl border border-[#332F2B] bg-[#23201D] p-5 space-y-2">
                  <h3 className="font-semibold text-base text-white">
                    03. Naive Bayes Q&amp;A Classifier
                  </h3>
                  <p className="text-sm text-[#C8C2B8] leading-relaxed">
                    Classifies cooking questions across 8 culinary intents with Laplace smoothing
                    and answers strictly from verified recipe metadata and allergen rules.
                  </p>
                </div>

                <div className="rounded-xl border border-[#332F2B] bg-[#23201D] p-5 space-y-2">
                  <h3 className="font-semibold text-base text-white">
                    04. HSV KNN Vision Classifier
                  </h3>
                  <p className="text-sm text-[#C8C2B8] leading-relaxed">
                    Quantizes uploaded fridge photos into HSV color-space clusters and matches
                    nearest Filipino ingredient color prototypes without external LLM APIs.
                  </p>
                </div>
              </div>

              <div className="pt-8 border-t border-[#332F2B] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                    Verified Culinary &amp; Nutrition Sources
                  </h3>
                  <span className="text-xs text-[#C8C2B8]">
                    Every dish in our {stats.totalRecipes}-recipe archive cites its reference
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3.5 text-xs">
                  <a
                    href="https://www.fnri.dost.gov.ph/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-[#332F2B] bg-[#23201D] hover:border-[#E88D67]/60 p-3.5 space-y-1 transition-colors"
                  >
                    <div className="font-semibold text-[#FAF9F6] inline-flex items-center gap-1">
                      <span>DOST-FNRI PhilFCT</span>
                      <ExternalLink className="w-3 h-3 text-[#E88D67]" />
                    </div>
                    <p className="text-[#C8C2B8] leading-relaxed">
                      Philippine Food Composition Tables for dish kcal estimates &amp; Pinggang
                      Pinoy portions.
                    </p>
                  </a>
                  <a
                    href="https://panlasangpinoy.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-[#332F2B] bg-[#23201D] hover:border-[#E88D67]/60 p-3.5 space-y-1 transition-colors"
                  >
                    <div className="font-semibold text-[#FAF9F6] inline-flex items-center gap-1">
                      <span>Panlasang Pinoy</span>
                      <ExternalLink className="w-3 h-3 text-[#E88D67]" />
                    </div>
                    <p className="text-[#C8C2B8] leading-relaxed">
                      Standard home-style Filipino proportions, braises, soups, and noodle dishes.
                    </p>
                  </a>
                  <a
                    href="https://www.kawalingpinoy.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-[#332F2B] bg-[#23201D] hover:border-[#E88D67]/60 p-3.5 space-y-1 transition-colors"
                  >
                    <div className="font-semibold text-[#FAF9F6] inline-flex items-center gap-1">
                      <span>Kawaling Pinoy</span>
                      <ExternalLink className="w-3 h-3 text-[#E88D67]" />
                    </div>
                    <p className="text-[#C8C2B8] leading-relaxed">
                      Traditional kitchen ratios, vegetable sautés, tinola, paksiw, and tofu dishes.
                    </p>
                  </a>
                  <a
                    href="https://www.knorr.com/ph/recipes.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-[#332F2B] bg-[#23201D] hover:border-[#E88D67]/60 p-3.5 space-y-1 transition-colors"
                  >
                    <div className="font-semibold text-[#FAF9F6] inline-flex items-center gap-1">
                      <span>Knorr PH Archive</span>
                      <ExternalLink className="w-3 h-3 text-[#E88D67]" />
                    </div>
                    <p className="text-[#C8C2B8] leading-relaxed">
                      Tested Visayas &amp; Mindanao household ulam, law-uy, and sabaw standards.
                    </p>
                  </a>
                  <div className="rounded-lg border border-[#332F2B] bg-[#23201D] p-3.5 space-y-1">
                    <div className="font-semibold text-[#FAF9F6]">
                      Tikim &amp; Memories of Philippine Kitchens
                    </div>
                    <p className="text-[#C8C2B8] leading-relaxed">
                      Doreen G. Fernandez (1994) &amp; Amy Besa (2006) regional culinary literature.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* CONVERSION CALL-TO-ACTION BAND */}
          <section className="max-w-[1200px] mx-auto px-5 lg:px-10 py-14 lg:py-20">
            <div className="rounded-2xl border border-[#E5E2DA] bg-white p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-3">
                <p className="text-xs font-medium text-[#B43E14]">04. Ready to Cook Smarter?</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1816] [text-wrap:balance]">
                  Match your pantry right away, or sign up to build your personal cookbook
                </h2>
                <p className="text-sm sm:text-[15px] text-[#5C5852] leading-relaxed">
                  Launch the Kitchen Engine to test ingredient matching, dietary filtering, and
                  weight-based calorie scoring—and create a free account whenever you want to save
                  recipes and sync your cooking history.
                </p>
              </div>
              <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
                <button
                  type="button"
                  onClick={() => navigateTo("kitchen")}
                  className="inline-flex items-center gap-2 min-h-[48px] px-6 py-2.5 rounded-lg bg-[#B43E14] hover:bg-[#93310E] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Open Recipe Engine</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signup");
                    navigateTo("account", "account");
                  }}
                  className="inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-[#1A1816] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Bookmark className="w-4 h-4 text-[#B43E14]" />
                  <span>Sign Up to Save Recipes</span>
                </button>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* PAGE 2: DEDICATED INTERACTIVE KITCHEN ENGINE */}
      {activePage === "kitchen" && (
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 lg:px-10 py-10 lg:py-14">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium text-[#B43E14]">Interactive Kitchen Engine</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1816] [text-wrap:balance]">
                Match Filipino recipes to your pantry, health goals &amp; body weight
              </h1>
              <p className="text-sm sm:text-[15px] text-[#5C5852]">{t("tagline", lang)}</p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F3F1EC] border border-[#E5E2DA] self-start">
              {LANGS.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    lang === l
                      ? "bg-white text-[#1A1816] shadow-xs"
                      : "text-[#5C5852] hover:text-[#1A1816]"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          {/* 1-Click Presets */}
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <span className="text-xs font-medium text-[#5C5852] mr-1">Quick pantry presets:</span>
            {PANTRY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className="px-3 py-1.5 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#F3F1EC] text-xs font-medium text-[#1A1816] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT: WORKBENCH CONTROLS */}
            <div className="lg:col-span-5 rounded-xl border border-[#E5E2DA] bg-white p-5 sm:p-6 space-y-5">
              {/* Optional Fridge Scanner */}
              {scanConfigured && (
                <div className="border border-[#E5E2DA] rounded-lg bg-[#FAF9F6] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setScanOpen((v) => !v)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[#1A1816] hover:bg-[#F3F1EC] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Camera className="w-4 h-4 text-[#B43E14]" />
                      {t("scan_title", lang)}
                    </span>
                    {scanOpen ? (
                      <ChevronDown className="w-4 h-4 text-[#5C5852]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#5C5852]" />
                    )}
                  </button>
                  {scanOpen && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E5E2DA] space-y-2.5">
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/jpg"
                        aria-label={t("scan_upload", lang)}
                        onChange={(e) => {
                          setPhotoFile(e.target.files?.[0] ?? null);
                          setScanMsg(null);
                          setScanDetections([]);
                          setScanConfirmed([]);
                        }}
                        className="block w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-[#E5E2DA] file:bg-white file:text-xs file:font-medium hover:file:bg-[#F3F1EC] cursor-pointer"
                      />
                      {photoFile && (
                        <button
                          type="button"
                          onClick={handleScan}
                          disabled={scanning}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#F3F1EC] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {scanning ? t("spinner", lang) : t("scan_btn", lang)}
                        </button>
                      )}
                      {scanDetections.length > 0 && (
                        <div className="rounded-lg border border-[#E5E2DA] bg-white p-3 space-y-2.5">
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-[#1A1816]">
                              {t("scan_review_title", lang)}
                            </p>
                            <p className="text-[11px] text-[#5C5852]">
                              {t("scan_review_note", lang)}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {scanDetections.map((det) => {
                              const checked = scanConfirmed.includes(det.ingredient);
                              return (
                                <label
                                  key={det.ingredient}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer transition-colors ${
                                    checked
                                      ? "bg-[#1A1816] text-white border-[#1A1816]"
                                      : "bg-[#FAF9F6] text-[#1A1816] border-[#E5E2DA] hover:bg-[#F3F1EC]"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleScanConfirmed(det.ingredient)}
                                    className="accent-[#B43E14]"
                                  />
                                  <span>{det.ingredient}</span>
                                  <span
                                    className={`font-mono-num text-[11px] ${
                                      checked ? "text-[#F3F1EC]" : "text-[#5C5852]"
                                    }`}
                                  >
                                    {det.confidence}%
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={handleConfirmScanSelections}
                              disabled={scanConfirmed.length === 0}
                              className="min-h-[34px] px-3 py-1 rounded-md bg-[#B43E14] hover:bg-[#93310E] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              {t("scan_confirm_btn", lang)} ({scanConfirmed.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setScanDetections([]);
                                setScanConfirmed([]);
                              }}
                              className="min-h-[34px] px-3 py-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] hover:bg-[#F3F1EC] text-xs font-medium text-[#5C5852] transition-colors cursor-pointer"
                            >
                              {t("scan_clear_btn", lang)}
                            </button>
                          </div>
                        </div>
                      )}
                      {scanMsg && <p className="text-xs text-[#5C5852]">{scanMsg.text}</p>}
                    </div>
                  )}
                </div>
              )}

              {/* Ingredient Picker */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-semibold text-[#1A1816]">{t("pick", lang)}</label>
                  {picked.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPicked([])}
                      className="text-xs text-[#5C5852] hover:text-[#B43E14] cursor-pointer"
                    >
                      Clear ({picked.length})
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON.map((item) => {
                    const selected = picked.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => togglePicked(item)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                          selected
                            ? "bg-[#1A1816] text-white border-[#1A1816]"
                            : "bg-[#FAF9F6] text-[#1A1816] border-[#E5E2DA] hover:bg-[#F3F1EC]"
                        }`}
                      >
                        <span>{item}</span>
                        {selected && <X className="w-3 h-3" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Extra Ingredients */}
              <div>
                <label htmlFor="extra-ing" className="block text-sm font-semibold mb-1">
                  {t("other", lang)}
                </label>
                <input
                  id="extra-ing"
                  type="text"
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  placeholder="upo, tinapa, monggo, sitaw"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E14]/30"
                />
              </div>

              {/* Association-Rule Companion Predictor */}
              {companions.length > 0 && (
                <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 space-y-2">
                  <div className="text-xs font-semibold text-[#1A1816]">
                    Suggested Pantry Pairings (Association Rules)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {companions.map((c) => (
                      <button
                        key={c.ingredient}
                        type="button"
                        onClick={() => {
                          if (COMMON.includes(c.ingredient)) {
                            togglePicked(c.ingredient);
                          } else {
                            const merged = cleanList([...extra.split(","), c.ingredient]);
                            setExtra(merged.join(", "));
                          }
                        }}
                        className="px-2.5 py-1 rounded-md border border-[#E5E2DA] bg-white hover:bg-[#F3F1EC] text-xs font-medium text-[#1A1816] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        + {c.ingredient}{" "}
                        <span className="font-mono-num text-[#B43E14]">{c.confidence}%</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Time & Servings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">
                    {t("max_time", lang)}
                  </label>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#F3F1EC]">
                    {[15, 30, 45, 60].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setMinutes(val)}
                        className={`min-h-[34px] rounded-md text-xs font-mono-num font-medium transition-colors cursor-pointer ${
                          minutes === val
                            ? "bg-white text-[#1A1816] shadow-xs"
                            : "text-[#5C5852] hover:text-[#1A1816]"
                        }`}
                      >
                        {val}m
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="servings-input" className="block text-sm font-semibold mb-1.5">
                    {t("servings", lang)}
                  </label>
                  <input
                    id="servings-input"
                    type="number"
                    min={1}
                    max={12}
                    value={servings}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n)) {
                        setServings(Math.max(1, Math.min(12, Math.round(n))));
                      }
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E14]/30"
                  />
                </div>
              </div>

              {/* Multi-select Dietary Needs */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-semibold text-[#1A1816]">{t("diet", lang)}</label>
                  {selectedDiets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedDiets([])}
                      className="text-xs text-[#5C5852] hover:text-[#B43E14] cursor-pointer"
                    >
                      Clear ({selectedDiets.length})
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DIET_OPTIONS.map(({ key }) => {
                    const active = selectedDiets.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleDiet(key)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? "bg-[#1A1816] text-white border-[#1A1816]"
                            : "bg-[#FAF9F6] text-[#1A1816] border-[#E5E2DA] hover:bg-[#F3F1EC]"
                        }`}
                      >
                        {t(`diet_${key}`, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Body Weight & Nutrition Goal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="weight-input" className="block text-sm font-semibold mb-1.5">
                    {t("weight_label", lang)}
                  </label>
                  <input
                    id="weight-input"
                    type="number"
                    min={25}
                    max={250}
                    value={weightKgInput}
                    onChange={(e) => setWeightKgInput(e.target.value)}
                    placeholder="e.g. 62"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E14]/30"
                  />
                  {mealCalorieEstimate !== null && (
                    <p className="text-xs text-[#B43E14] font-mono-num mt-1">
                      Target: ~{mealCalorieEstimate} kcal / meal
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1.5">
                    {t("goal_label", lang)}
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F3F1EC]">
                    {(["lose", "maintain", "gain"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setWeightGoal(g)}
                        className={`min-h-[34px] px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          weightGoal === g
                            ? "bg-white text-[#1A1816] shadow-xs"
                            : "text-[#5C5852] hover:text-[#1A1816]"
                        }`}
                      >
                        {t(`goal_${g}`, lang)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Allergies & Quick Filipino Triggers */}
              <div className="space-y-2">
                <label htmlFor="allergies-input" className="block text-sm font-semibold">
                  {t("allergies", lang)}
                </label>
                <input
                  id="allergies-input"
                  type="text"
                  value={allergiesRaw}
                  onChange={(e) => setAllergiesRaw(e.target.value)}
                  placeholder="peanuts, hipon"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E14]/30"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ALLERGENS.map((term) => {
                    const active = cleanList(allergiesRaw.split(",")).some(
                      (a) => a.toLowerCase() === term
                    );
                    return (
                      <button
                        key={term}
                        type="button"
                        onClick={() => toggleQuickAllergen(term)}
                        className={`px-2 py-1 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? "bg-[#991B1B] text-white border-[#991B1B]"
                            : "bg-white text-[#5C5852] border-[#E5E2DA] hover:text-[#1A1816]"
                        }`}
                      >
                        {active ? `No ${term}` : `+ ${term}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Philippine Region Preference */}
              <div>
                <label className="block text-sm font-semibold mb-1.5">
                  {t("region_label", lang)}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-lg bg-[#F3F1EC]">
                  {REGION_KEYS.map((rk) => (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => setRegion(rk)}
                      className={`min-h-[34px] px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        region === rk
                          ? "bg-white text-[#1A1816] shadow-xs"
                          : "text-[#5C5852] hover:text-[#1A1816]"
                      }`}
                    >
                      {t(`region_${rk}`, lang)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Equipment */}
              <div>
                <label className="block text-sm font-semibold mb-2">{t("equipment", lang)}</label>
                <div className="flex flex-wrap gap-1.5">
                  {EQUIP_KEYS.map((k) => {
                    const selected = equipment.includes(k);
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => toggleEquipment(k)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          selected
                            ? "bg-[#1A1816] text-white border-[#1A1816]"
                            : "bg-[#FAF9F6] text-[#1A1816] border-[#E5E2DA] hover:bg-[#F3F1EC]"
                        }`}
                      >
                        {t(`eq_${k}`, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs text-[#5C5852] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{t("privacy", lang)}</span>
              </p>

              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-lg bg-[#B43E14] hover:bg-[#93310E] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {generating ? t("spinner", lang) : t("generate", lang)}
              </button>
            </div>

            {/* RIGHT: DETERMINISTIC MATCH RESULTS */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-baseline justify-between border-b border-[#E5E2DA] pb-3">
                <h2 className="font-display text-xl font-bold text-[#1A1816]">
                  {t("suggestions", lang)}
                </h2>
                <span className="font-mono-num text-xs text-[#5C5852]">
                  {recipes.length} {recipes.length === 1 ? "dish" : "dishes"} ranked
                </span>
              </div>

              {cookBanner && (
                <div
                  className={`rounded-lg px-4 py-3 text-sm border ${
                    cookBanner.type === "error"
                      ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                      : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
                  }`}
                >
                  {cookBanner.text}
                </div>
              )}

              {recipes.length === 0 ? (
                <div className="rounded-xl border border-[#E5E2DA] bg-white p-8 text-center text-sm text-[#5C5852]">
                  Select ingredients on the left and click <strong>{t("generate", lang)}</strong> to
                  see ranked Filipino dishes.
                </div>
              ) : (
                <div className="space-y-3">
                  {recipes.map((r, i) => (
                    <RecipeCard
                      key={`${r.id ?? r.name}-${i}`}
                      recipe={r}
                      lang={lang}
                      expanded={openIdx === i}
                      onToggle={() => setOpenIdx(openIdx === i ? null : i)}
                      isLoggedIn={Boolean(session)}
                      onSave={handleSaveRecipe}
                      onRefine={(inst) => handleRefineRecipe(i, r, inst)}
                      chatHistory={chatByIdx[i] ?? []}
                      onAsk={(q) => handleAskQuestion(i, r, q)}
                    />
                  ))}
                  <p className="text-xs text-[#5C5852] pt-1">{t("disclaimer", lang)}</p>
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      {/* PAGE 3: FULL CURATED FILIPINO DISH ARCHIVE */}
      {activePage === "archive" && (
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 lg:px-10 py-10 lg:py-14 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-xl space-y-2">
              <p className="text-xs font-medium text-[#B43E14]">Curated Culinary Dataset</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1816] [text-wrap:balance]">
                Explore all {stats.totalRecipes} regional Filipino recipes
              </h1>
              <p className="text-sm text-[#5C5852]">
                Click any dish to open its scaled recipe, safety notes, and equipment adaptations in
                the Kitchen Engine.
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[#5C5852] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={archiveSearch}
                onChange={(e) => setArchiveSearch(e.target.value)}
                placeholder="Search dish or ingredient..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-[#E5E2DA] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E14]/30"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F3F1EC] w-fit">
            {(
              [
                ["all", "All Dishes"],
                ["visayas_mindanao", "Visayas & Mindanao"],
                ["quick", "15-Min Quick"],
                ["ulam", "Ulam & Braises"],
                ["sabaw", "Soups & Sabaw"],
                ["vegetarian", "Gulay & Plant-Based"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setArchiveFilter(key);
                  setShowAllArchive(false);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  archiveFilter === key
                    ? "bg-white text-[#1A1816] shadow-xs"
                    : "text-[#5C5852] hover:text-[#1A1816]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleCatalog.map((dish) => (
              <button
                key={dish.id ?? dish.name}
                type="button"
                onClick={() => {
                  setRecipes([dish]);
                  setOpenIdx(0);
                  navigateTo("kitchen");
                }}
                className="group text-left rounded-xl border border-[#E5E2DA] bg-white hover:border-[#B43E14]/50 overflow-hidden transition-colors cursor-pointer flex flex-col justify-between"
              >
                <div className="w-full">
                  <div className="aspect-[16/10] w-full overflow-hidden border-b border-[#E5E2DA]">
                    <DishPhoto
                      imageKey={resolveDishImageKey(dish)}
                      alt={dish.name}
                      category={dish.category}
                      region={dish.region}
                      flavorProfile={dish.flavor_profile}
                      className="w-full h-full group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  </div>
                  <div className="p-4 pb-3 space-y-1">
                    <div className="text-xs text-[#5C5852]">
                      {dish.region} · {dish.category} ·{" "}
                      <span className="font-mono-num">{dish.cooking_time_minutes} min</span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[#1A1816]">{dish.name}</h3>
                    <p className="text-xs text-[#5C5852] line-clamp-2 leading-relaxed">
                      {dish.description}
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 space-y-1.5 pt-2 border-t border-[#E5E2DA] text-xs text-[#5C5852]">
                  <div className="truncate">
                    {(dish.ingredients.some((i) => i.canonical !== "pantry")
                      ? [
                          ...dish.ingredients.filter((i) => i.canonical !== "pantry"),
                          ...dish.ingredients.filter((i) => i.canonical === "pantry"),
                        ]
                      : dish.ingredients
                    )
                      .slice(0, 4)
                      .map((i) => i.name.split(" (")[0])
                      .join(" · ")}
                  </div>
                  {dish.source_name && (
                    <div className="truncate text-[11px] text-[#7A746C]">
                      {t("source_label", lang)}: {dish.source_name}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>

          {filteredCatalog.length > 9 && (
            <div>
              <button
                type="button"
                onClick={() => setShowAllArchive((v) => !v)}
                className="px-4 py-2 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#F3F1EC] text-xs font-semibold text-[#1A1816] transition-colors cursor-pointer"
              >
                {showAllArchive
                  ? "Show fewer dishes"
                  : `View all ${filteredCatalog.length} matching dishes`}
              </button>
            </div>
          )}
        </main>
      )}

      {/* PAGE 4: ACCOUNT, COOKBOOK & CLOUD HISTORY (LOGIN REQUIRED TO SAVE) */}
      {activePage === "account" && (
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-5 lg:px-10 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#B43E14]">Personal Cookbook</p>
                <h1 className="font-display text-2xl font-bold text-[#1A1816] [text-wrap:balance]">
                  Your saved recipes &amp; pantry history
                </h1>
                <p className="text-sm text-[#5C5852] leading-relaxed">
                  Sign in or create a free account to bookmark recipes, keep your pantry history,
                  and sync your cookbook across sessions.
                </p>
              </div>

              {/* Refined Icon-Led Navigation Card */}
              <div className="rounded-xl border border-[#E5E2DA] bg-white divide-y divide-[#F3F1EC] overflow-hidden">
                {(
                  [
                    {
                      key: "saved" as const,
                      title: t("tab_saved", lang),
                      subtitle: "Bookmarked family dishes",
                      count: session ? savedRows.length : null,
                      Icon: Bookmark,
                    },
                    {
                      key: "history" as const,
                      title: t("tab_history", lang),
                      subtitle: "Recent ingredient searches",
                      count: session ? historyRows.length : null,
                      Icon: Clock,
                    },
                    {
                      key: "account" as const,
                      title: t("tab_account", lang),
                      subtitle: session ? session.user.email : "Sign in or create account",
                      count: null,
                      Icon: User,
                    },
                  ] as const
                ).map(({ key, title, subtitle, count, Icon }) => {
                  const active = workspaceTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setWorkspaceTab(key)}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        active ? "bg-[#FAF9F6]" : "bg-white hover:bg-[#FAF9F6]/60"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            active
                              ? "bg-[#B43E14] text-white"
                              : "bg-[#F3F1EC] text-[#5C5852]"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-semibold truncate ${
                              active ? "text-[#B43E14]" : "text-[#1A1816]"
                            }`}
                          >
                            {title}
                          </div>
                          <div className="text-xs text-[#5C5852] truncate">{subtitle}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {count !== null && (
                          <span className="font-mono-num text-xs font-semibold text-[#5C5852]">
                            {count}
                          </span>
                        )}
                        <ChevronRight
                          className={`w-4 h-4 ${
                            active ? "text-[#B43E14]" : "text-[#A8A298]"
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-8 rounded-xl border border-[#E5E2DA] bg-white p-5 sm:p-6">
              {workspaceTab === "saved" && (
                <div className="space-y-3">
                  <div className="border-b border-[#E5E2DA] pb-3">
                    <h2 className="font-display text-lg font-bold">{t("tab_saved", lang)}</h2>
                  </div>
                  {!session ? (
                    <div className="py-6 space-y-3">
                      <p className="text-sm text-[#5C5852] flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#B43E14] shrink-0" />
                        <span>{t("login_needed", lang)}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab("account")}
                        className="min-h-[42px] px-4 py-2 rounded-lg bg-[#B43E14] hover:bg-[#93310E] text-white text-sm font-semibold transition-colors cursor-pointer"
                      >
                        {t("login", lang)} / {t("signup", lang)}
                      </button>
                    </div>
                  ) : savedRows.length === 0 ? (
                    <p className="text-sm text-[#5C5852] py-4">{t("no_saved", lang)}</p>
                  ) : (
                    savedRows.map((row) => (
                      <RecipeCard
                        key={row.id}
                        recipe={row.recipe}
                        lang={lang}
                        expanded={openSavedId === row.id}
                        onToggle={() => setOpenSavedId(openSavedId === row.id ? null : row.id)}
                        isLoggedIn={true}
                        onRemove={() => handleDeleteSaved(row.id)}
                      />
                    ))
                  )}
                </div>
              )}

              {workspaceTab === "history" && (
                <div className="space-y-3">
                  <div className="border-b border-[#E5E2DA] pb-3">
                    <h2 className="font-display text-lg font-bold">{t("tab_history", lang)}</h2>
                  </div>
                  {!session ? (
                    <div className="py-6 space-y-3">
                      <p className="text-sm text-[#5C5852] flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#B43E14] shrink-0" />
                        <span>{t("login_needed", lang)}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab("account")}
                        className="min-h-[42px] px-4 py-2 rounded-lg bg-[#B43E14] hover:bg-[#93310E] text-white text-sm font-semibold transition-colors cursor-pointer"
                      >
                        {t("login", lang)} / {t("signup", lang)}
                      </button>
                    </div>
                  ) : historyRows.length === 0 ? (
                    <p className="text-sm text-[#5C5852] py-4">{t("no_history", lang)}</p>
                  ) : (
                    historyRows.map((row) => {
                      const isOpen = openHistoryId === row.id;
                      return (
                        <div
                          key={row.id}
                          className="border border-[#E5E2DA] rounded-xl bg-[#FAF9F6] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => setOpenHistoryId(isOpen ? null : row.id)}
                            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left font-medium hover:bg-[#F3F1EC] cursor-pointer"
                          >
                            <span className="text-sm">
                              {row.ingredients} ·{" "}
                              <span className="font-mono-num text-xs text-[#5C5852]">
                                {row.created_at.slice(0, 10)}
                              </span>
                            </span>
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 shrink-0 text-[#5C5852]" />
                            ) : (
                              <ChevronRight className="w-4 h-4 shrink-0 text-[#5C5852]" />
                            )}
                          </button>
                          {isOpen && (
                            <div className="px-4 pb-4 pt-2 border-t border-[#E5E2DA] space-y-3 bg-white">
                              <ul className="list-disc pl-5 text-sm space-y-1 text-[#5C5852]">
                                {row.recipes.map((r, idx) => (
                                  <li key={idx}>{r.name}</li>
                                ))}
                              </ul>
                              <button
                                type="button"
                                onClick={() => {
                                  setRecipes(row.recipes);
                                  setChatByIdx({});
                                  setOpenIdx(0);
                                  navigateTo("kitchen");
                                  showToast(t("loaded", lang));
                                }}
                                className="min-h-[40px] px-4 py-2 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#FAF9F6] text-xs font-semibold transition-colors cursor-pointer"
                              >
                                {t("open", lang)}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {workspaceTab === "account" && (
                <div className="space-y-5">
                  <div className="border-b border-[#E5E2DA] pb-3 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-bold">{t("tab_account", lang)}</h2>
                    {!session && (
                      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F3F1EC]">
                        {(["login", "signup"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setAuthMode(m);
                              setAuthMsg(null);
                            }}
                            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                              authMode === m
                                ? "bg-white text-[#1A1816] shadow-xs"
                                : "text-[#5C5852] hover:text-[#1A1816]"
                            }`}
                          >
                            {t(m, lang)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {!dbEnabled ? (
                    <p className="text-sm text-[#5C5852]">{t("no_db", lang)}</p>
                  ) : session ? (
                    <div className="space-y-4">
                      <p className="text-sm">
                        {t("logged_as", lang)} <strong>{session.user.email}</strong>
                      </p>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => navigateTo("kitchen")}
                          className="min-h-[42px] px-4 py-2 rounded-lg bg-[#B43E14] hover:bg-[#93310E] text-white text-sm font-semibold transition-colors cursor-pointer"
                        >
                          Open Kitchen Engine
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSession(null);
                            setSavedRows([]);
                            setHistoryRows([]);
                            setPendingSaveRecipe(null);
                          }}
                          className="min-h-[42px] px-4 py-2 rounded-lg border border-[#E5E2DA] bg-white hover:bg-[#FAF9F6] text-sm font-medium transition-colors cursor-pointer"
                        >
                          {t("logout", lang)}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <form onSubmit={handleAuthSubmit} className="space-y-3 max-w-md">
                        <div>
                          <label htmlFor="auth-email" className="block text-sm font-medium mb-1">
                            {t("email", lang)}
                          </label>
                          <input
                            id="auth-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full min-h-[42px] px-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E14]/30"
                          />
                        </div>
                        <div>
                          <label htmlFor="auth-password" className="block text-sm font-medium mb-1">
                            {t("password", lang)}
                          </label>
                          <input
                            id="auth-password"
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full min-h-[42px] px-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E14]/30"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="min-h-[42px] px-5 py-2 rounded-lg bg-[#B43E14] hover:bg-[#93310E] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {t(authMode, lang)}
                        </button>
                      </form>

                      {authMsg && (
                        <div
                          className={`rounded-lg px-4 py-3 text-sm border ${
                            authMsg.type === "success"
                              ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
                              : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                          }`}
                        >
                          {authMsg.text}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      {/* QUIET EDITORIAL FOOTER */}
      <footer className="border-t border-[#E5E2DA] bg-white mt-auto">
        <div className="max-w-[1200px] mx-auto px-5 lg:px-10 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#5C5852]">
          <div className="font-display text-base font-bold text-[#1A1816]">Unsay Lutuon?</div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => navigateTo("home")}
              className="hover:text-[#1A1816] cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => navigateTo("kitchen")}
              className="hover:text-[#1A1816] cursor-pointer"
            >
              Kitchen Engine
            </button>
            <button
              type="button"
              onClick={() => navigateTo("archive")}
              className="hover:text-[#1A1816] cursor-pointer"
            >
              Dish Archive
            </button>
            <button
              type="button"
              onClick={() => navigateTo("account", "saved")}
              className="hover:text-[#1A1816] cursor-pointer"
            >
              Cookbook
            </button>
          </div>
          <div>English · Tagalog · Cebuano</div>
        </div>
      </footer>
    </div>
  );
}

export default App;
