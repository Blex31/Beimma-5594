import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { desc, eq } from "drizzle-orm";

export const reviews = new Hono()
  .get("/product/:productId", async (c) => {
    const productId = Number(c.req.param("productId"));
    if (!Number.isInteger(productId) || productId <= 0) return c.json({ error: "Invalid product id." }, 400);
    const [product] = await db.select({ id: schema.products.id }).from(schema.products)
      .where(eq(schema.products.id, productId));
    if (!product) return c.json({ error: "Product not found." }, 404);

    const productReviews = await db.select().from(schema.reviews)
      .where(eq(schema.reviews.productId, productId))
      .orderBy(desc(schema.reviews.createdAt));
    return c.json({ reviews: productReviews, canReview: false, existingReview: null }, 200);
  })
  .post("/", async (c) => {
    // Do not trust a caller-supplied userId to establish verified-purchase status.
    // Enable review submission only after customer authentication and order ownership checks exist.
    return c.json({ error: "Review submission will be enabled after customer accounts are available." }, 403);
  });
