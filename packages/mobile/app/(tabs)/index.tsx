import { useState, useCallback } from "react";
import { View, Text, ScrollView, TouchableOpacity, Image, TextInput, FlatList, ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, getSessionId } from "../../lib/api";
import { useRouter } from "expo-router";
import { Search, Zap, Star, Plus, ChevronRight } from "lucide-react-native";
import { useCustomerMode } from "../../lib/customer-mode";
import { getCustomerProfile } from "../../lib/customer-auth";

const CAT_ICONS: Record<string, string> = {
  Fruits: "🍎", Vegetables: "🥦", Dairy: "🥛", Bakery: "🍞",
  Meat: "🥩", Beverages: "🧃", Snacks: "🍿", Frozen: "🧊",
  Pantry: "🫙", "Personal Care": "🧴"
};

function ProductCard({ product }: { product: any }) {
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const router = useRouter();

  const addToCart = useMutation({
    mutationFn: async () => {
      await (api.cart[":sessionId"] as any).$post({ param: { sessionId }, json: { productId: product.id, quantity: 1 } });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cart", sessionId] }),
  });

  const discount = product.originalPrice ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100) : 0;

  return (
    <TouchableOpacity onPress={() => router.push(`/product/${product.id}` as any)}
      style={{ width: 160, backgroundColor: "white", borderRadius: 16, overflow: "hidden", marginRight: 12, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 }}>
      <View style={{ position: "relative" }}>
        <Image source={{ uri: product.image || "https://images.unsplash.com/photo-1542838132-92c53300491e?w=200&h=160&fit=crop" }}
          style={{ width: "100%", height: 120 }} resizeMode="cover" />
        {product.isFlashSale && (
          <View style={{ position: "absolute", top: 6, left: 6, backgroundColor: "#f97316", borderRadius: 20, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text style={{ color: "white", fontSize: 9, fontWeight: "bold" }}>SALE</Text>
          </View>
        )}
        {discount > 0 && !product.isFlashSale && (
          <View style={{ position: "absolute", top: 6, left: 6, backgroundColor: "#ef4444", borderRadius: 20, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text style={{ color: "white", fontSize: 9, fontWeight: "bold" }}>-{discount}%</Text>
          </View>
        )}
      </View>
      <View style={{ padding: 10 }}>
        <Text style={{ fontSize: 12, fontWeight: "600", color: "#111827" }} numberOfLines={2}>{product.name}</Text>
        <Text style={{ fontSize: 10, color: "#9ca3af", marginTop: 2 }}>per {product.unit}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
          <View>
            <Text style={{ fontSize: 13, fontWeight: "bold", color: "#38A3A5" }}>KES {product.price}</Text>
            {product.originalPrice && (
              <Text style={{ fontSize: 10, color: "#9ca3af", textDecorationLine: "line-through" }}>KES {product.originalPrice}</Text>
            )}
          </View>
          <TouchableOpacity onPress={() => addToCart.mutate()}
            style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: addToCart.isPending ? "#86efac" : "#38A3A5", alignItems: "center", justifyContent: "center" }}>
            <Plus color="white" size={16} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const { mode } = useCustomerMode();
  const customer = getCustomerProfile();

  const { data: catData } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.categories.$get()).json(),
  });

  const { data: bestSellers, isLoading } = useQuery({
    queryKey: ["products", "bestSeller"],
    queryFn: async () => (await api.products.$get({ query: { bestSeller: "true" } })).json(),
  });

  const { data: flashSales } = useQuery({
    queryKey: ["products", "flashSale"],
    queryFn: async () => (await api.products.$get({ query: { flashSale: "true" } })).json(),
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
        queryClient.invalidateQueries({ queryKey: ["products", "bestSeller"] }),
        queryClient.invalidateQueries({ queryKey: ["products", "flashSale"] }),
      ]);
    } catch (error) {
      console.error("Failed to refresh home screen:", error);
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  const categories = catData?.categories || [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f9fafb" }} edges={["top", "left", "right"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#38A3A5"]} tintColor="#38A3A5" />
        }
      >
        {/* Header */}
        <View style={{ backgroundColor: "#38A3A5", paddingHorizontal: 16, paddingBottom: 20, paddingTop: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <View>
              <Text style={{ color: "#B5DDDA", fontSize: 12 }}>{mode === "mama_mboga" ? "Beimma business supply" : "Beimma retail"}</Text>
              <Text style={{ color: "white", fontSize: 15, fontWeight: "bold" }}>{mode === "mama_mboga" ? "Restock for your shop" : "Fresh produce for your home"}</Text>
            </View>
            <View style={{ backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ color: "white", fontSize: 11, fontWeight: "600" }}>Fresh stock</Text>
            </View>
          </View>
          {/* Search */}
          <TouchableOpacity onPress={() => router.push("/categories" as any)}
            style={{ backgroundColor: "white", borderRadius: 50, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10 }}>
            <Search color="#9ca3af" size={16} />
            <Text style={{ color: "#9ca3af", fontSize: 13, marginLeft: 8 }}>Search fresh produce...</Text>
          </TouchableOpacity>
        </View>

        <View style={{ padding: 16 }}>

          <View style={{ marginBottom: 18, backgroundColor: "white", borderWidth: 1, borderColor: "#e2ecea", borderRadius: 15, padding: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
              <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: "#E6F2EF", alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 21 }}>{customer?.accountType === "mama_mboga" ? "🥬" : customer?.accountType === "retail" ? "🏡" : "🛒"}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "bold", color: "#111827" }}>{customer ? (customer.accountType === "mama_mboga" ? "Mama Mboga / Business account" : "Retail customer account") : "Choose your Beimma account"}</Text>
                <Text style={{ marginTop: 3, fontSize: 11, lineHeight: 16, color: "#6b7280" }}>{customer ? (customer.accountType === "mama_mboga" ? "Your account is set up for shop restocking." : "Your account is set up for household shopping.") : "Sign up to save your shopping type and account details."}</Text>
              </View>
            </View>
            {customer?.accountType === "mama_mboga" && customer.approvalStatus !== "approved" && <Text style={{ marginTop: 10, fontSize: 11, color: "#92400e", backgroundColor: "#FFF7E6", padding: 10, borderRadius: 9 }}>Your business account is pending review. Approved business pricing is not active yet.</Text>}
            {customer?.accountType === "mama_mboga" && <TouchableOpacity onPress={() => router.push("/business-quote" as any)} style={{ marginTop: 10, padding: 12, borderRadius: 11, backgroundColor: "#F5F5DC", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ flex: 1, fontSize: 12, color: "#23676A", fontWeight: "600" }}>Request bulk pricing for your shop</Text>
              <ChevronRight size={17} color="#23676A" />
            </TouchableOpacity>}
            {!customer && <TouchableOpacity onPress={() => router.push("/auth" as any)} style={{ marginTop: 11, padding: 12, borderRadius: 11, backgroundColor: "#23676A", alignItems: "center" }}>
              <Text style={{ color: "white", fontSize: 12, fontWeight: "bold" }}>Sign up / Sign in</Text>
            </TouchableOpacity>}
            {customer && <TouchableOpacity onPress={() => router.push("/(tabs)/profile" as any)} style={{ marginTop: 10, alignSelf: "flex-start" }}>
              <Text style={{ color: "#23676A", fontSize: 11, fontWeight: "bold" }}>View account details</Text>
            </TouchableOpacity>}
          </View>

          {/* Promo Banner */}
          <View style={{ backgroundColor: "#f97316", borderRadius: 16, padding: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <View>
              <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 11, marginBottom: 3 }}>{mode === "mama_mboga" ? "BUSINESS RESTOCK" : "FRESH FROM BEIMMA"}</Text>
              <Text style={{ color: "white", fontSize: 16, fontWeight: "bold" }}>{mode === "mama_mboga" ? "Keep your shop stocked" : "Shop fresh produce"}</Text>
              <Text style={{ color: "white", fontSize: 16, fontWeight: "bold" }}>{mode === "mama_mboga" ? "Plan your next restock" : "for your household"}</Text>
            </View>
            <Text style={{ fontSize: 48 }}>🎉</Text>
          </View>

          {/* Categories */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <Text style={{ fontSize: 17, fontWeight: "bold", color: "#111827" }}>{mode === "mama_mboga" ? "Restock categories" : "Shop categories"}</Text>
            <TouchableOpacity onPress={() => router.push("/categories" as any)}>
              <Text style={{ fontSize: 12, color: "#38A3A5", fontWeight: "600" }}>See all →</Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
            {categories.slice(0, 8).map((cat: any) => (
              <TouchableOpacity key={cat.id} onPress={() => router.push(`/categories?categoryId=${cat.id}` as any)}
                style={{ alignItems: "center", marginRight: 16 }}>
                <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: "#E6F2EF", alignItems: "center", justifyContent: "center", marginBottom: 4, borderWidth: 1.5, borderColor: "#B5DDDA" }}>
                  <Text style={{ fontSize: 24 }}>{CAT_ICONS[cat.name] || "🛒"}</Text>
                </View>
                <Text style={{ fontSize: 10, fontWeight: "600", color: "#374151", textAlign: "center" }}>{cat.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Flash Sales */}
          {(flashSales as any)?.products?.length > 0 && (
            <View style={{ marginBottom: 20 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Zap color="#f97316" size={18} />
                  <Text style={{ fontSize: 17, fontWeight: "bold", color: "#111827" }}>Flash Sales</Text>
                </View>
                <TouchableOpacity><Text style={{ fontSize: 12, color: "#38A3A5", fontWeight: "600" }}>See all →</Text></TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {(flashSales as any)?.products?.slice(0, 5).map((p: any) => <ProductCard key={p.id} product={p} />)}
              </ScrollView>
            </View>
          )}

          {/* Best Sellers */}
          <View style={{ marginBottom: 20 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Star color="#f59e0b" fill="#f59e0b" size={18} />
                <Text style={{ fontSize: 17, fontWeight: "bold", color: "#111827" }}>{mode === "mama_mboga" ? "Popular for your shop" : "Popular produce"}</Text>
              </View>
            </View>
            {isLoading ? <ActivityIndicator color="#38A3A5" /> : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {(bestSellers?.products || []).slice(0, 8).map((p: any) => <ProductCard key={p.id} product={p} />)}
              </ScrollView>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
