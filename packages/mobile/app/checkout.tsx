import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, TextInput, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, getSessionId } from "../lib/api";
import { getCustomerProfile, getCustomerToken } from "../lib/customer-auth";
import { useRouter } from "expo-router";
import { ArrowLeft, MapPin, Tag, CheckCircle, Store, Truck } from "lucide-react-native";

const slots = ["09:00-11:00", "11:00-13:00", "13:00-15:00", "15:00-17:00"];
const card = { backgroundColor: "white", borderRadius: 16, padding: 15, marginBottom: 14, borderWidth: 1, borderColor: "#edf1ef" } as const;
const input = { borderWidth: 1, borderColor: "#dbe3e7", borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11, color: "#111827", fontSize: 13, marginTop: 6 } as const;

function nairobiDate(daysFromToday = 0) {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date()).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + daysFromToday)).toISOString().slice(0, 10);
}

export default function CheckoutScreen() {
  const router = useRouter();
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const customer = getCustomerProfile();
  const [fulfilmentType, setFulfilmentType] = useState<"delivery" | "pickup">("delivery");
  const [selectedAddress, setSelectedAddress] = useState<number | null>(null);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [newStreet, setNewStreet] = useState("");
  const [newArea, setNewArea] = useState("");
  const [newTown, setNewTown] = useState("");
  const [newInstructions, setNewInstructions] = useState("");
  const [selectedPickupPoint, setSelectedPickupPoint] = useState<number | null>(null);
  const [pickupDate, setPickupDate] = useState(nairobiDate(1));
  const [pickupSlot, setPickupSlot] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [promoError, setPromoError] = useState("");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<"cash_on_delivery" | "mpesa">("cash_on_delivery");
  const [mpesaPhone, setMpesaPhone] = useState(customer?.phone || "");

  const mpesaConfigQuery = useQuery({
    queryKey: ["mpesa-config"],
    queryFn: async () => (await api.payments.mpesa.config.$get()).json() as any,
  });
  const cartQuery = useQuery({
    queryKey: ["cart", sessionId],
    queryFn: async () => (await api.cart[":sessionId"].$get({ param: { sessionId } })).json() as any,
  });
  const addressesQuery = useQuery({
    queryKey: ["saved-addresses"],
    queryFn: async () => (await api.addresses.$get()).json() as any,
    enabled: fulfilmentType === "delivery" && !!getCustomerToken(),
  });
  const pickupPointsQuery = useQuery({
    queryKey: ["pickup-points"],
    queryFn: async () => (await api["pickup-points"].$get()).json() as any,
    enabled: fulfilmentType === "pickup",
  });
  const pickupAvailabilityQuery = useQuery({
    queryKey: ["pickup-availability", selectedPickupPoint, pickupDate],
    queryFn: async () => (await (api["pickup-points"][":id"].availability as any).$get({
      param: { id: String(selectedPickupPoint) }, query: { date: pickupDate },
    })).json() as any,
    enabled: fulfilmentType === "pickup" && !!selectedPickupPoint && !!pickupDate,
  });
  useEffect(() => {
    const addresses = addressesQuery.data?.addresses || [];
    if (selectedAddress === null && addresses.length) {
      const preferred = addresses.find((address: any) => address.isDefault) || addresses[0];
      setSelectedAddress(preferred.id);
    }
  }, [addressesQuery.data, selectedAddress]);

  const items = cartQuery.data?.items ?? [];
  const subtotal = items.reduce((sum: number, item: any) => sum + (item.product?.price ?? 0) * item.quantity, 0);
  const deliveryFee = fulfilmentType === "pickup" ? 0 : 50;
  const promoDiscount = appliedPromo
    ? appliedPromo.discountType === "percentage"
      ? Math.round(subtotal * appliedPromo.discountValue / 100)
      : Math.min(appliedPromo.discountValue, subtotal)
    : 0;
  const total = Math.round(subtotal + deliveryFee - promoDiscount);

  const applyPromo = useMutation({
    mutationFn: async () => {
      const response = await api.promos.validate.$post({ json: { code: promoCode, orderTotal: subtotal } });
      const payload = await response.json() as any;
      if (!response.ok || !payload.valid) throw new Error(payload.error || "Invalid promo code.");
      return payload;
    },
    onSuccess: (payload: any) => { setAppliedPromo(payload.promo); setPromoError(""); },
    onError: error => { setAppliedPromo(null); setPromoError((error as Error).message); },
  });

  const placeOrder = useMutation({
    mutationFn: async () => {
      if (!customer || !getCustomerToken()) throw new Error("Sign in before placing an order.");
      let addressId: number | null = null;
      if (fulfilmentType === "delivery") {
        if (showNewAddress) {
          if (!newStreet.trim() || !newTown.trim()) throw new Error("Enter your street or estate and town.");
          const addressResponse = await api.addresses.$post({ json: {
            label: "Home", street: newStreet.trim(), area: newArea.trim(),
            city: newTown.trim(), instructions: newInstructions.trim(), isDefault: true,
          } as any });
          const addressPayload = await addressResponse.json() as any;
          if (!addressResponse.ok) throw new Error(addressPayload.error || "Could not save the delivery address.");
          addressId = addressPayload.address.id;
        } else {
          addressId = selectedAddress;
        }
        if (!addressId) throw new Error("Choose a saved address or add a new delivery address.");
      } else {
        if (!selectedPickupPoint || !pickupSlot) throw new Error("Choose an active pickup point and available collection slot.");
      }

      const response = await api.orders.$post({ json: {
        sessionId,
        addressId,
        fulfilmentType,
        pickupPointId: fulfilmentType === "pickup" ? selectedPickupPoint : null,
        pickupDate: fulfilmentType === "pickup" ? pickupDate : null,
        pickupSlot: fulfilmentType === "pickup" ? pickupSlot : null,
        paymentMethod: "cash_on_delivery",
        promoCode: appliedPromo ? promoCode : undefined,
      } as any });
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not place your order.");
      return payload;
    },
    onSuccess: async (payload: any) => {
      await queryClient.invalidateQueries({ queryKey: ["cart", sessionId] });
      await queryClient.invalidateQueries({ queryKey: ["orders", sessionId] });
      await queryClient.invalidateQueries({ queryKey: ["saved-addresses"] });
      const orderId = payload.order?.id ?? payload.id;
      if (selectedPaymentMethod === "mpesa") {
        try {
          const response = await api.payments.mpesa["stk-push"].$post({
            json: { orderId, phoneNumber: mpesaPhone } as any,
          });
          const paymentPayload = await response.json() as any;
          if (paymentPayload.status === "review_required") {
            Alert.alert("M-Pesa needs checking", paymentPayload.error || "Safaricom may have received the M-Pesa request. Do not pay again until Beimma checks it.", [
              { text: "View order", onPress: () => router.replace(`/track/${orderId}` as any) },
            ]);
            return;
          }
          if (!response.ok) {
            Alert.alert("Order created", (paymentPayload.error || "M-Pesa could not start.") + " Your order remains available for cash on delivery.", [
              { text: "View order", onPress: () => router.replace(`/track/${orderId}` as any) },
            ]);
            return;
          }
          Alert.alert("M-Pesa prompt sent", paymentPayload.message || "Enter your M-Pesa PIN on your phone. Beimma will mark the order paid after Safaricom confirms it.", [
            { text: "View order", onPress: () => router.replace(`/track/${orderId}` as any) },
          ]);
          return;
        } catch {
          Alert.alert("Order created", "Beimma could not contact M-Pesa. Your order remains available for cash on delivery.", [
            { text: "View order", onPress: () => router.replace(`/track/${orderId}` as any) },
          ]);
          return;
        }
      }
      router.replace(`/track/${orderId}` as any);
    },
    onError: error => Alert.alert("Could not place order", (error as Error).message),
  });

  if (!customer || !getCustomerToken()) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc", justifyContent: "center", padding: 22 }}>
      <View style={[card, { alignItems: "center", padding: 24 }]}>
        <Text style={{ fontSize: 34 }}>🛒</Text>
        <Text style={{ marginTop: 10, color: "#111827", fontSize: 21, fontWeight: "bold" }}>Sign in to checkout</Text>
        <Text style={{ marginTop: 8, color: "#64748b", fontSize: 13, textAlign: "center", lineHeight: 19 }}>Your order history and saved delivery details are linked to your Beimma account.</Text>
        <TouchableOpacity onPress={() => router.push("/auth" as any)} style={{ marginTop: 18, backgroundColor: "#23676A", borderRadius: 12, paddingVertical: 13, paddingHorizontal: 24 }}><Text style={{ color: "white", fontWeight: "bold" }}>Sign in / Create account</Text></TouchableOpacity>
      </View>
    </SafeAreaView>;
  }

  if (cartQuery.isLoading) return <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc", alignItems: "center", justifyContent: "center" }}><ActivityIndicator size="large" color="#38A3A5"/></SafeAreaView>;

  return <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc" }}>
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14, gap: 12 }}>
      <TouchableOpacity onPress={() => router.back()} style={{ width: 36, height: 36, backgroundColor: "white", borderRadius: 18, alignItems: "center", justifyContent: "center" }}><ArrowLeft size={18} color="#111827"/></TouchableOpacity>
      <Text style={{ fontSize: 20, fontWeight: "bold", color: "#111827" }}>Checkout</Text>
    </View>
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 180 }}>
      <View style={card}>
        <Text style={{ fontSize: 16, fontWeight: "bold", color: "#111827", marginBottom: 12 }}>How would you like to receive your groceries?</Text>
        <View style={{ flexDirection: "row", gap: 9 }}>
          <TouchableOpacity onPress={() => { setFulfilmentType("delivery"); setPickupSlot(""); }} style={{ flex: 1, borderWidth: 1, borderColor: fulfilmentType === "delivery" ? "#38A3A5" : "#e5e7eb", backgroundColor: fulfilmentType === "delivery" ? "#E6F2EF" : "white", borderRadius: 12, padding: 12 }}>
            <Truck size={18} color="#23676A"/><Text style={{ marginTop: 6, fontWeight: "bold", color: "#111827" }}>Home delivery</Text><Text style={{ marginTop: 3, fontSize: 10, color: "#64748b" }}>To your saved address</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { setFulfilmentType("pickup"); setShowNewAddress(false); }} style={{ flex: 1, borderWidth: 1, borderColor: fulfilmentType === "pickup" ? "#38A3A5" : "#e5e7eb", backgroundColor: fulfilmentType === "pickup" ? "#E6F2EF" : "white", borderRadius: 12, padding: 12 }}>
            <Store size={18} color="#23676A"/><Text style={{ marginTop: 6, fontWeight: "bold", color: "#111827" }}>Local pickup</Text><Text style={{ marginTop: 3, fontSize: 10, color: "#64748b" }}>Collect from a Beimma point</Text>
          </TouchableOpacity>
        </View>
      </View>

      {fulfilmentType === "delivery" ? <View style={card}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}><MapPin size={18} color="#38A3A5"/><Text style={{ fontSize: 16, fontWeight: "bold", color: "#111827" }}>Delivery address</Text></View>
        {addressesQuery.isLoading ? <ActivityIndicator color="#38A3A5"/> : (addressesQuery.data?.addresses || []).map((address: any) => <TouchableOpacity key={address.id} onPress={() => { setSelectedAddress(address.id); setShowNewAddress(false); }} style={{ borderWidth: 1, borderColor: selectedAddress === address.id && !showNewAddress ? "#38A3A5" : "#e5e7eb", borderRadius: 12, padding: 12, marginBottom: 8, backgroundColor: selectedAddress === address.id && !showNewAddress ? "#F7FBF9" : "white" }}>
          <Text style={{ color: "#111827", fontWeight: "bold", fontSize: 13 }}>{address.label || "Saved address"} {address.isDefault ? "· Default" : ""}</Text>
          <Text style={{ marginTop: 3, color: "#64748b", fontSize: 11 }}>{[address.street,address.area,address.city].filter(Boolean).join(", ")}</Text>
        </TouchableOpacity>)}
        <TouchableOpacity onPress={() => { setShowNewAddress(true); setSelectedAddress(null); }} style={{ paddingVertical: 10 }}><Text style={{ color: "#23676A", fontWeight: "bold", fontSize: 12 }}>+ Add a new address</Text></TouchableOpacity>
        {showNewAddress && <View style={{ marginTop: 4 }}>
          <Text style={{ fontSize: 11, color: "#475569", fontWeight: "600" }}>Street / estate / building</Text><TextInput value={newStreet} onChangeText={setNewStreet} placeholder="e.g. Acacia estate, Block B" style={input}/>
          <Text style={{ marginTop: 9, fontSize: 11, color: "#475569", fontWeight: "600" }}>Area / landmark (optional)</Text><TextInput value={newArea} onChangeText={setNewArea} placeholder="e.g. Near the shopping centre" style={input}/>
          <Text style={{ marginTop: 9, fontSize: 11, color: "#475569", fontWeight: "600" }}>Town / city</Text><TextInput value={newTown} onChangeText={setNewTown} placeholder="e.g. Kitengela" style={input}/>
          <Text style={{ marginTop: 9, fontSize: 11, color: "#475569", fontWeight: "600" }}>Delivery instructions (optional)</Text><TextInput value={newInstructions} onChangeText={setNewInstructions} placeholder="Gate, floor or directions" style={input}/>
        </View>}
        {!showNewAddress && !(addressesQuery.data?.addresses || []).length && <Text style={{ fontSize: 11, color: "#b45309" }}>Add your delivery address to continue.</Text>}
      </View> : <View style={card}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}><Store size={18} color="#38A3A5"/><Text style={{ fontSize: 16, fontWeight: "bold", color: "#111827" }}>Choose a pickup point</Text></View>
        {pickupPointsQuery.isLoading ? <ActivityIndicator color="#38A3A5"/> : (pickupPointsQuery.data?.pickupPoints || []).map((point: any) => <TouchableOpacity key={point.id} onPress={() => { setSelectedPickupPoint(point.id); setPickupSlot(""); }} style={{ borderWidth: 1, borderColor: selectedPickupPoint === point.id ? "#38A3A5" : "#e5e7eb", borderRadius: 12, padding: 12, marginBottom: 8, backgroundColor: selectedPickupPoint === point.id ? "#F7FBF9" : "white" }}>
          <Text style={{ color: "#111827", fontWeight: "bold", fontSize: 13 }}>{point.name}</Text>
          <Text style={{ marginTop: 3, color: "#64748b", fontSize: 11 }}>{[point.address,point.area,point.town,point.county].filter(Boolean).join(", ")}</Text>
          {point.instructions ? <Text style={{ marginTop: 3, color: "#64748b", fontSize: 10 }}>{point.instructions}</Text> : null}
        </TouchableOpacity>)}
        {!(pickupPointsQuery.data?.pickupPoints || []).length && !pickupPointsQuery.isLoading && <Text style={{ fontSize: 11, color: "#b45309" }}>No active pickup points have been configured yet.</Text>}
        {selectedPickupPoint && <View style={{ marginTop: 6 }}>
          <Text style={{ color: "#475569", fontSize: 11, fontWeight: "600" }}>Collection date</Text>
          <TextInput value={pickupDate} onChangeText={value=>{setPickupDate(value);setPickupSlot("");}} placeholder="YYYY-MM-DD" style={input}/>
          <Text style={{ marginTop: 10, color: "#475569", fontSize: 11, fontWeight: "600" }}>Available collection slots</Text>
          {pickupAvailabilityQuery.isLoading ? <ActivityIndicator color="#38A3A5" style={{ marginTop: 10 }}/> : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {(pickupAvailabilityQuery.data?.slots || []).map((slot: any) => <TouchableOpacity key={slot.slot} disabled={!slot.available} onPress={()=>setPickupSlot(slot.slot)} style={{ width: "48%", padding: 10, borderRadius: 11, borderWidth: 1, borderColor: pickupSlot === slot.slot ? "#23676A" : "#e5e7eb", backgroundColor: pickupSlot === slot.slot ? "#E6F2EF" : "white", opacity: slot.available ? 1 : 0.4 }}>
              <Text style={{ color: "#111827", fontSize: 11, fontWeight: "bold" }}>{slot.slot}</Text><Text style={{ marginTop: 3, color: "#64748b", fontSize: 10 }}>{slot.remaining} spaces left</Text>
            </TouchableOpacity>)}
          </View>}
          {pickupAvailabilityQuery.isError && <Text style={{ marginTop: 8, fontSize: 11, color: "#b91c1c" }}>Could not check collection availability. Try again.</Text>}
        </View>}
      </View>}

      <View style={card}>
        <Text style={{ fontSize: 16, fontWeight: "bold", color: "#111827", marginBottom: 12 }}>Payment method</Text>
        <View style={{ flexDirection: "row", gap: 9 }}>
          <TouchableOpacity onPress={() => setSelectedPaymentMethod("cash_on_delivery")} style={{ flex: 1, borderWidth: 1, borderColor: selectedPaymentMethod === "cash_on_delivery" ? "#38A3A5" : "#e5e7eb", backgroundColor: selectedPaymentMethod === "cash_on_delivery" ? "#E6F2EF" : "white", borderRadius: 12, padding: 12 }}>
            <Text style={{ fontWeight: "bold", fontSize: 12, color: "#111827" }}>Cash on delivery</Text>
            <Text style={{ marginTop: 4, fontSize: 10, color: "#64748b" }}>Pay when your groceries arrive or at collection.</Text>
          </TouchableOpacity>
          <TouchableOpacity disabled={!mpesaConfigQuery.data?.available} onPress={() => setSelectedPaymentMethod("mpesa")} style={{ flex: 1, borderWidth: 1, borderColor: selectedPaymentMethod === "mpesa" ? "#38A3A5" : "#e5e7eb", backgroundColor: selectedPaymentMethod === "mpesa" ? "#E6F2EF" : "white", borderRadius: 12, padding: 12, opacity: mpesaConfigQuery.data?.available ? 1 : 0.45 }}>
            <Text style={{ fontWeight: "bold", fontSize: 12, color: "#111827" }}>M-Pesa</Text>
            <Text style={{ marginTop: 4, fontSize: 10, color: "#64748b" }}>{mpesaConfigQuery.isLoading ? "Checking availability…" : mpesaConfigQuery.data?.available ? "Send an STK Push to your phone." : "Not configured yet."}</Text>
          </TouchableOpacity>
        </View>
        {selectedPaymentMethod === "mpesa" && <View style={{ marginTop: 12 }}>
          <Text style={{ fontSize: 11, color: "#475569", fontWeight: "600" }}>M-Pesa phone number</Text>
          <TextInput value={mpesaPhone} onChangeText={setMpesaPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="e.g. 0712 345 678" style={input}/>
          <Text style={{ marginTop: 6, fontSize: 10, color: "#64748b" }}>The order is marked paid only after Safaricom confirms the payment and receipt.</Text>
        </View>}
      </View>

      <View style={card}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}><Tag size={18} color="#38A3A5"/><Text style={{ fontSize: 16, fontWeight: "bold", color: "#111827" }}>Promo code</Text></View>
        {appliedPromo ? <View style={{ flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: "#f0fdf4", borderRadius: 10, padding: 12 }}>
          <CheckCircle size={17} color="#38A3A5"/><View style={{ flex: 1 }}><Text style={{ color: "#23676A", fontWeight: "bold", fontSize: 13 }}>{promoCode} applied</Text><Text style={{ color: "#64748b", fontSize: 11 }}>Saving KES {promoDiscount}</Text></View>
          <TouchableOpacity onPress={() => { setAppliedPromo(null); setPromoCode(""); }}><Text style={{ color: "#dc2626", fontSize: 12 }}>Remove</Text></TouchableOpacity>
        </View> : <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput value={promoCode} onChangeText={value=>{setPromoCode(value.toUpperCase());setPromoError("");}} autoCapitalize="characters" placeholder="Enter code" style={[input,{flex:1,marginTop:0}]}/>
          <TouchableOpacity disabled={!promoCode.trim() || applyPromo.isPending} onPress={()=>applyPromo.mutate()} style={{ backgroundColor: "#23676A", borderRadius: 10, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" }}><Text style={{ color: "white", fontWeight: "bold", fontSize: 12 }}>{applyPromo.isPending?"…":"Apply"}</Text></TouchableOpacity>
        </View>}
        {!!promoError && <Text style={{ marginTop: 7, color: "#b91c1c", fontSize: 11 }}>{promoError}</Text>}
      </View>

      <View style={card}>
        <Text style={{ fontSize: 16, fontWeight: "bold", color: "#111827", marginBottom: 12 }}>Order summary</Text>
        {items.slice(0, 5).map((item: any) => <View key={item.id} style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8, gap: 10 }}><Text numberOfLines={1} style={{ color: "#475569", fontSize: 12, flex: 1 }}>{item.quantity} × {item.product?.name}</Text><Text style={{ color: "#111827", fontSize: 12 }}>KES {((item.product?.price || 0) * item.quantity).toFixed(0)}</Text></View>)}
        <View style={{ height: 1, backgroundColor: "#edf1ef", marginVertical: 8 }}/>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}><Text style={{ color: "#64748b", fontSize: 12 }}>Subtotal</Text><Text style={{ color: "#111827", fontSize: 12 }}>KES {subtotal.toFixed(0)}</Text></View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}><Text style={{ color: "#64748b", fontSize: 12 }}>{fulfilmentType === "pickup" ? "Collection" : "Delivery"}</Text><Text style={{ color: "#111827", fontSize: 12 }}>{deliveryFee === 0 ? "FREE" : "KES " + deliveryFee}</Text></View>
        {promoDiscount > 0 && <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}><Text style={{ color: "#047857", fontSize: 12 }}>Promo discount</Text><Text style={{ color: "#047857", fontSize: 12 }}>-KES {promoDiscount}</Text></View>}
        <View style={{ height: 1, backgroundColor: "#edf1ef", marginVertical: 8 }}/>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ fontWeight: "bold", color: "#111827" }}>Estimated total</Text><Text style={{ fontWeight: "bold", color: "#23676A" }}>KES {total.toFixed(0)}</Text></View>
        <Text style={{ marginTop: 8, color: "#64748b", fontSize: 10 }}>{selectedPaymentMethod === "mpesa" ? "M-Pesa payable amount is rounded to the nearest whole KES." : "Cash on delivery is available."}</Text>
      </View>
    </ScrollView>
    <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: "white", padding: 15, borderTopWidth: 1, borderTopColor: "#edf1ef" }}>
      <TouchableOpacity onPress={()=>placeOrder.mutate()} disabled={placeOrder.isPending || items.length===0 || (fulfilmentType==="pickup" && (!selectedPickupPoint || !pickupSlot)) || (fulfilmentType==="delivery" && (!showNewAddress && !selectedAddress)) || (selectedPaymentMethod==="mpesa" && (!mpesaConfigQuery.data?.available || mpesaPhone.replace(/\\D/g,"").length<9))} style={{ backgroundColor: "#23676A", borderRadius: 14, paddingVertical: 15, alignItems: "center", opacity: items.length===0?0.5:1 }}>
        {placeOrder.isPending ? <ActivityIndicator color="white"/> : <Text style={{ color: "white", fontWeight: "bold", fontSize: 15 }}>{selectedPaymentMethod === "mpesa" ? "Place order & request M-Pesa" : "Place order"} · KES {total.toFixed(0)}</Text>}
      </TouchableOpacity>
    </View>
  </SafeAreaView>;
}
