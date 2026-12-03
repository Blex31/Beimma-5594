import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { db } from "../database";
import * as schema from "../database/schema";
import { getAuthenticatedCustomer } from "../auth";

type Ingredient = { id: string; name: string; unit: string; perPerson: number; aliases?: string[] };
type Recipe = { id: string; name: string; category: string; ingredients: Ingredient[] };

export const KENYAN_RECIPES: Recipe[] = [
  { id: "ugali-sukuma-beans", name: "Ugali, sukuma wiki & beans", category: "Everyday", ingredients: [
    { id: "maize-flour", name: "Maize flour", unit: "kg", perPerson: 0.12, aliases: ["unga wa ugali"] },
    { id: "sukuma", name: "Sukuma wiki", unit: "bunch", perPerson: 0.25, aliases: ["collard greens", "kale"] },
    { id: "dry-beans", name: "Dry beans", unit: "kg", perPerson: 0.08, aliases: ["beans"] },
    { id: "tomatoes", name: "Tomatoes", unit: "kg", perPerson: 0.05 },
    { id: "onions", name: "Onions", unit: "kg", perPerson: 0.025 },
  ]},
  { id: "githeri", name: "Githeri", category: "Everyday", ingredients: [
    { id: "dry-maize", name: "Dry maize", unit: "kg", perPerson: 0.07, aliases: ["maize kernels"] },
    { id: "dry-beans", name: "Dry beans", unit: "kg", perPerson: 0.08, aliases: ["beans"] },
    { id: "potatoes", name: "Potatoes", unit: "kg", perPerson: 0.08 },
    { id: "tomatoes", name: "Tomatoes", unit: "kg", perPerson: 0.04 },
    { id: "onions", name: "Onions", unit: "kg", perPerson: 0.02 },
  ]},
  { id: "chapati-ndengu", name: "Chapati & ndengu", category: "Everyday", ingredients: [
    { id: "wheat-flour", name: "Wheat flour", unit: "kg", perPerson: 0.12, aliases: ["chapati flour"] },
    { id: "ndengu", name: "Green grams (ndengu)", unit: "kg", perPerson: 0.09, aliases: ["green grams"] },
    { id: "tomatoes", name: "Tomatoes", unit: "kg", perPerson: 0.05 },
    { id: "onions", name: "Onions", unit: "kg", perPerson: 0.025 },
    { id: "cooking-oil", name: "Cooking oil", unit: "litre", perPerson: 0.018 },
  ]},
  { id: "rice-beef", name: "Rice & beef stew", category: "Everyday", ingredients: [
    { id: "rice", name: "Rice", unit: "kg", perPerson: 0.1 },
    { id: "beef", name: "Beef", unit: "kg", perPerson: 0.16 },
    { id: "tomatoes", name: "Tomatoes", unit: "kg", perPerson: 0.05 },
    { id: "onions", name: "Onions", unit: "kg", perPerson: 0.025 },
    { id: "carrots", name: "Carrots", unit: "kg", perPerson: 0.04 },
  ]},
  { id: "omena-ugali", name: "Ugali, omena & greens", category: "Local favourites", ingredients: [
    { id: "maize-flour", name: "Maize flour", unit: "kg", perPerson: 0.12, aliases: ["unga wa ugali"] },
    { id: "omena", name: "Omena", unit: "kg", perPerson: 0.07 },
    { id: "sukuma", name: "Sukuma wiki", unit: "bunch", perPerson: 0.2, aliases: ["collard greens", "kale"] },
    { id: "tomatoes", name: "Tomatoes", unit: "kg", perPerson: 0.04 },
    { id: "onions", name: "Onions", unit: "kg", perPerson: 0.02 },
  ]},
  { id: "sweet-potatoes-eggs", name: "Sweet potatoes & eggs", category: "Quick meals", ingredients: [
    { id: "sweet-potatoes", name: "Sweet potatoes", unit: "kg", perPerson: 0.2 },
    { id: "eggs", name: "Eggs", unit: "piece", perPerson: 1 },
    { id: "avocado", name: "Avocado", unit: "piece", perPerson: 0.25 },
  ]},
  { id: "beef-pilau", name: "Kenyan beef pilau", category: "Weekend", ingredients: [
    { id: "rice", name: "Rice", unit: "kg", perPerson: 0.1 },
    { id: "beef", name: "Beef", unit: "kg", perPerson: 0.14 },
    { id: "onions", name: "Onions", unit: "kg", perPerson: 0.04 },
    { id: "pilau-masala", name: "Pilau masala", unit: "pack", perPerson: 0.02 },
    { id: "cooking-oil", name: "Cooking oil", unit: "litre", perPerson: 0.015 },
  ]},
  { id: "mukimo-beef", name: "Mukimo & beef stew", category: "Weekend", ingredients: [
    { id: "potatoes", name: "Potatoes", unit: "kg", perPerson: 0.18 },
    { id: "green-peas", name: "Green peas", unit: "kg", perPerson: 0.06 },
    { id: "dry-maize", name: "Dry maize", unit: "kg", perPerson: 0.04, aliases: ["maize kernels"] },
    { id: "pumpkin-leaves", name: "Pumpkin leaves", unit: "bunch", perPerson: 0.12 },
    { id: "beef", name: "Beef", unit: "kg", perPerson: 0.14 },
  ]},
  { id: "matoke-groundnut", name: "Matoke & groundnut stew", category: "Local favourites", ingredients: [
    { id: "matoke", name: "Green bananas (matoke)", unit: "kg", perPerson: 0.2 },
    { id: "groundnuts", name: "Groundnuts", unit: "kg", perPerson: 0.05 },
    { id: "tomatoes", name: "Tomatoes", unit: "kg", perPerson: 0.04 },
    { id: "onions", name: "Onions", unit: "kg", perPerson: 0.025 },
  ]},
  { id: "fish-ugali", name: "Fresh fish, ugali & greens", category: "Local favourites", ingredients: [
    { id: "fish", name: "Fresh fish", unit: "kg", perPerson: 0.18 },
    { id: "maize-flour", name: "Maize flour", unit: "kg", perPerson: 0.12, aliases: ["unga wa ugali"] },
    { id: "sukuma", name: "Sukuma wiki", unit: "bunch", perPerson: 0.2, aliases: ["collard greens", "kale"] },
  ]},
  { id: "coconut-rice-beans", name: "Coconut rice & beans", category: "Local favourites", ingredients: [
    { id: "rice", name: "Rice", unit: "kg", perPerson: 0.1 },
    { id: "coconut-milk", name: "Coconut milk", unit: "litre", perPerson: 0.07 },
    { id: "dry-beans", name: "Dry beans", unit: "kg", perPerson: 0.07, aliases: ["beans"] },
    { id: "tomatoes", name: "Tomatoes", unit: "kg", perPerson: 0.03 },
  ]},
];

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const SLOTS = ["lunch", "dinner"] as const;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const normalise = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
const unitAliases: Record<string, string> = {
  bunches: "bunch", pieces: "piece", litres: "litre", liter: "litre", liters: "litre", packs: "pack",
};
const canonicalUnit = (unit: string) => unitAliases[unit.trim().toLowerCase()] || unit.trim().toLowerCase();
const sameUnit = (a: string, b: string) => canonicalUnit(a) === canonicalUnit(b);

function roundedQuantity(value: number, unit: string) {
  return unit === "bunch" || unit === "piece" || unit === "pack"
    ? Math.ceil(value)
    : Number(value.toFixed(unit === "kg" ? 3 : 2));
}

function measuredPackSize(unit: string): { baseUnit: "kg" | "litre"; amount: number } | null {
  const match = unit.trim().toLowerCase().replace(/\s+/g, "").match(/^(\d+(?:\.\d+)?)(g|kg|ml|l|litre|liter|litres|liters)$/);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const suffix = match[2];
  if (suffix === "g") return { baseUnit: "kg", amount: amount / 1000 };
  if (suffix === "kg") return { baseUnit: "kg", amount };
  if (suffix === "ml") return { baseUnit: "litre", amount: amount / 1000 };
  return { baseUnit: "litre", amount };
}

/** Returns the number of sale units needed to cover the recipe quantity. */
function requiredProductUnits(productUnit: string, ingredientUnit: string, required: number): number | null {
  if (sameUnit(productUnit, ingredientUnit)) return roundedQuantity(required, canonicalUnit(ingredientUnit));
  const pack = measuredPackSize(productUnit);
  const base = canonicalUnit(ingredientUnit);
  if (!pack || pack.baseUnit !== base || !["kg", "litre"].includes(base)) return null;
  return Math.ceil(required / pack.amount - 1e-9);
}

function validWeekStart(value: string) {
  if (!datePattern.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const mealPlanner = new Hono()
  .get("/recipes", (c) => c.json({ recipes: KENYAN_RECIPES }, 200))
  .get("/my-plan", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to save your weekly meal plan." }, 401);
    const weekStart = c.req.query("weekStart") || "";
    if (!validWeekStart(weekStart)) return c.json({ error: "Provide the Monday date for the meal-plan week." }, 400);
    const [plan] = await db.select().from(schema.mealPlans)
      .where(and(eq(schema.mealPlans.customerId, customer.id), eq(schema.mealPlans.weekStart, weekStart))).limit(1);
    return c.json({ plan: plan ? { ...plan, plan: JSON.parse(plan.planJson) } : null }, 200);
  })
  .put("/my-plan", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to save your weekly meal plan." }, 401);
    const body = await c.req.json().catch(() => null);
    const weekStart = typeof body?.weekStart === "string" ? body.weekStart : "";
    const servings = Number(body?.servings);
    const plan = body?.plan && typeof body.plan === "object" ? body.plan as Record<string, Record<string, string>> : null;
    if (!validWeekStart(weekStart)) return c.json({ error: "Provide a valid Monday date for this week." }, 400);
    if (new Date(weekStart + "T00:00:00Z").getUTCDay() !== 1) return c.json({ error: "Meal plans must start on a Monday." }, 400);
    if (!Number.isInteger(servings) || servings < 1 || servings > 30) return c.json({ error: "Choose between 1 and 30 servings." }, 400);
    if (!plan) return c.json({ error: "Choose meals for your week." }, 400);
    for (const day of DAYS) {
      for (const slot of SLOTS) {
        const recipeId = plan[day]?.[slot] || "";
        if (recipeId && !KENYAN_RECIPES.some((recipe) => recipe.id === recipeId)) {
          return c.json({ error: "One of the selected meals is not in the Beimma recipe list." }, 400);
        }
      }
    }
    const now = new Date();
    const [existing] = await db.select().from(schema.mealPlans)
      .where(and(eq(schema.mealPlans.customerId, customer.id), eq(schema.mealPlans.weekStart, weekStart))).limit(1);
    let saved;
    if (existing) {
      [saved] = await db.update(schema.mealPlans).set({ servings, planJson: JSON.stringify(plan), updatedAt: now })
        .where(eq(schema.mealPlans.id, existing.id)).returning();
    } else {
      [saved] = await db.insert(schema.mealPlans).values({
        id: randomUUID(), customerId: customer.id, weekStart, servings,
        planJson: JSON.stringify(plan), createdAt: now, updatedAt: now,
      }).returning();
    }
    return c.json({ plan: saved ? { ...saved, plan } : null }, 200);
  })
  .get("/my-plan/groceries", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in to calculate your household groceries." }, 401);
    const weekStart = c.req.query("weekStart") || "";
    if (!validWeekStart(weekStart)) return c.json({ error: "Provide a valid meal-plan week." }, 400);
    const [saved] = await db.select().from(schema.mealPlans)
      .where(and(eq(schema.mealPlans.customerId, customer.id), eq(schema.mealPlans.weekStart, weekStart))).limit(1);
    if (!saved) return c.json({ error: "Save your meal plan before generating groceries." }, 404);
    const plan = JSON.parse(saved.planJson) as Record<string, Record<string, string>>;
    const totals = new Map<string, Ingredient & { quantity: number; mealCount: number }>();
    for (const day of DAYS) for (const slot of SLOTS) {
      const recipe = KENYAN_RECIPES.find((item) => item.id === plan[day]?.[slot]);
      if (!recipe) continue;
      for (const ingredient of recipe.ingredients) {
        const existing = totals.get(ingredient.id);
        if (existing) {
          existing.quantity += ingredient.perPerson * saved.servings;
          existing.mealCount += 1;
        } else {
          totals.set(ingredient.id, { ...ingredient, quantity: ingredient.perPerson * saved.servings, mealCount: 1 });
        }
      }
    }
    const products = await db.select().from(schema.products);
    const substitutions: Record<string, string[]> = {
      "dry-beans": ["ndengu", "green grams", "cowpeas"],
      "sukuma": ["spinach", "managu", "terere"],
      "beef": ["chicken", "eggs"],
      "fish": ["omena"],
    };
    const items = Array.from(totals.values()).map((item) => {
      const quantity = roundedQuantity(item.quantity, item.unit);
      const terms = [item.name, ...(item.aliases || [])].map(normalise);
      const matches = products.filter((product) =>
        terms.some((term) => normalise(product.name).includes(term) || term.includes(normalise(product.name)))
      );
      const toChoice = (product: typeof schema.products.$inferSelect) => {
        const orderQuantity = requiredProductUnits(product.unit, item.unit, quantity);
        return orderQuantity === null ? null : {
          id: product.id, productId: product.id, name: product.name, unit: product.unit,
          price: product.price, stock: product.stock, orderQuantity,
          canFulfil: product.stock >= orderQuantity,
        };
      };
      const productChoices = matches.map(toChoice).filter((choice): choice is NonNullable<typeof choice> => choice !== null);
      const substituteChoices = (substitutions[item.id] || []).flatMap((term) =>
        products.filter((product) => normalise(product.name).includes(normalise(term)))
          .map(toChoice).filter((choice): choice is NonNullable<typeof choice> => choice !== null)
      );
      const dedupe = <T extends { id: number }>(values: T[]) =>
        Array.from(new Map(values.map((value) => [value.id, value])).values());
      const safeSubstitutions = dedupe(substituteChoices);
      const hasSufficientDirect = productChoices.some((product) => product.canFulfil);
      const hasSomeDirectStock = productChoices.some((product) => product.stock > 0);
      return {
        ingredientId: item.id, name: item.name, unit: item.unit, quantity, usedInMeals: item.mealCount,
        availability: hasSufficientDirect ? "in_stock" :
          hasSomeDirectStock ? "low_stock" : productChoices.length ? "out_of_stock" : matches.length ? "unit_mismatch" : "not_listed",
        products: dedupe(productChoices),
        substitutions: safeSubstitutions,
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
    return c.json({ weekStart, servings: saved.servings, items }, 200);
  })
  .post("/my-plan/add-to-cart", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    if (!customer) return c.json({ error: "Sign in before adding weekly groceries to your cart." }, 401);
    const body = await c.req.json().catch(() => null);
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
    const selected = Array.isArray(body?.items) ? body.items : [];
    if (sessionId.length < 8 || sessionId.length > 160) return c.json({ error: "A valid cart session is required." }, 400);
    if (!selected.length || selected.length > 100) return c.json({ error: "Select at least one available grocery item." }, 400);
    const prepared: Array<{ productId: number; quantity: number }> = [];
    for (const row of selected) {
      const productId = Number(row?.productId);
      const quantity = Number(row?.quantity);
      if (!Number.isInteger(productId) || productId < 1 || !Number.isFinite(quantity) || quantity <= 0) {
        return c.json({ error: "A grocery item or quantity is invalid." }, 400);
      }
      const [product] = await db.select().from(schema.products).where(eq(schema.products.id, productId)).limit(1);
      if (!product) return c.json({ error: "One of the selected grocery products is no longer available." }, 409);
      if (quantity > product.stock) return c.json({ error: "Only " + product.stock + " " + product.unit + " of " + product.name + " is available." }, 409);
      prepared.push({ productId, quantity });
    }
    for (const row of prepared) {
      const [existing] = await db.select().from(schema.cartItems).where(and(
        eq(schema.cartItems.sessionId, sessionId), eq(schema.cartItems.productId, row.productId)
      )).limit(1);
      const [product] = await db.select().from(schema.products).where(eq(schema.products.id, row.productId)).limit(1);
      const nextQuantity = (existing?.quantity || 0) + row.quantity;
      if (nextQuantity > (product?.stock || 0)) return c.json({ error: "Cart quantity exceeds current stock for " + product?.name + "." }, 409);
      if (existing) {
        await db.update(schema.cartItems).set({ quantity: nextQuantity }).where(eq(schema.cartItems.id, existing.id));
      } else {
        await db.insert(schema.cartItems).values({ sessionId, productId: row.productId, quantity: row.quantity });
      }
    }
    return c.json({ success: true, itemCount: prepared.length }, 200);
  });
