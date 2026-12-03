import { Hono } from "hono";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "../database";
import * as schema from "../database/schema";
import { getAuthenticatedCustomer } from "../auth";
import { requiredProductUnits } from "../lib/pack-units";
import { KENYAN_RECIPES } from "./meal-planner";

const quantityUnit = z.enum(["kg", "g", "litre", "ml", "bunch", "piece", "pack"]);
const ingredientSchema = z.object({
  name: z.string().trim().min(1).max(100),
  quantity: z.number().positive().max(1000),
  unit: quantityUnit,
});
const recipeSuggestionsSchema = z.object({
  recipes: z.array(z.object({
    name: z.string().trim().min(2).max(120),
    summary: z.string().trim().min(5).max(280),
    prepMinutes: z.number().int().min(1).max(240),
    difficulty: z.enum(["Easy", "Moderate", "Advanced"]),
    ingredients: z.array(ingredientSchema).min(2).max(25),
    instructions: z.array(z.string().trim().min(5).max(500)).min(2).max(12),
  })).min(1).max(3),
});
const shoppingCategory = z.enum([
  "Fresh Vegetables", "Fruits", "Herbs", "Dairy & Eggs", "Pantry Staples",
  "Spices", "Proteins", "Grains & Pasta", "Other Cooking Essentials",
]);
const shoppingItemSchema = z.object({
  itemName: z.string().trim().min(1).max(100),
  quantity: z.number().positive().max(1000),
  unit: quantityUnit,
  category: shoppingCategory,
});
const shoppingListSchema = z.object({
  shoppingList: z.array(shoppingItemSchema).min(1).max(100),
  suggestedMeals: z.array(z.string().trim().min(2).max(120)).max(20),
  budgetNote: z.string().trim().max(300),
});
const weeklyDaySchema = z.object({ lunch: z.string().nullable(), dinner: z.string().nullable() });
const weekPlanSchema = z.object({
  plan: z.object({
    monday: weeklyDaySchema, tuesday: weeklyDaySchema, wednesday: weeklyDaySchema,
    thursday: weeklyDaySchema, friday: weeklyDaySchema, saturday: weeklyDaySchema, sunday: weeklyDaySchema,
  }),
  notes: z.string().trim().max(500),
});
const commonPreferences = z.object({
  mealPreferences: z.string().trim().min(1).max(500),
  dietaryRestrictions: z.string().trim().max(400).optional(),
  allergies: z.string().trim().max(400).optional(),
  durationInDays: z.number().int().min(1).max(30).default(7),
  numberOfServings: z.number().int().min(1).max(30).default(4),
  budgetKes: z.number().positive().max(500000).optional(),
  pantryItems: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
});
const recipesForCartInput = z.object({
  cartItems: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().positive().max(1000),
  })).min(1).max(40),
  dietaryRestrictions: z.string().trim().max(400).optional(),
  allergies: z.string().trim().max(400).optional(),
});
const shoppingInput = commonPreferences;
const suggestWeekInput = commonPreferences;

type PublicProductChoice = {
  productId: number; name: string; unit: string; price: number;
  stock: number; orderQuantity: number; canFulfil: boolean;
};
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 8;

function consumeAiQuota(customerId: string) {
  const now = Date.now();
  const current = rateBuckets.get(customerId);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(customerId, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (current.count >= RATE_LIMIT) return false;
  current.count += 1;
  return true;
}
function normalise(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
}
function assertNoKnownAllergen(avoidText: string | undefined, ingredientNames: string[]) {
  if (!avoidText?.trim()) return;
  const avoid = avoidText.toLowerCase();
  const rules: Array<{ triggers: string[]; matches: string[] }> = [
    { triggers: ["peanut", "groundnut"], matches: ["peanut", "groundnut"] },
    { triggers: ["tree nut", "cashew", "almond", "walnut", "hazelnut", "pistachio"], matches: ["cashew", "almond", "walnut", "hazelnut", "pistachio", "macadamia"] },
    { triggers: ["milk", "dairy"], matches: ["milk", "cheese", "yoghurt", "yogurt", "butter", "cream", "ghee"] },
    { triggers: ["egg"], matches: ["egg"] },
    { triggers: ["shellfish", "prawn", "shrimp", "crab", "lobster"], matches: ["prawn", "shrimp", "crab", "lobster", "shellfish"] },
    { triggers: ["fish"], matches: ["fish", "tilapia", "omena", "sardine", "samaki"] },
    { triggers: ["wheat", "gluten"], matches: ["wheat", "flour", "bread", "chapati", "pasta", "gluten"] },
    { triggers: ["soy", "soya"], matches: ["soy", "soya"] },
  ];
  const blocked = rules.filter((rule) => rule.triggers.some((trigger) => avoid.includes(trigger)))
    .flatMap((rule) => rule.matches.map(normalise));
  const conflict = ingredientNames.find((name) => {
    const candidate = normalise(name);
    return blocked.some((term) => candidate.includes(term));
  });
  if (conflict) throw new Error("AI_ALLERGEN_CONFLICT");
}
function toBaseQuantity(quantity: number, unit: string) {
  if (unit === "g") return { quantity: quantity / 1000, unit: "kg" };
  if (unit === "ml") return { quantity: quantity / 1000, unit: "litre" };
  return { quantity, unit };
}
function matchesProduct(productName: string, ingredientName: string) {
  const product = normalise(productName);
  const ingredient = normalise(ingredientName);
  if (!product || !ingredient) return false;
  if (product === ingredient || product.includes(ingredient) || ingredient.includes(product)) return true;
  const tokens = ingredient.match(/[a-z0-9]{3,}/g) || [];
  return tokens.length > 0 && tokens.every((token) => product.includes(token));
}
function safeProductPrice(product: typeof schema.products.$inferSelect, wholesaleEnabled: boolean) {
  return wholesaleEnabled && product.wholesalePrice !== null ? product.wholesalePrice : product.price;
}
function getIngredientMatches(
  ingredient: z.infer<typeof ingredientSchema>,
  products: typeof schema.products.$inferSelect[],
  wholesaleEnabled: boolean,
) {
  const base = toBaseQuantity(ingredient.quantity, ingredient.unit);
  const nameMatches = products.filter((product) => matchesProduct(product.name, ingredient.name));
  const choices: PublicProductChoice[] = nameMatches.flatMap((product) => {
    const orderQuantity = requiredProductUnits(product.unit, base.unit, base.quantity);
    if (orderQuantity === null) return [];
    return [{
      productId: product.id, name: product.name, unit: product.unit,
      price: safeProductPrice(product, wholesaleEnabled), stock: product.stock,
      orderQuantity, canFulfil: product.stock >= orderQuantity,
    }];
  });
  const deduped = Array.from(new Map(choices.map((choice) => [choice.productId, choice])).values());
  const hasStock = deduped.some((choice) => choice.canFulfil);
  const hasSomeStock = deduped.some((choice) => choice.stock > 0);
  return {
    products: deduped,
    availability: hasStock ? "in_stock" : hasSomeStock ? "low_stock" :
      deduped.length ? "out_of_stock" : nameMatches.length ? "unit_mismatch" : "not_listed",
  };
}
async function callGemini<T>(prompt: string, outputSchema: z.ZodType<T>): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("AI_NOT_CONFIGURED");
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.45, maxOutputTokens: 4096, responseMimeType: "application/json" },
      }),
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!response.ok) throw new Error(response.status === 429 ? "AI_RATE_LIMITED" : "AI_PROVIDER_ERROR");
  const payload = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!raw) throw new Error("AI_EMPTY_RESPONSE");
  const fence = String.fromCharCode(96).repeat(3);
  const cleaned = raw.startsWith(fence) ? raw.slice(fence.length).replace(/^json\s*/i, "").split(fence)[0].trim() : raw;
  let result: unknown;
  try { result = JSON.parse(cleaned); } catch { throw new Error("AI_INVALID_JSON"); }
  return outputSchema.parse(result);
}
function aiError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "AI_NOT_CONFIGURED") return { status: 503 as const, error: "AI cooking is not configured yet. Please try again later." };
  if (message === "AI_RATE_LIMITED") return { status: 429 as const, error: "The cooking assistant is busy. Please try again shortly." };
  if (message === "AI_ALLERGEN_CONFLICT") return { status: 422 as const, error: "The suggestion included an ingredient that may conflict with a food you asked to avoid. Nothing was added. Please regenerate or review ingredients carefully." };
  console.error("[Beimma AI]", message || "Unknown AI error");
  return { status: 502 as const, error: "We could not generate this suggestion right now. Your basket and saved meal plan have not been changed." };
}
async function getCustomerAndQuota(authorization?: string) {
  const customer = await getAuthenticatedCustomer(authorization);
  if (!customer) return { customer: null, limited: false };
  return { customer, limited: !consumeAiQuota(customer.id) };
}
async function customerPricing(customerId: string) {
  const [customer] = await db.select().from(schema.customerAccounts)
    .where(eq(schema.customerAccounts.id, customerId)).limit(1);
  return customer?.accountType === "organisation" &&
    customer.approvalStatus === "approved" && customer.wholesaleEnabled === true;
}

export const aiCooking = new Hono()
  .post("/recipes-for-cart", async (c) => {
    const auth = await getCustomerAndQuota(c.req.header("Authorization"));
    if (!auth.customer) return c.json({ error: "Sign in to get recipe suggestions from your basket." }, 401);
    if (auth.limited) return c.json({ error: "You have reached the cooking assistant limit. Try again in a few minutes." }, 429);
    const body = await c.req.json().catch(() => null);
    const parsed = recipesForCartInput.safeParse(body);
    if (!parsed.success) return c.json({ error: "Choose valid products from your basket first." }, 400);

    const requested = new Map<number, number>();
    for (const item of parsed.data.cartItems) {
      requested.set(item.productId, (requested.get(item.productId) || 0) + item.quantity);
    }
    const products = await db.select().from(schema.products);
    const cart = Array.from(requested.entries()).flatMap(([productId, quantity]) => {
      const product = products.find((item) => item.id === productId);
      return product ? [{ productId, name: product.name, unit: product.unit, quantity, stock: product.stock }] : [];
    });
    if (cart.length !== requested.size) return c.json({ error: "A product in your basket is no longer available. Refresh your basket and try again." }, 409);

    const prompt = [
      "You are Beimma's Kenyan home-cooking assistant. Use practical, affordable Kenyan and East African home meals.",
      "Return JSON only. Suggest 1 to 3 recipes that use the supplied basket items where sensible.",
      "For each ingredient return a numeric quantity and one unit from: kg, g, litre, ml, bunch, piece, pack.",
      "Keep ingredients already in the supplied basket as well as anything additionally needed. Do not claim stock, prices, or availability.",
      "Dietary restrictions: " + (parsed.data.dietaryRestrictions || "Not specified"),
      "Allergies / foods to avoid: " + (parsed.data.allergies || "Not specified"),
      "Do not include any ingredient the customer asked to avoid. If you cannot safely satisfy the constraints, return no suggestion.",
      "Use realistic household portions; avoid medical or nutrition promises. Keep instructions clear and safe.",
      "Output keys: recipes. Each recipe has name, summary, prepMinutes, difficulty (Easy, Moderate, Advanced), ingredients [{name,quantity,unit}], instructions [string].",
      "Customer basket: " + JSON.stringify(cart),
    ].join("\n");
    try {
      const generated = await callGemini(prompt, recipeSuggestionsSchema);
      assertNoKnownAllergen(parsed.data.allergies, generated.recipes.flatMap((recipe: z.infer<typeof recipeSuggestionsSchema>["recipes"][number]) => recipe.ingredients.map((ingredient) => ingredient.name)));
      const wholesaleEnabled = await customerPricing(auth.customer.id);
      const recipes = generated.recipes.map((recipe: z.infer<typeof recipeSuggestionsSchema>["recipes"][number]) => ({
        ...recipe,
        ingredients: recipe.ingredients.map((ingredient) => ({
          ...ingredient,
          source: cart.some((item) => matchesProduct(item.name, ingredient.name)) ? "in_basket" : "additional",
          ...getIngredientMatches(ingredient, products, wholesaleEnabled),
        })),
      }));
      return c.json({ recipes }, 200);
    } catch (error) {
      const result = aiError(error);
      return c.json({ error: result.error }, result.status);
    }
  })
  .post("/smart-shopping-list", async (c) => {
    const auth = await getCustomerAndQuota(c.req.header("Authorization"));
    if (!auth.customer) return c.json({ error: "Sign in to create a personalised shopping list." }, 401);
    if (auth.limited) return c.json({ error: "You have reached the cooking assistant limit. Try again in a few minutes." }, 429);
    const body = await c.req.json().catch(() => null);
    const parsed = shoppingInput.safeParse(body);
    if (!parsed.success) return c.json({ error: "Check your meal preferences, household size and shopping period." }, 400);
    const input = parsed.data;
    const products = await db.select().from(schema.products);
    try {
      const generated = await callGemini([
        "You are Beimma's Kenyan household meal and grocery planner. Prefer familiar Kenyan and East African meals and ingredients commonly available locally.",
        "Return JSON only. Create a practical grocery list for " + input.numberOfServings + " servings over " + input.durationInDays + " days.",
        "Preferences: " + input.mealPreferences,
        "Dietary restrictions: " + (input.dietaryRestrictions || "Not specified"),
        "Allergies or ingredients to avoid: " + (input.allergies || "Not specified"),
        "Pantry items already available: " + JSON.stringify(input.pantryItems),
        "Optional budget guide in KES: " + (input.budgetKes ? String(input.budgetKes) : "Not specified") + ". Do not invent exact prices or guarantee the budget will be met.",
        "Return shoppingList with 1 to 100 entries. Each entry has itemName, numeric quantity, unit (kg, g, litre, ml, bunch, piece, pack), and category from Fresh Vegetables, Fruits, Herbs, Dairy & Eggs, Pantry Staples, Spices, Proteins, Grains & Pasta, Other Cooking Essentials.",
        "Return suggestedMeals as a short list and budgetNote as a short caveat about estimates. Do not make medical or allergen-free guarantees.",
      ].join("\n"), shoppingListSchema);
      assertNoKnownAllergen(input.allergies, generated.shoppingList.map((item: z.infer<typeof shoppingListSchema>["shoppingList"][number]) => item.itemName));
      const wholesaleEnabled = await customerPricing(auth.customer.id);
      const shoppingList = generated.shoppingList.map((item: z.infer<typeof shoppingListSchema>["shoppingList"][number]) => ({
        ...item,
        ...getIngredientMatches({ name: item.itemName, quantity: item.quantity, unit: item.unit }, products, wholesaleEnabled),
      }));
      return c.json({
        shoppingList, suggestedMeals: generated.suggestedMeals, budgetNote: generated.budgetNote,
        durationInDays: input.durationInDays, numberOfServings: input.numberOfServings,
      }, 200);
    } catch (error) {
      const result = aiError(error);
      return c.json({ error: result.error }, result.status);
    }
  })
  .post("/suggest-week", async (c) => {
    const auth = await getCustomerAndQuota(c.req.header("Authorization"));
    if (!auth.customer) return c.json({ error: "Sign in to get a weekly meal suggestion." }, 401);
    if (auth.limited) return c.json({ error: "You have reached the cooking assistant limit. Try again in a few minutes." }, 429);
    const body = await c.req.json().catch(() => null);
    const parsed = suggestWeekInput.safeParse(body);
    if (!parsed.success) return c.json({ error: "Check your meal preferences and household size." }, 400);
    const input = parsed.data;
    const recipeList = KENYAN_RECIPES.map((recipe) => ({
      id: recipe.id, name: recipe.name, ingredients: recipe.ingredients.map((item) => item.name),
    }));
    try {
      const generated = await callGemini([
        "You are Beimma's Kenyan weekly meal planner. Build a varied, realistic seven-day plan using only the recipe IDs supplied below.",
        "Return JSON only, with plan keys monday,tuesday,wednesday,thursday,friday,saturday,sunday. Each day has lunch and dinner. Each slot must be one supplied recipe ID or null.",
        "Household servings: " + input.numberOfServings,
        "Preferences: " + input.mealPreferences,
        "Dietary restrictions: " + (input.dietaryRestrictions || "Not specified"),
        "Allergies or foods to avoid: " + (input.allergies || "Not specified"),
        "Pantry items: " + JSON.stringify(input.pantryItems),
        "Budget guide in KES: " + (input.budgetKes ? String(input.budgetKes) : "Not specified"),
        "Never invent recipe IDs. Avoid repeated meals where possible. Do not make medical or allergen-free guarantees.",
        "Available recipes: " + JSON.stringify(recipeList),
      ].join("\n"), weekPlanSchema);
      const allowed = new Set(KENYAN_RECIPES.map((recipe) => recipe.id));
      const suggestedIds = Object.values(generated.plan).flatMap((day) => [day.lunch, day.dinner]).filter((id): id is string => id !== null);
      const suggestedIngredients = KENYAN_RECIPES.filter((recipe) => suggestedIds.includes(recipe.id))
        .flatMap((recipe) => recipe.ingredients.map((ingredient) => ingredient.name));
      assertNoKnownAllergen(input.allergies, suggestedIngredients);
      for (const day of Object.values(generated.plan)) {
        for (const slot of [day.lunch, day.dinner]) {
          if (slot !== null && !allowed.has(slot)) throw new Error("AI_INVALID_RECIPE_ID");
        }
      }
      return c.json({ plan: generated.plan, notes: generated.notes, servings: input.numberOfServings }, 200);
    } catch (error) {
      const result = aiError(error);
      return c.json({ error: result.error }, result.status);
    }
  });
