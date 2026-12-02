import { useState, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  ScrollView,
  ActivityIndicator,
  Keyboard,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Search, X, Plus, Check, WifiOff } from "lucide-react-native";
import { api, getSessionId } from "../lib/api";
import { useIsOffline } from "../lib/queryClient";

interface GlobalSearchShellProps {
  children: React.ReactNode;
}

export function GlobalSearchShell({ children }: GlobalSearchShellProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const sessionId = getSessionId();
  const isOffline = useIsOffline();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(118);
  const [addedId, setAddedId] = useState<number | null>(null);

  const { data: catData } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.categories.$get()).json(),
  });

  const { data: allProductsData, isLoading: productsLoading } = useQuery({
    queryKey: ["products", "all"],
    queryFn: async () => (await api.products.$get({ query: {} })).json(),
  });

  const addToCart = useMutation({
    mutationFn: async (productId: number) => {
      await (api.cart[":sessionId"] as any).$post({
        param: { sessionId },
        json: { productId, quantity: 1 },
      });
      return productId;
    },
    onSuccess: (productId) => {
      queryClient.invalidateQueries({ queryKey: ["cart", sessionId] });
      setAddedId(productId);
      setTimeout(() => setAddedId(null), 1200);
    },
  });

  const categories = (catData as any)?.categories ?? [];
  const allProducts = (allProductsData as any)?.products ?? [];

  const categoryNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return allProducts.filter((product: any) => {
      const catName = (
        product.categoryName ||
        categoryNameMap.get(product.categoryId) ||
        ""
      ).toLowerCase();

      if (selectedCategoryId !== null && product.categoryId !== selectedCategoryId) {
        return false;
      }

      if (!term) {
        return selectedCategoryId !== null;
      }

      return (
        product.name.toLowerCase().includes(term) ||
        catName.includes(term) ||
        (product.description || "").toLowerCase().includes(term)
      );
    });
  }, [allProducts, categoryNameMap, searchQuery, selectedCategoryId]);

  const matchingCategories = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return categories;
    return categories.filter((c: any) => c.name.toLowerCase().includes(term));
  }, [categories, searchQuery]);

  const showResultsOverlay =
    searchQuery.trim().length > 0 || selectedCategoryId !== null || isFocused;

  const closeSearch = () => {
    setSearchQuery("");
    setSelectedCategoryId(null);
    setIsFocused(false);
    Keyboard.dismiss();
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#f9fafb" }}>
      {/* Persistent Global Green Header */}
      <SafeAreaView
        edges={["top", "left", "right"]}
        style={{ backgroundColor: "#16a34a", zIndex: 60 }}
        onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
      >
        <View style={{ paddingHorizontal: 16, paddingBottom: 14, paddingTop: 6 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 10,
            }}
          >
            <View>
              <Text style={{ color: "#bbf7d0", fontSize: 11 }}>Deliver to</Text>
              <Text style={{ color: "white", fontSize: 15, fontWeight: "bold" }}>
                Nairobi, Kenya 📍
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {isOffline && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    backgroundColor: "#f97316",
                    borderRadius: 20,
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                  }}
                >
                  <WifiOff size={11} color="white" />
                  <Text style={{ color: "white", fontSize: 11, fontWeight: "700" }}>
                    Offline
                  </Text>
                </View>
              )}
              <View
                style={{
                  backgroundColor: "rgba(255,255,255,0.2)",
                  borderRadius: 20,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}
              >
                <Text style={{ color: "white", fontSize: 11, fontWeight: "600" }}>
                  ⚡ 30 min
                </Text>
              </View>
            </View>
          </View>

          {/* Global Real-Time Search Input */}
          <View
            style={{
              backgroundColor: "white",
              borderRadius: 50,
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 14,
              paddingVertical: 9,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: 0.08,
              shadowRadius: 3,
              elevation: 2,
            }}
          >
            <Search color="#9ca3af" size={16} />
            <TextInput
              style={{ flex: 1, marginLeft: 8, fontSize: 13, color: "#111827", paddingVertical: 0 }}
              placeholder="Search products or categories..."
              placeholderTextColor="#9ca3af"
              value={searchQuery}
              onFocus={() => setIsFocused(true)}
              onChangeText={(text) => {
                setSearchQuery(text);
                if (!isFocused) setIsFocused(true);
              }}
              returnKeyType="search"
              autoCorrect={false}
            />
            {(searchQuery.length > 0 || selectedCategoryId !== null || isFocused) && (
              <TouchableOpacity
                onPress={closeSearch}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel="Close search"
              >
                <X color="#6b7280" size={16} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </SafeAreaView>

      {/* Tab Content */}
      <View style={{ flex: 1 }}>{children}</View>

      {/* Real-Time Search Results Overlay */}
      {showResultsOverlay && (
        <View
          style={{
            position: "absolute",
            top: headerHeight,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "#f8fafc",
            zIndex: 50,
          }}
        >
          {/* Category Filter Chips */}
          {categories.length > 0 && (
            <View
              style={{
                backgroundColor: "white",
                borderBottomWidth: 1,
                borderBottomColor: "#e5e7eb",
                paddingVertical: 10,
              }}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingHorizontal: 14, gap: 8 }}
              >
                <TouchableOpacity
                  onPress={() => setSelectedCategoryId(null)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 20,
                    backgroundColor: selectedCategoryId === null ? "#16a34a" : "#f3f4f6",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: selectedCategoryId === null ? "white" : "#374151",
                    }}
                  >
                    All
                  </Text>
                </TouchableOpacity>
                {matchingCategories.map((cat: any) => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      onPress={() =>
                        setSelectedCategoryId((prev) => (prev === cat.id ? null : cat.id))
                      }
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 20,
                        backgroundColor: active ? "#16a34a" : "#f3f4f6",
                      }}
                    >
                      <Text style={{ fontSize: 12 }}>{cat.icon}</Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "600",
                          color: active ? "white" : "#374151",
                        }}
                      >
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Results List */}
          {searchQuery.trim().length === 0 && selectedCategoryId === null ? (
            <View style={{ padding: 24, alignItems: "center" }}>
              <Text style={{ fontSize: 14, fontWeight: "600", color: "#374151" }}>
                Start typing or pick a category
              </Text>
              <Text style={{ fontSize: 12, color: "#9ca3af", marginTop: 4, textAlign: "center" }}>
                Filter groceries in real time by product name or category
              </Text>
            </View>
          ) : productsLoading && allProducts.length === 0 ? (
            <View style={{ padding: 40, alignItems: "center" }}>
              <ActivityIndicator size="large" color="#16a34a" />
            </View>
          ) : (
            <FlatList
              data={filteredProducts}
              keyExtractor={(item) => item.id.toString()}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
              ListHeaderComponent={
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <Text style={{ fontSize: 12, color: "#6b7280", fontWeight: "500" }}>
                    {filteredProducts.length} result{filteredProducts.length === 1 ? "" : "s"}
                    {isOffline ? " (cached offline)" : ""}
                  </Text>
                  <TouchableOpacity onPress={closeSearch}>
                    <Text style={{ fontSize: 12, color: "#16a34a", fontWeight: "600" }}>
                      Done
                    </Text>
                  </TouchableOpacity>
                </View>
              }
              ListEmptyComponent={
                <View style={{ paddingTop: 48, alignItems: "center" }}>
                  <Text style={{ fontSize: 36, marginBottom: 10 }}>🔍</Text>
                  <Text style={{ fontSize: 15, fontWeight: "600", color: "#374151" }}>
                    No matching products
                  </Text>
                  <Text style={{ fontSize: 13, color: "#9ca3af", marginTop: 4 }}>
                    Try another product name or category
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const catName =
                  item.categoryName || categoryNameMap.get(item.categoryId);
                const isAdded = addedId === item.id;
                return (
                  <TouchableOpacity
                    onPress={() => {
                      closeSearch();
                      router.push(`/product/${item.id}` as any);
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: "white",
                      borderRadius: 14,
                      padding: 10,
                      marginBottom: 10,
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: 0.05,
                      shadowRadius: 3,
                      elevation: 1,
                    }}
                  >
                    <Image
                      source={{
                        uri:
                          item.image ||
                          "https://images.unsplash.com/photo-1542838132-92c53300491e?w=100&h=100&fit=crop",
                      }}
                      style={{ width: 54, height: 54, borderRadius: 10, backgroundColor: "#f3f4f6" }}
                      resizeMode="cover"
                    />
                    <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                      <Text
                        style={{ fontSize: 14, fontWeight: "600", color: "#111827" }}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }}>
                        {catName && (
                          <View
                            style={{
                              backgroundColor: "#dcfce7",
                              borderRadius: 12,
                              paddingHorizontal: 8,
                              paddingVertical: 2,
                            }}
                          >
                            <Text style={{ fontSize: 10, color: "#15803d", fontWeight: "600" }}>
                              {catName}
                            </Text>
                          </View>
                        )}
                        <Text style={{ fontSize: 11, color: "#9ca3af" }}>per {item.unit}</Text>
                      </View>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 6 }}>
                      <Text style={{ fontSize: 13, fontWeight: "bold", color: "#16a34a" }}>
                        KES {item.price}
                      </Text>
                      {!isOffline && (
                        <TouchableOpacity
                          onPress={(e) => {
                            e.stopPropagation?.();
                            addToCart.mutate(item.id);
                          }}
                          disabled={addToCart.isPending}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 14,
                            backgroundColor: isAdded ? "#15803d" : "#16a34a",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {isAdded ? (
                            <Check size={14} color="white" />
                          ) : (
                            <Plus size={14} color="white" />
                          )}
                        </TouchableOpacity>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      )}
    </View>
  );
}
