import { describe, expect, it } from "bun:test";
import { measuredPackSize, requiredProductUnits, roundedQuantity } from "../src/api/lib/pack-units";

describe("measured catalogue pack conversion", () => {
  it("converts recipe kilograms to 500g sale packs", () => {
    expect(requiredProductUnits("500g", "kg", 1.5)).toBe(3);
  });

  it("converts recipe litres to millilitre sale packs", () => {
    expect(requiredProductUnits("500 ml", "litre", 1.1)).toBe(3);
  });

  it("rounds fractional pack counts up", () => {
    expect(requiredProductUnits("750ml", "litre", 1.2)).toBe(2);
  });

  it("normalises plural same-unit quantities", () => {
    expect(requiredProductUnits("bunches", "bunch", 1.2)).toBe(2);
    expect(roundedQuantity(1.2, "piece")).toBe(2);
  });

  it("does not guess conversions for unknown units", () => {
    expect(requiredProductUnits("tray", "piece", 30)).toBeNull();
    expect(requiredProductUnits("bunch", "kg", 2)).toBeNull();
  });

  it("rejects malformed and zero pack sizes", () => {
    expect(measuredPackSize("500g")).toEqual({ baseUnit: "kg", amount: 0.5 });
    expect(measuredPackSize("0ml")).toBeNull();
    expect(measuredPackSize("unknown")).toBeNull();
    expect(requiredProductUnits("500g", "kg", 0)).toBeNull();
  });
});
