import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Package,
  RefreshCw,
  RotateCcw,
  Truck,
  XCircle,
} from "lucide-react";
import { api, getSessionId } from "../lib/api";

export interface OrderItemSnapshot {
  name?: string;
  image?: string;
  unit?: string;
}

export interface OrderLineItem {
  id: number;
  orderId: number | null;
  productId: number | null;
  productSnapshot: string | null;
  quantity: number;
  price: number;
}

export interface OrderRecord {
  id: number;
  userId: string;
  status: string;
  total: number;
  subtotal: number;
  deliveryFee: number;
  discount: number | null;
  promoCode: string | null;
  addressSnapshot: string | null;
  createdAt: string | Date | null;
  items?: OrderLineItem[];
}

type FilterTab = "all" | "active" | "delivered" | "cancelled";

const ACTIVE_STATUSES = ["pending", "confirmed", "preparing", "out_for_delivery"];

const STATUS_META: Record<
  string,
  { label: string; colorClass: string; Icon: typeof Clock }
> = {
  pending: {
    label: "Pending",
    colorClass: "text-amber-700",
    Icon: Clock,
  },
  confirmed: {
    label: "Confirmed",
    colorClass: "text-sky-700",
    Icon: CheckCircle2,
  },
  preparing: {
    label: "Preparing",
    colorClass: "text-amber-700",
    Icon: Package,
  },
  out_for_delivery: {
    label: "Out for delivery",
    colorClass: "text-indigo-700",
    Icon: Truck,
  },
  delivered: {
    label: "Delivered",
    colorClass: "text-[#23676A]",
    Icon: CheckCircle2,
  },
  cancelled: {
    label: "Cancelled",
    colorClass: "text-red-700",
    Icon: XCircle,
  },
};

function safeParseJson<T = Record<string, unknown>>(
  raw: string | null | undefined
): T | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as T) : null;
  } catch {
    return null;
  }
}

function formatOrderDate(raw: string | Date | null | undefined): string {
  if (!raw) return "Date unavailable";
  const date = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCurrency(amount: number | null | undefined): string {
  const value = Number(amount ?? 0);
  return `KES ${value.toLocaleString("en-KE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

function OrderItemThumb({
  snapshot,
}: {
  snapshot: OrderItemSnapshot | null;
}) {
  const [failed, setFailed] = useState(false);
  const src = snapshot?.image?.trim() || "";

  if (!src || failed) {
    return (
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E6F2EF] text-[#23676A]"
        aria-hidden="true"
      >
        <Package size={16} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={snapshot?.name || "Ordered item"}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover bg-slate-50"
    />
  );
}

export interface OrderHistoryProps {
  userId?: string;
  limit?: number;
  compact?: boolean;
  showHeader?: boolean;
  showFilters?: boolean;
  title?: string;
}

export function OrderHistory({
  userId = "guest",
  limit,
  compact = false,
  showHeader = true,
  showFilters = true,
  title = "Order History",
}: OrderHistoryProps) {
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
  const [reorderNotice, setReorderNotice] = useState<{
    orderId: number;
    message: string;
    added: boolean;
  } | null>(null);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["orders", userId],
    queryFn: async () => {
      const res = await api.orders.$get({ query: { userId } });
      if (!res.ok) {
        throw new Error("Could not load your order history.");
      }
      return res.json();
    },
  });

  const reorder = useMutation({
    mutationFn: async ({
      orderId,
      items,
    }: {
      orderId: number;
      items: OrderLineItem[];
    }) => {
      let addedCount = 0;
      for (const item of items) {
        if (!item.productId) continue;
        const res = await api.cart[":sessionId"].$post({
          param: { sessionId },
          json: { productId: item.productId, quantity: item.quantity },
        });
        if (res.ok) addedCount += 1;
      }
      return { orderId, addedCount };
    },
    onSuccess: ({ orderId, addedCount }) => {
      queryClient.invalidateQueries({ queryKey: ["cart", sessionId] });
      setReorderNotice({
        orderId,
        added: addedCount > 0,
        message:
          addedCount > 0
            ? `Added items from Order #${orderId} to your cart.`
            : `Items from Order #${orderId} are currently out of stock.`,
      });
    },
  });

  const allOrders: OrderRecord[] = useMemo(
    () => (Array.isArray(data?.orders) ? (data.orders as OrderRecord[]) : []),
    [data]
  );

  const counts = useMemo(() => {
    let active = 0;
    let delivered = 0;
    let cancelled = 0;
    for (const order of allOrders) {
      if (ACTIVE_STATUSES.includes(order.status)) active += 1;
      else if (order.status === "delivered") delivered += 1;
      else if (order.status === "cancelled") cancelled += 1;
    }
    return {
      all: allOrders.length,
      active,
      delivered,
      cancelled,
    };
  }, [allOrders]);

  const filteredOrders = useMemo(() => {
    const base = allOrders.filter((order) => {
      if (activeTab === "active") return ACTIVE_STATUSES.includes(order.status);
      if (activeTab === "delivered") return order.status === "delivered";
      if (activeTab === "cancelled") return order.status === "cancelled";
      return true;
    });
    return typeof limit === "number" && limit > 0 ? base.slice(0, limit) : base;
  }, [allOrders, activeTab, limit]);

  return (
    <section
      aria-labelledby="order-history-heading"
      className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
    >
      {showHeader && (
        <div
          className={`flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 ${
            compact ? "px-5 py-4" : "px-6 py-5"
          }`}
        >
          <div>
            <h2
              id="order-history-heading"
              className={`${
                compact ? "text-base" : "text-xl"
              } font-semibold text-slate-900`}
            >
              {title}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              <span className="tabular-nums">{allOrders.length}</span>{" "}
              {allOrders.length === 1 ? "past order" : "past orders"} placed
            </p>
          </div>

          <div className="flex items-center gap-3">
            {showFilters && allOrders.length > 0 && (
              <div
                role="tablist"
                aria-label="Filter orders by status"
                className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
              >
                {(
                  [
                    { id: "all", label: "All", count: counts.all },
                    { id: "active", label: "Active", count: counts.active },
                    {
                      id: "delivered",
                      label: "Delivered",
                      count: counts.delivered,
                    },
                    {
                      id: "cancelled",
                      label: "Cancelled",
                      count: counts.cancelled,
                    },
                  ] as const
                ).map((tab) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.id)}
                      className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              aria-label="Refresh order history"
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                size={13}
                className={isFetching ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>
        </div>
      )}

      {reorderNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-[#E6F2EF] px-6 py-3 text-xs font-medium text-[#23676A]"
        >
          <span>{reorderNotice.message}</span>
          {reorderNotice.added && (
            <Link
              to="/cart"
              className="whitespace-nowrap shrink-0 font-semibold underline hover:text-slate-900"
            >
              View cart
            </Link>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="divide-y divide-slate-100" aria-busy="true">
          {[...Array(compact ? 3 : 4)].map((_, i) => (
            <div key={i} className="p-5 sm:px-6 animate-pulse">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-40 rounded bg-slate-100" />
                  <div className="h-3 w-56 rounded bg-slate-100" />
                </div>
                <div className="h-5 w-20 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="px-6 py-12 text-center">
          <XCircle size={28} className="mx-auto mb-3 text-red-600" />
          <p className="text-sm font-semibold text-slate-900">
            Unable to load orders
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {error instanceof Error
              ? error.message
              : "Please check your connection and try again."}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#23676A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1b5255] transition-colors cursor-pointer"
          >
            <RefreshCw size={13} />
            Try again
          </button>
        </div>
      ) : allOrders.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <Package
            size={32}
            className="mx-auto mb-3 text-[#38A3A5]"
            aria-hidden="true"
          />
          <h3 className="text-base font-semibold text-slate-900">
            No orders yet
          </h3>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">
            When you place an order, its status, date, and total will appear
            here.
          </p>
          <Link
            to="/products"
            className="mt-5 inline-flex items-center justify-center rounded-lg bg-[#23676A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1b5255] transition-colors"
          >
            Browse produce
          </Link>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-900">
            No matching orders
          </p>
          <p className="mt-1 text-xs text-slate-500">
            There are no orders with the selected status.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className="mt-4 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Show all orders
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {filteredOrders.map((order) => {
            const meta = STATUS_META[order.status] ?? {
              label: order.status.replaceAll("_", " "),
              colorClass: "text-slate-700",
              Icon: Clock,
            };
            const StatusIcon = meta.Icon;
            const items = order.items ?? [];
            const totalUnits = items.reduce(
              (sum, item) => sum + Number(item.quantity || 0),
              0
            );
            const isExpanded = expandedOrderId === order.id;
            const isActive = ACTIVE_STATUSES.includes(order.status);

            return (
              <li
                key={order.id}
                className={`${
                  compact ? "px-5 py-4" : "px-6 py-5"
                } transition-colors hover:bg-slate-50/70`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-sm font-semibold text-slate-900 tabular-nums">
                        Order #{order.id}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.colorClass}`}
                      >
                        <StatusIcon size={13} aria-hidden="true" />
                        {meta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <time
                        dateTime={
                          order.createdAt
                            ? new Date(order.createdAt).toISOString()
                            : undefined
                        }
                        className="tabular-nums"
                      >
                        {formatOrderDate(order.createdAt)}
                      </time>
                      {items.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {items.length}{" "}
                            {items.length === 1 ? "item" : "items"}
                            {totalUnits > 0 ? ` (${totalUnits} units)` : ""}
                          </span>
                        </>
                      )}
                      {order.promoCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-600">
                            {order.promoCode}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-slate-500">Total</p>
                      <p className="text-base font-bold text-[#23676A] tabular-nums">
                        {formatCurrency(order.total)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {!compact && items.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOrderId(isExpanded ? null : order.id)
                          }
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          {isExpanded ? "Hide items" : "Items"}
                          {isExpanded ? (
                            <ChevronUp size={13} />
                          ) : (
                            <ChevronDown size={13} />
                          )}
                        </button>
                      )}

                      {order.status === "delivered" && items.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            reorder.mutate({ orderId: order.id, items })
                          }
                          disabled={reorder.isPending}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#E6F2EF] px-3 py-2 text-xs font-semibold text-[#23676A] hover:bg-[#d5ebe6] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw size={13} />
                          {reorder.isPending &&
                          reorder.variables?.orderId === order.id
                            ? "Adding…"
                            : "Reorder"}
                        </button>
                      )}

                      <Link
                        to={`/track/${order.id}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg bg-[#23676A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1b5255] transition-colors"
                      >
                        {isActive ? "Track" : "Details"}
                        <ChevronRight size={13} />
                      </Link>
                    </div>
                  </div>
                </div>

                {!compact && items.length > 0 && !isExpanded && (
                  <div className="mt-3 flex items-center gap-2">
                    {items.slice(0, 4).map((item) => {
                      const snap = safeParseJson<OrderItemSnapshot>(
                        item.productSnapshot
                      );
                      return (
                        <OrderItemThumb key={item.id} snapshot={snap} />
                      );
                    })}
                    {items.length > 4 && (
                      <span className="text-xs font-medium text-slate-500 tabular-nums">
                        +{items.length - 4} more
                      </span>
                    )}
                  </div>
                )}

                {!compact && isExpanded && items.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <div className="space-y-2">
                      {items.map((item) => {
                        const snap = safeParseJson<OrderItemSnapshot>(
                          item.productSnapshot
                        );
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 text-sm"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <OrderItemThumb snapshot={snap} />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">
                                  {snap?.name ||
                                    `Product #${item.productId ?? item.id}`}
                                </p>
                                <p className="text-xs text-slate-500 tabular-nums">
                                  {item.quantity}{" "}
                                  {snap?.unit ? snap.unit : "units"} ×{" "}
                                  {formatCurrency(item.price)}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(item.price * item.quantity)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 tabular-nums">
                      <span>
                        Subtotal {formatCurrency(order.subtotal)} · Delivery{" "}
                        {formatCurrency(order.deliveryFee)}
                        {order.discount && order.discount > 0
                          ? ` · Discount -${formatCurrency(order.discount)}`
                          : ""}
                      </span>
                      <span className="font-semibold text-slate-900">
                        Total {formatCurrency(order.total)}
                      </span>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
