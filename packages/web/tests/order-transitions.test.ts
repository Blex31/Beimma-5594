import { describe, expect, it } from "bun:test";
import { canTransitionOrderStatus, isOrderStatus } from "../src/api/lib/order-transitions";

describe("order status transitions", () => {
  it("allows delivery orders to move from preparing to out for delivery", () => {
    expect(canTransitionOrderStatus("preparing", "out_for_delivery", "delivery")).toBe(true);
  });

  it("allows pickup orders to become ready for collection", () => {
    expect(canTransitionOrderStatus("preparing", "ready_for_pickup", "pickup")).toBe(true);
  });

  it("prevents pickup orders from entering delivery status", () => {
    expect(canTransitionOrderStatus("preparing", "out_for_delivery", "pickup")).toBe(false);
  });

  it("prevents delivery orders from entering pickup status", () => {
    expect(canTransitionOrderStatus("preparing", "ready_for_pickup", "delivery")).toBe(false);
  });

  it("allows the handover step from the matching fulfilment state", () => {
    expect(canTransitionOrderStatus("ready_for_pickup", "delivered", "pickup")).toBe(true);
    expect(canTransitionOrderStatus("out_for_delivery", "delivered", "delivery")).toBe(true);
  });

  it("does not allow skipping states or reopening closed orders", () => {
    expect(canTransitionOrderStatus("pending", "delivered", "delivery")).toBe(false);
    expect(canTransitionOrderStatus("cancelled", "confirmed", "delivery")).toBe(false);
    expect(canTransitionOrderStatus("delivered", "preparing", "pickup")).toBe(false);
  });

  it("recognises only supported order statuses", () => {
    expect(isOrderStatus("ready_for_pickup")).toBe(true);
    expect(isOrderStatus("in_transit")).toBe(false);
  });
});
