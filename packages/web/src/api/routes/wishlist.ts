import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, and, desc } from "drizzle-orm";

export const wishlist = new Hono()
  .get("/:sessionId", async (c) => {
    const sessionId = c.req.param("sessionId").trim();
    if (!sessionId || sessionId.length > 160) return c.json({ error: "Invalid session id." }, 400);

    const rows = await db.select().from(schema.wishlistItems)
      .where(eq(schema.wishlistItems.sessionId, sessionId))
      .orderBy(desc(schema.wishlistItems.createdAt));

    const allCategories = await db.select().from(schema.categories);
    const categoryNames = new Map(allCategories.map((category) => [category.id, category.name]));
    const items = await Promise.all(rows.map(async (item) => {
      const [product] = await db.select().from(schema.products).where(eq(schema.products.id, item.productId));
      if (!product) return null;
      const { wholesalePrice: _internalWholesalePrice, ...publicProduct } = product;
      return {
        ...item,
        product: {
          ...publicProduct,
          categoryName: product.categoryId ? categoryNames.get(product.categoryId) ?? null : null,
        },
      };
    }));
    return c.json({ items: items.filter(Boolean) }, 200);
  })
  .post("/:sessionId/toggle", async (c) => {
    const sessionId = c.req.param("sessionId").trim();
    const body = await c.req.json();
    const productId = Number(body?.productId);
    if (!sessionId || sessionId.length > 160 || !Number.isInteger(productId) || productId <= 0) {
      return c.json({ error: "Invalid session id or product id." }, 400);
    }
    const [product] = await db.select({ id: schema.products.id }).from(schema.products)
      .where(eq(schema.products.id, productId));
    if (!product) return c.json({ error: "Product not found." }, 404);

    const [existing] = await db.select().from(schema.wishlistItems).where(and(
      eq(schema.wishlistItems.sessionId, sessionId),
      eq(schema.wishlistItems.productId, productId)
    ));
    if (existing) {
      await db.delete(schema.wishlistItems).where(eq(schema.wishlistItems.id, existing.id));
      return c.json({ saved: false }, 200);
    }
    await db.insert(schema.wishlistItems).values({ sessionId, productId });
    return c.json({ saved: true }, 201);
  })
  .delete("/:sessionId/:productId", async (c) => {
    const sessionId = c.req.param("sessionId").trim();
    const productId = Number(c.req.param("productId"));
    if (!sessionId || sessionId.length > 160 || !Number.isInteger(productId) || productId <= 0) {
      return c.json({ error: "Invalid parameters." }, 400);
    }
    await db.delete(schema.wishlistItems).where(and(
      eq(schema.wishlistItems.sessionId, sessionId),
      eq(schema.wishlistItems.productId, productId)
    ));
    return c.json({ success: true }, 200);
  });
