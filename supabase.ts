import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Recipe } from "./types.ts";

// In-memory cache fallback for fast recipe lookups
const memoryRecipeCache = new Map<string, Recipe[]>();

interface LocalUserRecord {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

interface LocalSavedRecord {
  id: string;
  user_id: string;
  name: string;
  recipe: Recipe;
  created_at: string;
}

interface LocalHistoryRecord {
  id: string;
  user_id: string;
  ingredients: string;
  recipes: Recipe[];
  created_at: string;
}

interface LocalStoreData {
  secret: string;
  users: LocalUserRecord[];
  saved: LocalSavedRecord[];
  history: LocalHistoryRecord[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "cookbook-db.json");

function isValidHttpUrl(raw?: string): boolean {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return false;
  if (/your-|placeholder|example\.com/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSupabaseEnabled(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_KEY?.trim();
  if (!isValidHttpUrl(url)) return false;
  if (!key || key.length < 20 || /your-|placeholder/i.test(key)) return false;
  return true;
}

export function isAccountSystemEnabled(): boolean {
  return true;
}

function readLocalStore(): LocalStoreData {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
      if (parsed && typeof parsed.secret === "string") {
        return {
          secret: parsed.secret,
          users: Array.isArray(parsed.users) ? parsed.users : [],
          saved: Array.isArray(parsed.saved) ? parsed.saved : [],
          history: Array.isArray(parsed.history) ? parsed.history : [],
        };
      }
    }
  } catch {
    // Re-initialize below if file is missing or unreadable
  }
  const initial: LocalStoreData = {
    secret: process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex"),
    users: [],
    saved: [],
    history: [],
  };
  writeLocalStore(initial);
  return initial;
}

function writeLocalStore(data: LocalStoreData): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, STORE_PATH);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derivedBuf.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, keyBuf);
}

function signToken(
  payload: { uid: string; email: string; type: "access" | "refresh"; exp: number },
  secret: string
): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(
  token: string,
  expectedType: "access" | "refresh",
  secret: string
): { uid: string; email: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      uid?: string;
      email?: string;
      type?: string;
      exp?: number;
    };
    if (
      !decoded.uid ||
      !decoded.email ||
      decoded.type !== expectedType ||
      !decoded.exp ||
      Date.now() > decoded.exp
    ) {
      return null;
    }
    return { uid: decoded.uid, email: decoded.email };
  } catch {
    return null;
  }
}

function createTokensForUser(user: LocalUserRecord, secret: string) {
  const now = Date.now();
  return {
    accessToken: signToken(
      { uid: user.id, email: user.email, type: "access", exp: now + 7 * 24 * 60 * 60 * 1000 },
      secret
    ),
    refreshToken: signToken(
      { uid: user.id, email: user.email, type: "refresh", exp: now + 30 * 24 * 60 * 60 * 1000 },
      secret
    ),
  };
}

export function hasSupabaseServiceRole(): boolean {
  if (!isSupabaseEnabled()) return false;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceKey || serviceKey.length < 20 || /your-|placeholder/i.test(serviceKey)) {
    return false;
  }
  return true;
}

function createServiceClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL!.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function createAnonClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL!.trim();
  const key = process.env.SUPABASE_KEY!.trim();
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function createUserClient(accessToken: string): SupabaseClient {
  const url = process.env.SUPABASE_URL!.trim();
  const key = process.env.SUPABASE_KEY!.trim();
  return createClient(url, key, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function cacheGet(key: string): Promise<Recipe[] | null> {
  const mem = memoryRecipeCache.get(key);
  if (mem) return mem;
  if (!hasSupabaseServiceRole()) {
    return null;
  }
  try {
    const sb = createServiceClient();
    const { data, error } = await sb
      .from("recipe_cache")
      .select("recipes")
      .eq("cache_key", key)
      .limit(1);
    if (error || !data || data.length === 0) {
      return null;
    }
    const rows = data[0].recipes as Recipe[];
    memoryRecipeCache.set(key, rows);
    return rows;
  } catch {
    return null;
  }
}

export async function cachePut(key: string, recipes: Recipe[]): Promise<void> {
  memoryRecipeCache.set(key, recipes);
  if (!hasSupabaseServiceRole()) {
    return;
  }
  try {
    const sb = createServiceClient();
    await sb.from("recipe_cache").upsert({ cache_key: key, recipes });
  } catch {
    // Non-fatal cache write error
  }
}

export async function signInUser(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!email || !password) {
    return { ok: false as const, message: "Email and password are required." };
  }

  if (!isSupabaseEnabled()) {
    const store = readLocalStore();
    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return { ok: false as const, message: "Invalid email or password." };
    }
    const tokens = createTokensForUser(user, store.secret);
    return {
      ok: true as const,
      user: { id: user.id, email: user.email },
      ...tokens,
    };
  }

  try {
    const sb = createAnonClient();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user || !data.session) {
      if (error) console.error("[supabase signIn]", error.message);
      return { ok: false as const, message: error?.message ?? "Invalid email or password." };
    }
    return {
      ok: true as const,
      user: { id: data.user.id, email: data.user.email ?? email },
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Authentication error.";
    console.error("[supabase signIn exception]", message);
    return { ok: false as const, message };
  }
}

export async function signUpUser(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error" as const, message: "Please enter a valid email address." };
  }
  if (password.length < 6) {
    return { status: "error" as const, message: "Password must be at least 6 characters." };
  }

  if (!isSupabaseEnabled()) {
    const store = readLocalStore();
    if (store.users.some((u) => u.email === email)) {
      return {
        status: "error" as const,
        message: "An account with this email already exists. Please log in instead.",
      };
    }
    const newUser: LocalUserRecord = {
      id: crypto.randomUUID(),
      email,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    store.users.push(newUser);
    writeLocalStore(store);
    const tokens = createTokensForUser(newUser, store.secret);
    return {
      status: "in" as const,
      user: { id: newUser.id, email: newUser.email },
      ...tokens,
    };
  }

  try {
    const sb = createAnonClient();
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) {
      console.error("[supabase signUp]", error.message);
      return { status: "error" as const, message: error.message };
    }
    if (data.session && data.user) {
      return {
        status: "in" as const,
        user: { id: data.user.id, email: data.user.email ?? email },
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
      };
    }
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        status: "error" as const,
        message: "An account with this email already exists. Please log in instead.",
      };
    }
    return { status: "confirm" as const };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sign-up failed.";
    console.error("[supabase signUp exception]", message);
    return { status: "error" as const, message };
  }
}

export async function refreshUserSession(refreshToken: string) {
  if (!isSupabaseEnabled()) {
    const store = readLocalStore();
    const verified = verifyToken(refreshToken, "refresh", store.secret);
    if (!verified) return null;
    const user = store.users.find((u) => u.id === verified.uid);
    if (!user) return null;
    const tokens = createTokensForUser(user, store.secret);
    return {
      user: { id: user.id, email: user.email },
      ...tokens,
    };
  }

  try {
    const sb = createAnonClient();
    const { data, error } = await sb.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data.session || !data.user) {
      return null;
    }
    return {
      user: { id: data.user.id, email: data.user.email ?? "" },
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
    };
  } catch {
    return null;
  }
}

export async function getUserIdFromToken(accessToken: string): Promise<string | null> {
  if (!accessToken) return null;
  if (!isSupabaseEnabled()) {
    const store = readLocalStore();
    const verified = verifyToken(accessToken, "access", store.secret);
    return verified?.uid ?? null;
  }
  try {
    const sb = createUserClient(accessToken);
    const { data, error } = await sb.auth.getUser(accessToken);
    if (error || !data.user) return null;
    return data.user.id;
  } catch {
    return null;
  }
}

export async function saveRecipeForUser(
  accessToken: string,
  recipe: Recipe
): Promise<"ok" | "dup" | "error"> {
  const uid = await getUserIdFromToken(accessToken);
  if (!uid) return "error";

  if (!isSupabaseEnabled()) {
    const store = readLocalStore();
    const dup = store.saved.some(
      (r) => r.user_id === uid && r.name.toLowerCase() === recipe.name.toLowerCase()
    );
    if (dup) return "dup";
    store.saved.unshift({
      id: crypto.randomUUID(),
      user_id: uid,
      name: recipe.name,
      recipe,
      created_at: new Date().toISOString(),
    });
    writeLocalStore(store);
    return "ok";
  }

  try {
    const sb = createUserClient(accessToken);
    const { error } = await sb.from("saved_recipes").insert({
      user_id: uid,
      name: recipe.name,
      recipe,
    });
    if (error) {
      const msg = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
      return msg.includes("23505") || msg.includes("duplicate") ? "dup" : "error";
    }
    return "ok";
  } catch {
    return "error";
  }
}

export async function listSavedForUser(accessToken: string) {
  const uid = await getUserIdFromToken(accessToken);
  if (!uid) return [];

  if (!isSupabaseEnabled()) {
    const store = readLocalStore();
    return store.saved.filter((r) => r.user_id === uid);
  }

  try {
    const sb = createUserClient(accessToken);
    const { data, error } = await sb
      .from("saved_recipes")
      .select("*")
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}

export async function deleteSavedForUser(accessToken: string, rowId: string): Promise<boolean> {
  const uid = await getUserIdFromToken(accessToken);
  if (!uid) return false;

  if (!isSupabaseEnabled()) {
    const store = readLocalStore();
    const before = store.saved.length;
    store.saved = store.saved.filter((r) => !(r.id === rowId && r.user_id === uid));
    if (store.saved.length === before) return false;
    writeLocalStore(store);
    return true;
  }

  try {
    const sb = createUserClient(accessToken);
    const { error } = await sb.from("saved_recipes").delete().eq("id", rowId);
    return !error;
  } catch {
    return false;
  }
}

export async function addHistoryForUser(
  accessToken: string,
  ingredients: string,
  recipes: Recipe[]
): Promise<void> {
  const uid = await getUserIdFromToken(accessToken);
  if (!uid) return;

  if (!isSupabaseEnabled()) {
    const store = readLocalStore();
    store.history.unshift({
      id: crypto.randomUUID(),
      user_id: uid,
      ingredients,
      recipes,
      created_at: new Date().toISOString(),
    });
    // Keep last 30 searches per user
    let userCount = 0;
    store.history = store.history.filter((item) => {
      if (item.user_id !== uid) return true;
      userCount += 1;
      return userCount <= 30;
    });
    writeLocalStore(store);
    return;
  }

  try {
    const sb = createUserClient(accessToken);
    await sb.from("search_history").insert({
      user_id: uid,
      ingredients,
      recipes,
    });
  } catch {
    // Non-fatal history write error
  }
}

export async function listHistoryForUser(accessToken: string, limit = 20) {
  const uid = await getUserIdFromToken(accessToken);
  if (!uid) return [];

  if (!isSupabaseEnabled()) {
    const store = readLocalStore();
    return store.history.filter((r) => r.user_id === uid).slice(0, limit);
  }

  try {
    const sb = createUserClient(accessToken);
    const { data, error } = await sb
      .from("search_history")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}
