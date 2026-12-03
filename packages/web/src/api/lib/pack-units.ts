const unitAliases: Record<string, string> = {
  bunches: "bunch", pieces: "piece", litres: "litre", liter: "litre", liters: "litre", packs: "pack",
};

export const canonicalUnit = (unit: string) =>
  unitAliases[unit.trim().toLowerCase()] || unit.trim().toLowerCase();

export function roundedQuantity(value: number, unit: string) {
  return unit === "bunch" || unit === "piece" || unit === "pack"
    ? Math.ceil(value)
    : Number(value.toFixed(unit === "kg" ? 3 : 2));
}

export function measuredPackSize(unit: string): { baseUnit: "kg" | "litre"; amount: number } | null {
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

/** Returns how many catalogue sale units are needed to satisfy a recipe quantity. */
export function requiredProductUnits(productUnit: string, ingredientUnit: string, required: number): number | null {
  if (!Number.isFinite(required) || required <= 0) return null;
  const product = canonicalUnit(productUnit);
  const ingredient = canonicalUnit(ingredientUnit);
  if (product === ingredient) return roundedQuantity(required, ingredient);
  const pack = measuredPackSize(productUnit);
  if (!pack || pack.baseUnit !== ingredient || !["kg", "litre"].includes(ingredient)) return null;
  return Math.ceil(required / pack.amount - 1e-9);
}
