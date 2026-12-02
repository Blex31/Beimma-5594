import { View, Text, TextInput, TouchableOpacity, FlatList, Image, ActivityIndicator, ScrollView, RefreshControl } from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, getSessionId } from "../../lib/api";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useState, useCallback, useMemo, useEffect } from "react";
import { Search, Plus, X, Heart, Scale, Check, SlidersHorizontal } from "lucide-react-native";
import { useCompare } from "../../lib/compare";
import { PriceRangeSlider } from "../../components/PriceRangeSlider";

const CATEGORIES = [
  "All", "Fruits", "Vegetables", "Dairy", "Bakery",
  "Meat", "Beverages", "Snacks", "Frozen", "Pantry", "Personal Care"
];

const CAT_ICONS: Record<string, string> = {
  All: "🛒", Fruits: "🍎", Vegetables: "🥦", Dairy: "🥛", Bakery: "🍞",
  Meat: "🥩", Beverages: "🧃", Snacks: "🍿", Frozen: "🧊",
  Pantry: "🫙", "Personal Care": "🧴"
};

interface PriceBucket {
  id: string;
  label: string;
  min: number;
  max: number | null;
}

const PRICE_BUCKETS: PriceBucket[] = [
  { id: "under_100", label: "Under KES 100", min: 0, max: 99 },
  { id: "100_200", label: "KES 100 – 200", min: 100, max: 200 },
  { id: "201_350", label: "KES 201 – 350", min: 201, max: 350 },
  { id: "over_350", label: "Over KES 350", min: 351, max: null },
];

const DEFAULT_MAX_PRICE = 500;

function ProductCard({ product }: { product: any }) {
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { isCompared, toggleCompare } = useCompare();
  const compared = isCompared(product.id);

  const { data: wishlistData } = useQuery({
    queryKey: ["wishlist", sessionId],
    queryFn: async () => (await api.wishlist[":sessionId"].$get({ param: { sessionId } })).json(),
  });

  const isWishlisted = ((wishlistData as any)?.items ?? []).some(
    (item: any) => item?.productId === product.id || item?.product?.id === product.id
  );

  const toggleWishlist = useMutation({
    mutationFn: async () => {
      await (api.wishlist[":sessionId"].toggle as any).$post({
        param: { sessionId },
        json: { productId: product.id },
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["wishlist", sessionId] }),
  });

  const addToCart = useMutation({
    mutationFn: async () => {
      await (api.cart[":sessionId"] as any).$post({
        param: { sessionId },
        json: { productId: product.id, quantity: 1 },
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cart", sessionId] }),
  });

  const discount = product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : 0;
  const inStock = product.inStock !== undefined ? product.inStock : (product.stock ?? 1) > 0;

  return (
    <TouchableOpacity
      onPress={() => router.push(`/product/${product.id}` as any)}
      style={{
        flex: 1, backgroundColor: "white", borderRadius: 14, overflow: "hidden", margin: 5,
        shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
      }}
    >
      <View style={{ position: "relative" }}>
        <Image
          source={{ uri: product.image || "https://images.unsplash.com/photo-1542838132-92c53300491e?w=200&h=140&fit=crop" }}
          style={{ width: "100%", height: 110 }} resizeMode="cover"
        />
        {discount > 0 && (
          <View style={{
            position: "absolute", top: 6, left: 6, backgroundColor: "#ef4444",
            borderRadius: 20, paddingHorizontal: 6, paddingVertical: 2,
          }}>
            <Text style={{ color: "white", fontSize: 9, fontWeight: "bold" }}>-{discount}%</Text>
          </View>
        )}
        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation?.();
            toggleWishlist.mutate();
          }}
          style={{
            position: "absolute", top: 6, right: 6, width: 26, height: 26, borderRadius: 13,
            backgroundColor: "rgba(255,255,255,0.92)", alignItems: "center", justifyContent: "center",
          }}
        >
          <Heart size={13} color={isWishlisted ? "#ef4444" : "#6b7280"} fill={isWishlisted ? "#ef4444" : "none"} />
        </TouchableOpacity>
        {!inStock && (
          <View style={{
            position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.4)",
            alignItems: "center", justifyContent: "center",
            top: 0, left: 0, right: 0, bottom: 0,
          }}>
            <Text style={{ color: "white", fontWeight: "bold", fontSize: 11 }}>Out of Stock</Text>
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
              <Text style={{ fontSize: 10, color: "#9ca3af", textDecorationLine: "line-through" }}>
                KES {product.originalPrice}
              </Text>
            )}
          </View>
          {inStock && (
            <TouchableOpacity
              onPress={(e) => { e.stopPropagation?.(); addToCart.mutate(); }}
              style={{
                width: 28, height: 28, backgroundColor: "#38A3A5", borderRadius: 14,
                alignItems: "center", justifyContent: "center",
              }}
              disabled={addToCart.isPending}
            >
              <Plus size={16} color="white" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation?.();
            toggleCompare(product);
          }}
          style={{
            marginTop: 8,
            paddingVertical: 5,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: compared ? "#86efac" : "#e5e7eb",
            backgroundColor: compared ? "#f0fdf4" : "#f9fafb",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
          }}
        >
          {compared ? <Check size={11} color="#15803d" /> : <Scale size={11} color="#4b5563" />}
          <Text style={{ fontSize: 11, fontWeight: "600", color: compared ? "#15803d" : "#4b5563" }}>
            {compared ? "Comparing" : "Compare"}
          </Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

export default function CategoriesScreen() {
  const { categoryId, deal } = useLocalSearchParams<{ categoryId?: string; deal?: string }>();
  const [query, setQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState("All");
  const [activeDeal, setActiveDeal] = useState<string>(deal || "");
  const [showBudgetFilter, setShowBudgetFilter] = useState(false);
  const [selectedBuckets, setSelectedBuckets] = useState<string[]>([]);
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(DEFAULT_MAX_PRICE);
  const [sliderActive, setSliderActive] = useState(false);
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const { data: catData } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.categories.$get()).json(),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["products", "all"],
    queryFn: async () => {
      const res = await api.products.$get({ query: {} });
      return res.json();
    },
  });

  const categoryList = (catData as any)?.categories ?? [];

  useEffect(() => {
    setActiveDeal(deal || "");
  }, [deal]);

  useEffect(() => {
    if (categoryId && categoryList.length > 0) {
      const found = categoryList.find((c: any) => String(c.id) === String(categoryId));
      if (found) setSelectedCat(found.name);
    }
  }, [categoryId, categoryList]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products", "all"] }),
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
      ]);
    } catch (error) {
      console.error("Failed to refresh categories screen:", error);
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of categoryList) {
      map.set(c.id, c.name);
    }
    return map;
  }, [categoryList]);

  const allProducts = (data as any)?.products ?? [];

  const catalogCeiling = useMemo(() => {
    const maxFound = allProducts.reduce((acc: number, p: any) => Math.max(acc, Number(p.price) || 0), 0);
    return Math.max(DEFAULT_MAX_PRICE, Math.ceil(maxFound / 50) * 50);
  }, [allProducts]);

  useEffect(() => {
    if (!sliderActive) {
      setMaxPrice(catalogCeiling);
    }
  }, [catalogCeiling, sliderActive]);

  const toggleBucket = (bucketId: string) => {
    setSliderActive(false);
    setMinPrice(0);
    setMaxPrice(catalogCeiling);
    setSelectedBuckets((prev) =>
      prev.includes(bucketId) ? prev.filter((id) => id !== bucketId) : [...prev, bucketId]
    );
  };

  const handleSliderChange = (nextMin: number, nextMax: number) => {
    setSelectedBuckets([]);
    setSliderActive(true);
    setMinPrice(nextMin);
    setMaxPrice(nextMax);
  };

  const resetPriceFilter = () => {
    setSelectedBuckets([]);
    setSliderActive(false);
    setMinPrice(0);
    setMaxPrice(catalogCeiling);
  };

  const hasBudgetFilter = selectedBuckets.length > 0 || sliderActive;

  const products = useMemo(() => {
    const term = query.trim().toLowerCase();
    const activeRanges = PRICE_BUCKETS.filter((b) => selectedBuckets.includes(b.id));

    return allProducts.filter((p: any) => {
      const catName = p.categoryName || categoryNameMap.get(p.categoryId) || "";
      if (selectedCat !== "All" && catName.toLowerCase() !== selectedCat.toLowerCase()) {
        return false;
      }

      if (activeDeal === "flashSale" && !p.isFlashSale) return false;
      if (activeDeal === "featured" && !p.isFeatured) return false;
      if (activeDeal === "bestSeller" && !p.isBestSeller) return false;

      if (activeRanges.length > 0) {
        const inBucket = activeRanges.some(
          (r) => p.price >= r.min && (r.max === null || p.price <= r.max)
        );
        if (!inBucket) return false;
      } else if (sliderActive) {
        if (p.price < minPrice || p.price > maxPrice) return false;
      }

      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        catName.toLowerCase().includes(term) ||
        (p.description || "").toLowerCase().includes(term)
      );
    });
  }, [allProducts, categoryNameMap, selectedCat, activeDeal, query, selectedBuckets, sliderActive, minPrice, maxPrice]);

  return (
    <View style={{ flex: 1, backgroundColor: "#f8fafc" }}>
      {/* Header */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 }}>
        <Text style={{ fontSize: 20, fontWeight: "bold", color: "#111827", marginBottom: 10 }}>Browse</Text>

        {/* Search + Budget Filter Button */}
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <View style={{
            flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: "white",
            borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10,
            shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
          }}>
            <Search size={16} color="#9ca3af" />
            <TextInput
              style={{ flex: 1, marginLeft: 8, fontSize: 14, color: "#111827" }}
              placeholder="Filter by product or category..."
              placeholderTextColor="#9ca3af"
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery("")}>
                <X size={14} color="#9ca3af" />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            onPress={() => setShowBudgetFilter((v) => !v)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: 12,
              backgroundColor: showBudgetFilter || hasBudgetFilter ? "#16a34a" : "white",
              borderWidth: 1,
              borderColor: showBudgetFilter || hasBudgetFilter ? "#16a34a" : "#e5e7eb",
              shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2,
            }}
          >
            <SlidersHorizontal size={16} color={showBudgetFilter || hasBudgetFilter ? "white" : "#374151"} />
            <Text style={{
              fontSize: 12,
              fontWeight: "600",
              color: showBudgetFilter || hasBudgetFilter ? "white" : "#374151",
            }}>
              Price
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Budget & Price Range Panel */}
      {showBudgetFilter && (
        <View style={{
          marginHorizontal: 16,
          marginBottom: 12,
          backgroundColor: "white",
          borderRadius: 14,
          padding: 12,
          borderWidth: 1,
          borderColor: "#e5e7eb",
        }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: "#111827" }}>
              Budget & Price Filter
            </Text>
            {hasBudgetFilter && (
              <TouchableOpacity onPress={resetPriceFilter}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: "#16a34a" }}>Reset</Text>
              </TouchableOpacity>
            )}
          </View>

          <Text style={{ fontSize: 11, fontWeight: "600", color: "#6b7280", marginBottom: 6 }}>
            Price Categories (Multi-select)
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
            {PRICE_BUCKETS.map((bucket) => {
              const active = selectedBuckets.includes(bucket.id);
              return (
                <TouchableOpacity
                  key={bucket.id}
                  onPress={() => toggleBucket(bucket.id)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 16,
                    backgroundColor: active ? "#16a34a" : "#f9fafb",
                    borderWidth: 1,
                    borderColor: active ? "#16a34a" : "#e5e7eb",
                  }}
                >
                  {active && <Check size={11} color="white" />}
                  <Text style={{ fontSize: 11, fontWeight: "600", color: active ? "white" : "#374151" }}>
                    {bucket.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
            <Text style={{ fontSize: 11, fontWeight: "600", color: "#6b7280" }}>Custom Range</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#16a34a" }}>
              KES {minPrice} – KES {maxPrice}
            </Text>
          </View>
          <PriceRangeSlider
            minLimit={0}
            maxLimit={catalogCeiling}
            minValue={minPrice}
            maxValue={maxPrice}
            step={10}
            onChange={handleSliderChange}
          />
        </View>
      )}

      {/* Category pills */}
      <ScrollView
        horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}
        style={{ flexGrow: 0 }}
      >
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat}
            onPress={() => setSelectedCat(cat)}
            style={{
              flexDirection: "row", alignItems: "center", gap: 4,
              paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
              backgroundColor: selectedCat === cat ? "#38A3A5" : "white",
              borderWidth: 1, borderColor: selectedCat === cat ? "#38A3A5" : "#e5e7eb",
            }}
          >
            <Text style={{ fontSize: 14 }}>{CAT_ICONS[cat]}</Text>
            <Text style={{
              fontSize: 13, fontWeight: "500",
              color: selectedCat === cat ? "white" : "#374151",
            }}>{cat}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Results count */}
      {!isLoading && (
        <View style={{ paddingHorizontal: 16, marginBottom: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontSize: 13, color: "#6b7280", flex: 1 }}>
            {products.length} product{products.length !== 1 ? "s" : ""}
            {selectedCat !== "All" ? ` in ${selectedCat}` : ""}
            {activeDeal ? ` · ${activeDeal === "flashSale" ? "Flash Sales" : activeDeal === "featured" ? "New Arrivals" : "Best Sellers"}` : ""}
            {query ? ` for "${query}"` : ""}
            {sliderActive ? ` · KES ${minPrice}–${maxPrice}` : ""}
            {selectedBuckets.length > 0 ? ` · ${selectedBuckets.length} price tier${selectedBuckets.length === 1 ? "" : "s"}` : ""}
          </Text>
          {activeDeal ? (
            <TouchableOpacity onPress={() => setActiveDeal("")}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#16a34a" }}>Clear deal</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}

      {/* Product grid */}
      <FlatList
        data={isLoading && allProducts.length === 0 ? [] : products}
        numColumns={2}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => <ProductCard product={item} />}
        contentContainerStyle={{ paddingHorizontal: 11, paddingBottom: 120, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          isLoading && allProducts.length === 0 ? (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80 }}>
              <ActivityIndicator size="large" color="#38A3A5" />
            </View>
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, paddingTop: 60 }}>
              <Text style={{ fontSize: 40, marginBottom: 12 }}>🔍</Text>
              <Text style={{ fontSize: 16, fontWeight: "600", color: "#374151", textAlign: "center" }}>
                No products found
              </Text>
              <Text style={{ fontSize: 14, color: "#9ca3af", marginTop: 4, textAlign: "center" }}>
                Try a different category, search term, or price range
              </Text>
              {hasBudgetFilter && (
                <TouchableOpacity
                  onPress={resetPriceFilter}
                  style={{
                    marginTop: 14,
                    backgroundColor: "#16a34a",
                    borderRadius: 10,
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                  }}
                >
                  <Text style={{ color: "white", fontWeight: "600", fontSize: 13 }}>Reset Price Filter</Text>
                </TouchableOpacity>
              )}
            </View>
          )
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#38A3A5"]} tintColor="#38A3A5" />
        }
      />
    </View>
  );
}
