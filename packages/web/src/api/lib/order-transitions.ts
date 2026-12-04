export const VALID_ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "out_for_delivery",
  "ready_for_pickup",
  "delivered",
  "cancelled",
] as const;

export type OrderStatus = typeof VALID_ORDER_STATUSES[number];
export type FulfilmentType = "delivery" | "pickup";

export function isOrderStatus(value: string): value is OrderStatus {
  return (VALID_ORDER_STATUSES as readonly string[]).includes(value);
}

export function canTransitionOrderStatus(
  current: string,
  next: string,
  fulfilmentType: FulfilmentType | string,
): boolean {
  const allowed: Record<string, readonly string[]> = {
    pending: ["confirmed", "cancelled"],
    confirmed: ["preparing", "cancelled"],
    preparing: fulfilmentType === "pickup"
      ? ["ready_for_pickup", "cancelled"]
      : ["out_for_delivery", "cancelled"],
    ready_for_pickup: ["delivered"],
    out_for_delivery: ["delivered"],
    delivered: [],
    cancelled: [],
  };
  return isOrderStatus(next) && (allowed[current] || []).includes(next);
}
