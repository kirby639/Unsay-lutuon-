# Unsay Lutuon?
Non-Generative ML Filipino Recipe & Nutrition Recommendation Engine from Available Home Ingredients
(Web Development + Classical ML | TypeScript, React, Express, Supabase)

## Project structure
```
server.ts              Express + Vite dev/prod server on port 3000
server/ml/engine.ts    TF-IDF cosine ranking, association rules, Naive Bayes Q&A, weight/diet scoring
server/ml/vision.ts    HSV color-space KNN ingredient classifier
server/data/           Curated 52 Filipino dishes, 167 tri-lingual ingredient aliases & verified sources
server/safety.ts       Removes any recipe that contains a declared allergen
server/supabase.ts     Optional Supabase Auth + built-in local fallback persistence
src/App.tsx            Main React pages (Home, Kitchen Engine, Dish Archive, Cookbook)
src/components/        Reusable RecipeCard & DishPhoto UI components
src/i18n.ts            Translations (English, Tagalog, Cebuano)
schema.sql             Optional Supabase tables and row-level security rules
```

## Setup
1. `npm install`
2. Configure optional environment variables (`SUPABASE_URL`, `SUPABASE_KEY`).
3. `npm run dev` (starts on `http://0.0.0.0:3000`)

Without Supabase values, the app still works using the built-in persistent local cookbook store and deterministic in-memory caching.
