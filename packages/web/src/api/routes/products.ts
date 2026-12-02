import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, like, and } from "drizzle-orm";

// Customer-facing catalog responses deliberately exclude internal wholesale pricing.
const publicProduct = (product: typeof schema.products.$inferSelect) => {
  const { wholesalePrice: _internalWholesalePrice, ...safeProduct } = product;
  return safeProduct;
};

export const products = new Hono()
  .get("/", async (c) => {
    const categoryId = c.req.query("categoryId");
    const search = c.req.query("search");
    const featured = c.req.query("featured");
    const flashSale = c.req.query("flashSale");
    const bestSeller = c.req.query("bestSeller");
    const conditions = [];
    if (categoryId) conditions.push(eq(schema.products.categoryId, Number(categoryId)));
    if (featured === "true") conditions.push(eq(schema.products.isFeatured, true));
    if (flashSale === "true") conditions.push(eq(schema.products.isFlashSale, true));
    if (bestSeller === "true") conditions.push(eq(schema.products.isBestSeller, true));
    if (search) conditions.push(like(schema.products.name, "%" + search + "%"));
    const rows = conditions.length
      ? await db.select().from(schema.products).where(and(...conditions))
      : await db.select().from(schema.products);
    return c.json({ products: rows.map(publicProduct) }, 200);
  })
  .get("/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const [product] = await db.select().from(schema.products).where(eq(schema.products.id, id));
    if (!product) return c.json({ error: "Not found" }, 404);
    const related = product.categoryId
      ? await db.select().from(schema.products).where(eq(schema.products.categoryId, product.categoryId)).limit(5)
      : [];
    return c.json({ product: publicProduct(product), related: related.filter((item) => item.id !== id).map(publicProduct) }, 200);
  });
