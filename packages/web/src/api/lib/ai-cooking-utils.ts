export function normaliseIngredientName(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
}

export function matchesCatalogueProduct(productName: string, ingredientName: string) {
  const product = normaliseIngredientName(productName);
  const ingredient = normaliseIngredientName(ingredientName);
  if (!product || !ingredient) return false;
  if (product === ingredient || product.includes(ingredient) || ingredient.includes(product)) return true;
  const tokens = ingredientName.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  return tokens.length > 0 && tokens.every((token) => product.includes(normaliseIngredientName(token)));
}

/**
 * A conservative name-level guard for common food exclusions. It is not an
 * allergen database and cannot certify that a product is allergen-free.
 */
export function findKnownAvoidanceConflict(avoidText: string | undefined, ingredientNames: string[]) {
  if (!avoidText?.trim()) return null;
  const avoid = avoidText.toLowerCase();
  const rules: Array<{ triggers: string[]; matches: string[] }> = [
    { triggers: ["peanut", "groundnut"], matches: ["peanut", "groundnut"] },
    { triggers: ["tree nut", "cashew", "almond", "walnut", "hazelnut", "pistachio"], matches: ["cashew", "almond", "walnut", "hazelnut", "pistachio", "macadamia"] },
    { triggers: ["milk", "dairy"], matches: ["milk", "cheese", "yoghurt", "yogurt", "butter", "cream", "ghee"] },
    { triggers: ["egg"], matches: ["egg"] },
    { triggers: ["shellfish", "prawn", "shrimp", "crab", "lobster"], matches: ["prawn", "shrimp", "crab", "lobster", "shellfish"] },
    { triggers: ["fish"], matches: ["fish", "tilapia", "omena", "sardine", "samaki"] },
    { triggers: ["wheat", "gluten"], matches: ["wheat", "gluten", "bread", "chapati", "pasta"] },
    { triggers: ["soy", "soya"], matches: ["soy", "soya"] },
  ];
  const blocked = rules
    .filter((rule) => rule.triggers.some((trigger) => avoid.includes(trigger)))
    .flatMap((rule) => rule.matches.map(normaliseIngredientName));
  return ingredientNames.find((name) => {
    const candidate = normaliseIngredientName(name);
    return blocked.some((term) => candidate.includes(term));
  }) || null;
}
