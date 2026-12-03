import { describe, expect, it } from "bun:test";
import {
  findKnownAvoidanceConflict,
  matchesCatalogueProduct,
  normaliseIngredientName,
} from "../src/api/lib/ai-cooking-utils";

describe("Beimma AI ingredient matching", () => {
  it("normalises accented and punctuated product names", () => {
    expect(normaliseIngredientName("Maïze Flour (2 kg)")).toBe("maizeflour2kg");
  });

  it("matches a catalogue label to a recipe ingredient", () => {
    expect(matchesCatalogueProduct("Fresh Green Bell Peppers", "bell peppers")).toBe(true);
    expect(matchesCatalogueProduct("Fresh Tilapia Fillet", "tilapia")).toBe(true);
  });

  it("does not accept a loosely related product", () => {
    expect(matchesCatalogueProduct("Cooking Oil", "onions")).toBe(false);
  });
});

describe("Beimma AI food exclusions", () => {
  it("flags an explicit peanut conflict", () => {
    expect(findKnownAvoidanceConflict("peanuts", ["Groundnut stew"])).toBe("Groundnut stew");
  });

  it("flags common milk and tree-nut ingredient labels", () => {
    expect(findKnownAvoidanceConflict("dairy", ["Fresh milk"])).toBe("Fresh milk");
    expect(findKnownAvoidanceConflict("tree nuts", ["Chopped cashews"])).toBe("Chopped cashews");
  });

  it("does not treat maize flour as wheat when gluten is avoided", () => {
    expect(findKnownAvoidanceConflict("gluten", ["Maize flour", "sukuma wiki"])).toBeNull();
  });

  it("does not invent an exclusion when the user supplied none", () => {
    expect(findKnownAvoidanceConflict(undefined, ["Eggs"])).toBeNull();
  });
});
