import { Hono } from "hono";
import { db } from "../database";
import * as schema from "../database/schema";
import { eq, and, gte, lte } from "drizzle-orm";
import { getAuthenticatedCustomer } from "../auth";

// Never expose wholesalePrice itself. Only approved organisations with the
// explicit entitlement receive the wholesale amount in the public price field.
const customerProduct = (
  product: typeof schema.products.$inferSelect,
  wholesaleEnabled: boolean,
  categoryName: string | null = null
) => {
  const { wholesalePrice, ...safeProduct } = product;
  return {
    ...safeProduct,
    price: wholesaleEnabled && wholesalePrice !== null ? wholesalePrice : safeProduct.price,
    categoryName,
  };
};

async function hasWholesaleAccess(authorization?: string) {
  const customer = await getAuthenticatedCustomer(authorization);
  return customer?.accountType === "organisation" &&
    customer.approvalStatus === "approved" &&
    customer.wholesaleEnabled === true;
}

export const products = new Hono()
  .get("/", async (c) => {
    const wholesaleEnabled = await hasWholesaleAccess(c.req.header("Authorization"));
    const categoryId = c.req.query("categoryId");
    const search = c.req.query("search")?.trim().toLowerCase();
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

    const categories = await db.select().from(schema.categories);
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const rows = conditions.length
      ? await db.select().from(schema.products).where(and(...conditions))
      : await db.select().from(schema.products);

    const enriched = rows.map((product) =>
      customerProduct(
        product,
        wholesaleEnabled,
        product.categoryId ? categoryNames.get(product.categoryId) ?? null : null
      )
    );
    const filtered = search
      ? enriched.filter((product) =>
          product.name.toLowerCase().includes(search) ||
          (product.description || "").toLowerCase().includes(search) ||
          (product.categoryName || "").toLowerCase().includes(search)
        )
      : enriched;

    return c.json({ products: filtered }, 200);
  })
  .get("/:id", async (c) => {
    const wholesaleEnabled = await hasWholesaleAccess(c.req.header("Authorization"));
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id <= 0) return c.json({ error: "Not found" }, 404);

    const [product] = await db.select().from(schema.products).where(eq(schema.products.id, id));
    if (!product) return c.json({ error: "Not found" }, 404);

    const categories = await db.select().from(schema.categories);
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const categoryName = product.categoryId ? categoryNames.get(product.categoryId) ?? null : null;
    const related = product.categoryId
      ? await db.select().from(schema.products).where(eq(schema.products.categoryId, product.categoryId)).limit(5)
      : [];

    return c.json({
      product: customerProduct(product, wholesaleEnabled, categoryName),
      related: related
        .filter((item) => item.id !== id)
        .map((item) => customerProduct(
          item,
          wholesaleEnabled,
          item.categoryId ? categoryNames.get(item.categoryId) ?? null : null
        )),
    }, 200);
  });
