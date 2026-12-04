import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { getCustomerProfile } from "../../lib/customer-auth";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, MapPin, Package, Store, Truck } from "lucide-react-native";

const DELIVERY_STEPS = [
  { key: "pending", icon: "🛒", label: "Order Placed" },
  { key: "confirmed", icon: "✅", label: "Confirmed" },
  { key: "preparing", icon: "📦", label: "Preparing Groceries" },
  { key: "out_for_delivery", icon: "🚚", label: "Out for Delivery" },
  { key: "delivered", icon: "🎉", label: "Delivered" },
];
const PICKUP_STEPS = [
  { key: "pending", icon: "🛒", label: "Order Placed" },
  { key: "confirmed", icon: "✅", label: "Confirmed" },
  { key: "preparing", icon: "📦", label: "Preparing Groceries" },
  { key: "ready_for_pickup", icon: "🏪", label: "Ready for Collection" },
  { key: "delivered", icon: "🎉", label: "Collected" },
];

function formatAddress(snapshot?: string | null) {
  if (!snapshot) return "Delivery address saved with this order";
  try {
    const value = JSON.parse(snapshot);
    return [value.street, value.area, value.city].filter(Boolean).join(", ");
  } catch {
    return "Delivery address saved with this order";
  }
}

export default function TrackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const customer = getCustomerProfile();
  const query = useQuery({
    queryKey: ["order", id],
    queryFn: async () => {
      const response = await api.orders[":id"].$get({ param: { id: id! } });
      if (!response.ok) throw new Error("Order could not be loaded.");
      return response.json() as any;
    },
    enabled: !!id,
    refetchInterval: current => {
      const order = (current.state.data as any)?.order;
      return order?.status === "delivered" || order?.status === "cancelled" ? false : 15000;
    },
  });
  const data = query.data as any;
  const order = data?.order;
  const paymentStatusQuery = useQuery({
    queryKey: ["mpesa-status", id],
    queryFn: async () => {
      const response = await api.payments.mpesa.status[":orderId"].$get({ param: { orderId: String(id) } });
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not load payment status.");
      return payload;
    },
    enabled: !!order && String(order.paymentMethod || "").startsWith("mpesa"),
    refetchInterval: current => ["paid", "failed", "review_required"].includes(String((current.state.data as any)?.paymentStatus)) ? false : 10000,
  });
  const checkMpesa = useMutation({
    mutationFn: async () => {
      const response = await api.payments.mpesa.query.$post({ json: { orderId: Number(id) } as any });
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not check with Safaricom.");
      return payload;
    },
    onSuccess: async (payload: any) => {
      await queryClient.invalidateQueries({ queryKey: ["mpesa-status", id] });
      await queryClient.invalidateQueries({ queryKey: ["order", id] });
      Alert.alert("M-Pesa status", payload.status === "paid"
        ? "Safaricom confirmed your payment."
        : payload.status === "failed"
          ? "Safaricom reports that the payment did not complete. You can retry M-Pesa."
          : "Safaricom is still processing this payment. Check again shortly.");
    },
    onError: error => Alert.alert("M-Pesa status", (error as Error).message),
  });
  const retryMpesa = useMutation({
    mutationFn: async () => {
      const response = await api.payments.mpesa["stk-push"].$post({
        json: { orderId: Number(id), phoneNumber: customer?.phone || "" } as any,
      });
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not start another M-Pesa prompt.");
      return payload;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["mpesa-status", id] });
      await queryClient.invalidateQueries({ queryKey: ["order", id] });
      Alert.alert("M-Pesa prompt sent", "Enter your M-Pesa PIN on your phone to complete payment.");
    },
    onError: error => Alert.alert("M-Pesa payment", (error as Error).message),
  });
  const steps = order?.fulfilmentType === "pickup" ? PICKUP_STEPS : DELIVERY_STEPS;
  const currentIndex = steps.findIndex(step => step.key === order?.status);

  if (query.isLoading) return <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc", justifyContent: "center", alignItems: "center" }}><ActivityIndicator size="large" color="#38A3A5"/></SafeAreaView>;
  if (query.isError || !order) return <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc" }}>
    <TouchableOpacity onPress={() => router.back()} style={{ padding: 16 }}><ArrowLeft size={22} color="#111827"/></TouchableOpacity>
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}><Text style={{ color: "#64748b", fontSize: 14 }}>Order not found or you do not have access to it.</Text></View>
  </SafeAreaView>;

  return <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc" }}>
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 12 }}>
      <TouchableOpacity onPress={() => router.push("/(tabs)/orders" as any)} style={{ width: 36, height: 36, backgroundColor: "white", borderRadius: 18, alignItems: "center", justifyContent: "center" }}><ArrowLeft size={18} color="#111827"/></TouchableOpacity>
      <View><Text style={{ fontSize: 18, fontWeight: "bold", color: "#111827" }}>Order status</Text><Text style={{ fontSize: 12, color: "#6b7280" }}>Order #{order.id}</Text></View>
    </View>
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}>
      <View style={{ backgroundColor: "white", borderRadius: 16, padding: 16, marginBottom: 15 }}>
        <Text style={{ fontSize: 15, fontWeight: "bold", color: "#111827", marginBottom: 14 }}>{order.fulfilmentType === "pickup" ? "Collection progress" : "Delivery progress"}</Text>
        {steps.map((step, index) => {
          const complete = currentIndex >= 0 && index <= currentIndex;
          const active = index === currentIndex;
          return <View key={step.key} style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: index < steps.length - 1 ? 5 : 0 }}>
            <View style={{ alignItems: "center", marginRight: 12 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: complete ? "#38A3A5" : "#f1f5f9", borderWidth: active ? 2 : 0, borderColor: "#23676A", alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 16 }}>{step.icon}</Text>
              </View>
              {index < steps.length - 1 && <View style={{ height: 23, width: 2, backgroundColor: complete ? "#38A3A5" : "#e2e8f0", marginVertical: 2 }}/>}
            </View>
            <View style={{ paddingTop: 7 }}>
              <Text style={{ fontSize: 13, color: complete ? "#111827" : "#94a3b8", fontWeight: active ? "bold" : "500" }}>{step.label}</Text>
              {active && order.status !== "delivered" && <Text style={{ marginTop: 2, color: "#38A3A5", fontSize: 11 }}>Current order status</Text>}
            </View>
          </View>;
        })}
        {order.status === "cancelled" && <Text style={{ marginTop: 12, color: "#b91c1c", fontSize: 12 }}>This order has been cancelled.</Text>}
      </View>

      <View style={{ backgroundColor: "white", borderRadius: 16, padding: 16, marginBottom: 15 }}>
        <Text style={{ fontSize: 15, fontWeight: "bold", color: "#111827", marginBottom: 8 }}>Payment</Text>
        {order.paymentMethod === "cash_on_delivery" ? <Text style={{ color: "#64748b", fontSize: 12 }}>Cash on delivery / collection. Payment has not been recorded yet.</Text> : <>
          <Text style={{ color: "#111827", fontWeight: "600", fontSize: 13 }}>{String(paymentStatusQuery.data?.paymentStatus || order.paymentStatus).replaceAll("_", " ")}</Text>
          {paymentStatusQuery.data?.transaction?.status === "pending" && <Text style={{ marginTop: 4, color: "#64748b", fontSize: 11 }}>M-Pesa prompt sent to {paymentStatusQuery.data.transaction.phoneNumber || "your phone"}. Enter your M-Pesa PIN to complete payment.</Text>}
          {(paymentStatusQuery.data?.paymentStatus === "pending" || (paymentStatusQuery.data?.paymentStatus === "review_required" && paymentStatusQuery.data?.transaction?.canCheckProviderStatus)) && <View style={{ marginTop: 10 }}>
            <TouchableOpacity disabled={checkMpesa.isPending} onPress={() => checkMpesa.mutate()} style={{ borderRadius: 10, borderWidth: 1, borderColor: "#23676A", paddingVertical: 10, alignItems: "center", opacity: checkMpesa.isPending ? 0.5 : 1 }}>
              <Text style={{ color: "#23676A", fontWeight: "bold", fontSize: 12 }}>{checkMpesa.isPending ? "Checking with Safaricom…" : "Check M-Pesa status"}</Text>
            </TouchableOpacity>
          </View>}
          {paymentStatusQuery.data?.transaction?.receiptNumber && <Text style={{ marginTop: 8, color: "#047857", fontSize: 12, fontWeight: "bold" }}>M-Pesa receipt: {paymentStatusQuery.data.transaction.receiptNumber}</Text>}
          {paymentStatusQuery.data?.paymentStatus === "review_required" && <Text style={{ marginTop: 6, color: "#b45309", fontSize: 11 }}>This payment needs manual verification. Contact Beimma support and quote order #{order.id}.</Text>}
          {paymentStatusQuery.data?.paymentStatus === "failed" && <View style={{ marginTop: 9 }}>
            <Text style={{ marginBottom: 7, color: "#b91c1c", fontSize: 11 }}>The M-Pesa payment did not complete. Your order is still saved.</Text>
            <TouchableOpacity disabled={retryMpesa.isPending || !customer?.phone} onPress={() => retryMpesa.mutate()} style={{ borderRadius: 10, backgroundColor: "#23676A", paddingVertical: 11, alignItems: "center", opacity: retryMpesa.isPending || !customer?.phone ? 0.5 : 1 }}>
              <Text style={{ color: "white", fontWeight: "bold", fontSize: 12 }}>{retryMpesa.isPending ? "Sending prompt…" : "Retry M-Pesa"}</Text>
            </TouchableOpacity>
          </View>}
          {paymentStatusQuery.isError && <Text style={{ marginTop: 6, color: "#b91c1c", fontSize: 11 }}>Payment status could not be refreshed.</Text>}
        </>}
      </View>

      {order.fulfilmentType === "pickup" ? <View style={{ backgroundColor: "white", borderRadius: 16, padding: 16, marginBottom: 15, borderWidth: 1, borderColor: "#B5DDDA" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}><Store size={18} color="#38A3A5"/><Text style={{ fontSize: 15, fontWeight: "bold", color: "#111827" }}>Collection details</Text></View>
        <Text style={{ fontSize: 14, fontWeight: "bold", color: "#111827" }}>{data.pickupPoint?.name || "Beimma pickup point"}</Text>
        <Text style={{ marginTop: 5, color: "#64748b", fontSize: 12, lineHeight: 18 }}>{data.pickupPoint ? [data.pickupPoint.address, data.pickupPoint.area, data.pickupPoint.town, data.pickupPoint.county].filter(Boolean).join(", ") : "Location details will appear here."}</Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          <View style={{ flex: 1, backgroundColor: "#f8fafc", padding: 10, borderRadius: 10 }}><Text style={{ fontSize: 10, color: "#64748b" }}>Date</Text><Text style={{ marginTop: 4, fontSize: 12, fontWeight: "bold", color: "#111827" }}>{order.pickupDate || "To be confirmed"}</Text></View>
          <View style={{ flex: 1, backgroundColor: "#f8fafc", padding: 10, borderRadius: 10 }}><Text style={{ fontSize: 10, color: "#64748b" }}>Time slot</Text><Text style={{ marginTop: 4, fontSize: 12, fontWeight: "bold", color: "#111827" }}>{order.pickupSlot || "To be confirmed"}</Text></View>
        </View>
        {order.collectionCode ? <View style={{ marginTop: 13, alignItems: "center", backgroundColor: "#ecfdf5", borderColor: "#a7f3d0", borderWidth: 1, borderRadius: 11, padding: 13 }}>
          <Text style={{ color: "#047857", fontSize: 10, fontWeight: "bold", letterSpacing: 1 }}>YOUR COLLECTION CODE</Text>
          <Text style={{ marginTop: 5, color: "#065f46", fontSize: 27, fontWeight: "bold", letterSpacing: 5 }}>{order.collectionCode}</Text>
          <Text style={{ marginTop: 4, textAlign: "center", color: "#047857", fontSize: 10 }}>Show this code to Beimma staff at collection.</Text>
        </View> : <Text style={{ marginTop: 10, fontSize: 11, color: "#64748b" }}>Your collection code will appear when your groceries are ready.</Text>}
      </View> : <View style={{ backgroundColor: "white", borderRadius: 16, padding: 16, marginBottom: 15 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}><Truck size={18} color="#38A3A5"/><Text style={{ fontSize: 15, fontWeight: "bold", color: "#111827" }}>Delivery address</Text></View>
        <Text style={{ color: "#64748b", fontSize: 12, lineHeight: 18 }}>{formatAddress(order.addressSnapshot)}</Text>
        {data.rider && <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: "#edf1ef", paddingTop: 12 }}><Text style={{ color: "#111827", fontWeight: "bold", fontSize: 13 }}>{data.rider.name}</Text><Text style={{ marginTop: 3, fontSize: 11, color: "#64748b" }}>{data.rider.phone || data.rider.vehiclePlate || "Delivery rider"}</Text></View>}
      </View>}

      <View style={{ backgroundColor: "white", borderRadius: 16, padding: 16, marginBottom: 16 }}>
        <Text style={{ fontSize: 15, fontWeight: "bold", color: "#111827", marginBottom: 12 }}>Order details</Text>
        {(data.items || []).map((item: any, index: number) => <View key={index} style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 7, gap: 12 }}>
          <Text style={{ flex: 1, fontSize: 12, color: "#475569" }}>{item.quantity} × {item.product?.name || "Grocery item"}</Text>
          <Text style={{ fontSize: 12, color: "#111827" }}>KES {Number(item.price * item.quantity).toFixed(0)}</Text>
        </View>)}
        <View style={{ height: 1, backgroundColor: "#edf1ef", marginVertical: 9 }}/>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ color: "#111827", fontWeight: "bold" }}>Total</Text><Text style={{ color: "#23676A", fontWeight: "bold" }}>KES {order.total}</Text></View>
      </View>

      {order.status === "delivered" && <TouchableOpacity onPress={() => router.push("/(tabs)" as any)} style={{ backgroundColor: "#38A3A5", borderRadius: 14, paddingVertical: 15, alignItems: "center" }}><Text style={{ color: "white", fontWeight: "bold", fontSize: 15 }}>Shop again</Text></TouchableOpacity>}
    </ScrollView>
  </SafeAreaView>;
}
