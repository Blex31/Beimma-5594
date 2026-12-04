import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Layout } from "../components/Layout";
import { getStoredCustomer } from "../lib/customer-auth";
import { useParams, Link } from "wouter";

import { Phone, Star, Package, Truck, CheckCircle, Clock, ChefHat, Store, MapPin } from "lucide-react";

const STATUS_STEPS = [
  { key: "confirmed", label: "Order Confirmed", icon: <CheckCircle size={16} />, color: "#38A3A5" },
  { key: "preparing", label: "Preparing Order", icon: <ChefHat size={16} />, color: "#FFDA63" },
  { key: "out_for_delivery", label: "Out for Delivery", icon: <Truck size={16} />, color: "#0284c7" },
  { key: "delivered", label: "Delivered!", icon: <Package size={16} />, color: "#38A3A5" },
];

export default function TrackPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const customer = getStoredCustomer();
  const { data, isLoading } = useQuery({
    queryKey: ["order", id],
    queryFn: async () => (await api.orders[":id"].$get({ param: { id } })).json(),
    refetchInterval: 5000,
  });

  if (isLoading) {
    return (
      <Layout>
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 rounded-full border-2 border-green-500 border-t-transparent animate-spin" />
        </div>
      </Layout>
    );
  }

  if (!data?.order) {
    return (
      <Layout>
        <div className="text-center py-20">
          <div className="text-5xl mb-4">❓</div>
          <p className="text-gray-500">Order not found</p>
          <Link to="/orders"><button className="btn-primary mt-4">View Orders</button></Link>
        </div>
      </Layout>
    );
  }

  const { order, rider, items } = data;
  const paymentStatusQ = useQuery({
    queryKey: ["mpesa-status", id],
    queryFn: async () => {
      const response = await api.payments.mpesa.status[":orderId"].$get({ param: { orderId: String(id) } });
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not load payment status.");
      return payload;
    },
    enabled: !!order && String(order.paymentMethod || "").startsWith("mpesa"),
    refetchInterval: query => ["paid", "failed", "review_required"].includes(String((query.state.data as any)?.paymentStatus)) ? false : 10000,
  });
  const checkMpesa = useMutation({
    mutationFn: async () => {
      const response = await api.payments.mpesa.query.$post({ json: { orderId: order.id } as any });
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not check with Safaricom.");
      return payload;
    },
    onSuccess: async (payload: any) => {
      await queryClient.invalidateQueries({ queryKey: ["mpesa-status", id] });
      await queryClient.invalidateQueries({ queryKey: ["order", id] });
      window.alert(payload.status === "paid" ? "Safaricom confirmed the M-Pesa payment." : payload.status === "failed" ? "Safaricom reports that the payment did not complete. You can retry M-Pesa." : "Safaricom is still processing this payment. Check again shortly.");
    },
  });
  const retryMpesa = useMutation({
    mutationFn: async () => {
      const response = await api.payments.mpesa["stk-push"].$post({ json: { orderId: order.id, phoneNumber: customer?.phone || "" } as any });
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not start another M-Pesa prompt.");
      return payload;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["mpesa-status", id] });
      await queryClient.invalidateQueries({ queryKey: ["order", id] });
      window.alert("M-Pesa prompt sent. Enter your PIN on your phone.");
    },
  });
  const pickupSteps = [
    { key: "confirmed", label: "Order Confirmed", icon: <CheckCircle size={16} />, color: "#38A3A5" },
    { key: "preparing", label: "Preparing Groceries", icon: <ChefHat size={16} />, color: "#FFDA63" },
    { key: "ready_for_pickup", label: "Ready for Collection", icon: <Store size={16} />, color: "#0f766e" },
    { key: "delivered", label: "Collected", icon: <Package size={16} />, color: "#38A3A5" },
  ];
  const statusSteps = order.fulfilmentType === "pickup" ? pickupSteps : STATUS_STEPS;
  const currentStepIdx = statusSteps.findIndex(s => s.key === order.status);

  return (
    <Layout>
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Order #{order.id}</h1>
            <p className="text-gray-500 text-sm">Placed {new Date(order.createdAt).toLocaleDateString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
          </div>

        </div>

        {/* Status Steps */}
        <div className="card p-5 mb-5">
          <h3 className="font-bold text-gray-900 mb-4">Order Status</h3>
          <div className="space-y-4">
            {statusSteps.map((step, i) => {
              const isDone = i <= currentStepIdx;
              const isCurrent = i === currentStepIdx;
              return (
                <div key={step.key} className="flex items-center gap-4">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all"
                    style={{ background: isDone ? step.color : "#f3f4f6", color: isDone ? "white" : "#9ca3af" }}>
                    {step.icon}
                  </div>
                  <div className="flex-1">
                    <p className={`text-sm font-semibold ${isDone ? "text-gray-900" : "text-gray-400"}`}>{step.label}</p>
                    {isCurrent && <p className="text-xs text-green-600 font-medium">In progress...</p>}
                  </div>
                  {isDone && <CheckCircle size={16} style={{ color: step.color }} />}
                </div>
              );
            })}
          </div>
        </div>

        <div className="card mb-5 p-5">
          <h3 className="mb-3 font-bold text-gray-900">Payment</h3>
          {order.paymentMethod === "cash_on_delivery" ? <p className="text-sm text-slate-600">Cash on delivery / collection. Payment has not been recorded yet.</p> : <>
            <p className="text-sm font-semibold text-slate-800">{String(paymentStatusQ.data?.paymentStatus || order.paymentStatus).replaceAll("_"," ")}</p>
            {paymentStatusQ.data?.transaction?.status === "pending" && <p className="mt-1 text-xs text-slate-500">M-Pesa prompt sent to {paymentStatusQ.data.transaction.phoneNumber || "your phone"}. Enter your M-Pesa PIN to complete payment.</p>}
            {(paymentStatusQ.data?.paymentStatus === "pending" || (paymentStatusQ.data?.paymentStatus === "review_required" && paymentStatusQ.data?.transaction?.canCheckProviderStatus)) && <div className="mt-3">
              <button type="button" disabled={checkMpesa.isPending} onClick={()=>checkMpesa.mutate()} className="rounded-xl border border-[#23676A] px-4 py-2.5 text-sm font-semibold text-[#23676A] disabled:opacity-50">{checkMpesa.isPending ? "Checking with Safaricom…" : "Check M-Pesa status"}</button>
              {checkMpesa.isError && <p role="alert" className="mt-2 text-xs text-red-600">{(checkMpesa.error as Error).message}</p>}
            </div>}
            {paymentStatusQ.data?.transaction?.receiptNumber && <p className="mt-2 text-sm font-semibold text-emerald-700">M-Pesa receipt: {paymentStatusQ.data.transaction.receiptNumber}</p>}
            {paymentStatusQ.data?.paymentStatus === "review_required" && <p className="mt-2 text-xs text-amber-700">Safaricom reported a payment that needs manual verification. Please contact Beimma support and quote order #{order.id}.</p>}
            {paymentStatusQ.data?.paymentStatus === "failed" && <div className="mt-3">
              <p className="mb-2 text-xs text-red-600">The M-Pesa payment did not complete. Your order is still saved.</p>
              {retryMpesa.isError && <p className="mb-2 text-xs text-red-600">{(retryMpesa.error as Error).message}</p>}
              <button type="button" disabled={retryMpesa.isPending || !customer?.phone} onClick={()=>retryMpesa.mutate()} className="rounded-xl bg-[#23676A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{retryMpesa.isPending ? "Sending prompt…" : "Retry M-Pesa"}</button>
            </div>}
            {paymentStatusQ.isError && <p className="mt-2 text-xs text-red-600">Payment status could not be refreshed. Your order is still in your account.</p>}
          </>}
        </div>

        {order.fulfilmentType === "pickup" && (
          <div className="card mb-5 rounded-2xl border border-[#B5DDDA] bg-white p-5">
            <h3 className="mb-3 flex items-center gap-2 font-bold text-gray-900"><Store size={18} className="text-[#38A3A5]"/> Collection details</h3>
            <p className="font-semibold text-slate-900">{pickupPoint?.name || "Beimma pickup point"}</p>
            <p className="mt-1 flex items-start gap-2 text-sm text-slate-500"><MapPin size={15} className="mt-0.5 shrink-0"/>{pickupPoint ? [pickupPoint.address,pickupPoint.area,pickupPoint.town,pickupPoint.county].filter(Boolean).join(", ") : "Pickup location details will appear here."}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Collection date</p><p className="mt-1 font-semibold">{order.pickupDate || "To be confirmed"}</p></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Time slot</p><p className="mt-1 font-semibold">{order.pickupSlot || "To be confirmed"}</p></div>
            </div>
            {order.collectionCode && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center"><p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Your collection code</p><p className="mt-1 font-mono text-3xl font-bold tracking-[0.25em] text-emerald-900">{order.collectionCode}</p><p className="mt-1 text-xs text-emerald-700">Show this code to Beimma staff when you collect your groceries.</p></div>}
            {!order.collectionCode && <p className="mt-3 text-xs text-slate-500">Your collection code will appear here when your groceries are ready for collection.</p>}
          </div>
        )}

        {/* Rider info */}
        {order.fulfilmentType !== "pickup" && rider && order.status !== "delivered" && (
          <div className="card p-5 mb-5 flex items-center gap-4 animate-fade-up">
            <div className="w-12 h-12 rounded-full flex items-center justify-center text-xl" style={{ background: "#E6F2EF" }}>
              🏍️
            </div>
            <div className="flex-1">
              <p className="font-bold text-gray-900">{rider.name}</p>
              <div className="flex items-center gap-1 text-sm text-gray-500">
                <Star size={12} fill="#f59e0b" color="#f59e0b" />
                <span>{rider.rating}</span>
                <span className="mx-1">·</span>
                <span>{rider.vehicleType}</span>
                <span className="mx-1">·</span>
                <span>{rider.vehiclePlate}</span>
              </div>
            </div>
            <a href={`tel:${rider.phone}`}>
              <button className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "#E6F2EF" }}>
                <Phone size={18} style={{ color: "#38A3A5" }} />
              </button>
            </a>
          </div>
        )}

        {/* Order items */}
        <div className="card p-5 mb-5">
          <h3 className="font-bold text-gray-900 mb-3">Items Ordered</h3>
          <div className="space-y-2">
            {items?.map((item: any) => {
              let snap: any = {};
              try {
                snap = item.productSnapshot ? JSON.parse(item.productSnapshot) : {};
              } catch {
                snap = {};
              }
              return (
                <div key={item.id} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white" style={{ background: "#38A3A5" }}>
                      {item.quantity}
                    </span>
                    <span className="text-gray-700">{snap.name || `Product #${item.productId}`}</span>
                  </div>
                  <span className="font-medium text-gray-900">KES {(item.price * item.quantity).toFixed(0)}</span>
                </div>
              );
            })}
          </div>
          <div className="border-t mt-3 pt-3 space-y-1 text-sm">
            <div className="flex justify-between text-gray-500"><span>Subtotal</span><span>KES {order.subtotal?.toFixed(0)}</span></div>
            <div className="flex justify-between text-gray-500"><span>Delivery</span><span>KES {order.deliveryFee?.toFixed(0)}</span></div>
            {order.discount > 0 && <div className="flex justify-between text-green-700"><span>Discount</span><span>-KES {order.discount?.toFixed(0)}</span></div>}
            <div className="flex justify-between font-bold text-base pt-1 border-t"><span>Total</span><span style={{ color: "#38A3A5" }}>KES {order.total?.toFixed(0)}</span></div>
          </div>
        </div>

        <Link to="/orders">
          <button className="btn-outline w-full">View All Orders</button>
        </Link>
      </div>
    </Layout>
  );
}
