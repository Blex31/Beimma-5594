import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, and, gte, lte } from "drizzle-orm";

// Customer-facing catalog responses deliberately exclude internal wholesale pricing.
const publicProduct = (
  product: typeof schema.products.$inferSelect,
  categoryName: string | null = null
) => {
  const { wholesalePrice: _internalWholesalePrice, ...safeProduct } = product;
  return { ...safeProduct, categoryName };
};

export const products = new Hono()
  .get("/", async (c) => {
    const categoryId = c.req.query("categoryId");
    const search = c.req.query("search")?.trim();
    const featured = c.req.query("featured");
    const flashSale = c.req.query("flashSale");
    const bestSeller = c.req.query("bestSeller");
    const minPriceParam = c.req.query("minPrice");
    const maxPriceParam = c.req.query("maxPrice");

    const conditions = [];
    if (categoryId) conditions.push(eq(schema.products.categoryId, Number(categoryId)));
    if (featured === "true") conditions.push(eq(schema.products.isFeatured, true));
    if (flashSale === "true") conditions.push(eq(schema.products.isFlashSale, true));
    if (bestSeller === "true") conditions.push(eq(schema.products.isBestSeller, true));
    if (minPriceParam !== undefined && minPriceParam !== "" && Number.isFinite(Number(minPriceParam))) {
      conditions.push(gte(schema.products.price, Number(minPriceParam)));
    }
    if (maxPriceParam !== undefined && maxPriceParam !== "" && Number.isFinite(Number(maxPriceParam))) {
      conditions.push(lte(schema.products.price, Number(maxPriceParam)));
    }

    const allCategories = await db.select().from(schema.categories);
    const categoryNames = new Map(allCategories.map((cat) => [cat.id, cat.name]));

    const rows = conditions.length
      ? await db.select().from(schema.products).where(and(...conditions))
      : await db.select().from(schema.products);

    const enriched = rows.map((row) =>
      publicProduct(row, row.categoryId ? categoryNames.get(row.categoryId) ?? null : null)
    );

    const filtered = search
      ? enriched.filter((item) => {
          const term = search.toLowerCase();
          return (
            item.name.toLowerCase().includes(term) ||
            (item.description || "").toLowerCase().includes(term) ||
            (item.categoryName || "").toLowerCase().includes(term)
          );
        })
      : enriched;

    return c.json({ products: filtered }, 200);
  })
  .get("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id <= 0) return c.json({ error: "Not found" }, 404);
    const [product] = await db.select().from(schema.products).where(eq(schema.products.id, id));
    if (!product) return c.json({ error: "Not found" }, 404);

    const allCategories = await db.select().from(schema.categories);
    const categoryNames = new Map(allCategories.map((cat) => [cat.id, cat.name]));
    const catName = product.categoryId ? categoryNames.get(product.categoryId) ?? null : null;

    const related = product.categoryId
      ? await db.select().from(schema.products).where(eq(schema.products.categoryId, product.categoryId)).limit(5)
      : [];
    return c.json(
      {
        product: publicProduct(product, catName),
        related: related
          .filter((item) => item.id !== id)
          .map((item) => publicProduct(item, item.categoryId ? categoryNames.get(item.categoryId) ?? null : null)),
      },
      200
    );
  });
