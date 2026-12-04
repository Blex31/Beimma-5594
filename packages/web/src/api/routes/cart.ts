import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, and } from "drizzle-orm";
import { getAuthenticatedCustomer } from "../auth";

const customerProduct = (product: typeof schema.products.$inferSelect | undefined) => {
  if (!product) return null;
  const { wholesalePrice: _internalWholesalePrice, ...safeProduct } = product;
  return safeProduct;
};

export const cart = new Hono()
  .get("/:sessionId", async (c) => {
    const customer = await getAuthenticatedCustomer(c.req.header("Authorization"));
    const wholesaleEnabled = customer?.accountType === "organisation" && customer.approvalStatus === "approved" && customer.wholesaleEnabled === true;
    const sessionId = c.req.param("sessionId");
    const items = await db.select().from(schema.cartItems).where(eq(schema.cartItems.sessionId, sessionId));
    const enriched = await Promise.all(items.map(async (item) => {
      const [product] = await db.select().from(schema.products).where(eq(schema.products.id, item.productId!));
      return { ...item, product: product ? { ...customerProduct(product), price: wholesaleEnabled && product.wholesalePrice !== null ? product.wholesalePrice : product.price } : null };
    }));
    const categoryIds = [...new Set(enriched.map((item) => item.product?.categoryId).filter(Boolean))] as number[];
    const cartProductIds = enriched.map((item) => item.product?.id);
    const allProducts = categoryIds.length
      ? await db.select().from(schema.products)
      : [];
    const suggestions = allProducts
      .filter((product) => categoryIds.includes(product.categoryId || -1) && !cartProductIds.includes(product.id))
      .slice(0, 4).map((product) => ({
        ...customerProduct(product),
        price: wholesaleEnabled && product.wholesalePrice !== null ? product.wholesalePrice : product.price,
      }));
    const subtotal = enriched.reduce((sum, item) => sum + (item.product?.price || 0) * item.quantity, 0);
    return c.json({ items: enriched, suggestions, subtotal }, 200);
  })
  .post("/:sessionId", async (c) => {
    const sessionId = c.req.param("sessionId");
    const body = await c.req.json();
    const productId = Number(body?.productId);
    const quantity = Number(body?.quantity ?? 1);
    if (!Number.isInteger(productId) || productId < 1 || !Number.isFinite(quantity) || quantity <= 0) {
      return c.json({ error: "Choose a valid product and quantity." }, 400);
    }
    const [product] = await db.select().from(schema.products).where(eq(schema.products.id, productId));
    if (!product) return c.json({ error: "Product not found." }, 404);
    const [existing] = await db.select().from(schema.cartItems)
      .where(and(eq(schema.cartItems.sessionId, sessionId), eq(schema.cartItems.productId, productId)));
    const nextQuantity = (existing?.quantity || 0) + quantity;
    if (nextQuantity > product.stock) return c.json({ error: "Only " + product.stock + " " + product.unit + " currently available." }, 409);
    if (existing) {
      await db.update(schema.cartItems).set({ quantity: nextQuantity }).where(eq(schema.cartItems.id, existing.id));
    } else {
      await db.insert(schema.cartItems).values({ sessionId, productId, quantity });
    }
    return c.json({ success: true }, 200);
  })
  .patch("/:sessionId/:itemId", async (c) => {
    const sessionId = c.req.param("sessionId");
    const itemId = Number(c.req.param("itemId"));
    const body = await c.req.json();
    const quantity = Number(body?.quantity);
    const [item] = await db.select().from(schema.cartItems)
      .where(and(eq(schema.cartItems.id, itemId), eq(schema.cartItems.sessionId, sessionId)));
    if (!item) return c.json({ error: "Cart item not found." }, 404);
    if (!Number.isFinite(quantity)) return c.json({ error: "Enter a valid quantity." }, 400);
    if (quantity <= 0) {
      await db.delete(schema.cartItems).where(eq(schema.cartItems.id, itemId));
      return c.json({ success: true }, 200);
    }
    const [product] = await db.select().from(schema.products).where(eq(schema.products.id, item.productId!));
    if (!product) return c.json({ error: "Product not found." }, 404);
    if (quantity > product.stock) return c.json({ error: "Only " + product.stock + " " + product.unit + " currently available." }, 409);
    await db.update(schema.cartItems).set({ quantity }).where(eq(schema.cartItems.id, itemId));
    return c.json({ success: true }, 200);
  })
  .delete("/:sessionId/:itemId", async (c) => {
    const sessionId = c.req.param("sessionId");
    const itemId = Number(c.req.param("itemId"));
    await db.delete(schema.cartItems).where(and(eq(schema.cartItems.id, itemId), eq(schema.cartItems.sessionId, sessionId)));
    return c.json({ success: true }, 200);
  })
  .delete("/:sessionId", async (c) => {
    await db.delete(schema.cartItems).where(eq(schema.cartItems.sessionId, c.req.param("sessionId")));
    return c.json({ success: true }, 200);
  });
