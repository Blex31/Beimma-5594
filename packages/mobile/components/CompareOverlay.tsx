import { View, Text, TouchableOpacity, Modal, ScrollView, Image, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Scale, X, Star, ShoppingCart, Trash2, Check, Zap } from "lucide-react-native";
import { useRouter } from "expo-router";
import { api, getSessionId } from "../lib/api";
import { useCompare } from "../lib/compare";

export function CompareOverlay() {
  const {
    compareItems,
    removeFromCompare,
    clearCompare,
    isCompareOpen,
    openCompare,
    closeCompare,
  } = useCompare();

  const router = useRouter();
  const sessionId = getSessionId();
  const queryClient = useQueryClient();

  const addToCart = useMutation({
    mutationFn: async (productId: number) => {
      await (api.cart[":sessionId"] as any).$post({
        param: { sessionId },
        json: { productId, quantity: 1 },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart", sessionId] });
      Alert.alert("Added to Cart", "Product added to your cart.");
    },
  });

  if (compareItems.length === 0) return null;

  const lowestPrice =
    compareItems.length > 1
      ? Math.min(...compareItems.map((p) => p.price))
      : null;
  const highestRating =
    compareItems.length > 1
      ? Math.max(...compareItems.map((p) => p.rating ?? 0))
      : null;

  return (
    <>
      {/* Floating Bar */}
      {!isCompareOpen && (
        <View
          style={{
            position: "absolute",
            bottom: 68,
            left: 12,
            right: 12,
            zIndex: 50,
            backgroundColor: "white",
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "#B5DDDA",
            paddingHorizontal: 12,
            paddingVertical: 10,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.14,
            shadowRadius: 10,
            elevation: 8,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                backgroundColor: "#E6F2EF",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Scale size={16} color="#23676A" />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                {compareItems.map((item) => (
                  <View key={item.id} style={{ position: "relative" }}>
                    <Image
                      source={{
                        uri:
                          item.image ||
                          "https://images.unsplash.com/photo-1542838132-92c53300491e?w=80&h=80&fit=crop",
                      }}
                      style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: "#f3f4f6" }}
                    />
                    <TouchableOpacity
                      onPress={() => removeFromCompare(item.id)}
                      style={{
                        position: "absolute",
                        top: -4,
                        right: -4,
                        width: 15,
                        height: 15,
                        borderRadius: 8,
                        backgroundColor: "#ef4444",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <X size={9} color="white" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginLeft: 8 }}>
            <TouchableOpacity onPress={clearCompare} style={{ paddingHorizontal: 6, paddingVertical: 6 }}>
              <Text style={{ fontSize: 12, color: "#6b7280", fontWeight: "600" }}>Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={openCompare}
              style={{
                backgroundColor: "#38A3A5",
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Scale size={13} color="white" />
              <Text style={{ color: "white", fontSize: 12, fontWeight: "700" }}>
                Compare ({compareItems.length})
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Side-by-Side Comparison Modal */}
      <Modal visible={isCompareOpen} animationType="slide" onRequestClose={closeCompare}>
        <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc" }}>
          {/* Header */}
          <View
            style={{
              backgroundColor: "white",
              paddingHorizontal: 16,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: "#f3f4f6",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: "#dcfce7",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Scale size={18} color="#23676A" />
              </View>
              <View>
                <Text style={{ fontSize: 17, fontWeight: "bold", color: "#111827" }}>
                  Compare Products
                </Text>
                <Text style={{ fontSize: 12, color: "#6b7280" }}>
                  {compareItems.length} item{compareItems.length === 1 ? "" : "s"} selected
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <TouchableOpacity
                onPress={clearCompare}
                style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
              >
                <Trash2 size={14} color="#dc2626" />
                <Text style={{ fontSize: 12, fontWeight: "600", color: "#dc2626" }}>Clear</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={closeCompare}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: "#f3f4f6",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={18} color="#374151" />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16 }}>
            {compareItems.length < 2 && (
              <View
                style={{
                  backgroundColor: "#fef3c7",
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 14,
                  borderWidth: 1,
                  borderColor: "#fde68a",
                }}
              >
                <Text style={{ fontSize: 12, color: "#92400e", fontWeight: "500" }}>
                  Select at least one more product with the Compare button to compare attributes side by side.
                </Text>
              </View>
            )}

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: 12 }}>
                {compareItems.map((product) => {
                  const isBestPrice = lowestPrice !== null && product.price === lowestPrice;
                  const ratingVal = product.rating ?? 0;
                  const isTopRated =
                    highestRating !== null && highestRating > 0 && ratingVal === highestRating;
                  const inStock =
                    product.inStock !== undefined ? product.inStock : (product.stock ?? 1) > 0;
                  const discount = product.originalPrice
                    ? Math.round(
                        ((product.originalPrice - product.price) / product.originalPrice) * 100
                      )
                    : 0;

                  return (
                    <View
                      key={product.id}
                      style={{
                        width: 210,
                        backgroundColor: "white",
                        borderRadius: 16,
                        padding: 14,
                        borderWidth: 1,
                        borderColor: "#e5e7eb",
                      }}
                    >
                      {/* Image & remove */}
                      <View style={{ position: "relative", marginBottom: 10 }}>
                        <TouchableOpacity
                          onPress={() => {
                            closeCompare();
                            router.push(`/product/${product.id}` as any);
                          }}
                        >
                          <Image
                            source={{
                              uri:
                                product.image ||
                                "https://images.unsplash.com/photo-1542838132-92c53300491e?w=240&h=180&fit=crop",
                            }}
                            style={{
                              width: "100%",
                              height: 120,
                              borderRadius: 12,
                              backgroundColor: "#f3f4f6",
                            }}
                            resizeMode="cover"
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => removeFromCompare(product.id)}
                          style={{
                            position: "absolute",
                            top: 6,
                            right: 6,
                            width: 26,
                            height: 26,
                            borderRadius: 13,
                            backgroundColor: "rgba(255,255,255,0.95)",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <X size={14} color="#ef4444" />
                        </TouchableOpacity>
                      </View>

                      {/* Name & Category */}
                      <Text
                        style={{ fontSize: 15, fontWeight: "bold", color: "#111827", minHeight: 38 }}
                        numberOfLines={2}
                      >
                        {product.name}
                      </Text>
                      {product.categoryName ? (
                        <View
                          style={{
                            alignSelf: "flex-start",
                            backgroundColor: "#dcfce7",
                            borderRadius: 10,
                            paddingHorizontal: 8,
                            paddingVertical: 2,
                            marginTop: 4,
                          }}
                        >
                          <Text style={{ fontSize: 10, fontWeight: "600", color: "#23676A" }}>
                            {product.categoryName}
                          </Text>
                        </View>
                      ) : null}

                      {/* Price */}
                      <View style={{ borderTopWidth: 1, borderTopColor: "#f3f4f6", marginTop: 12, paddingTop: 10 }}>
                        <Text style={{ fontSize: 10, fontWeight: "700", color: "#9ca3af", textTransform: "uppercase" }}>
                          Price
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3, flexWrap: "wrap" }}>
                          <Text style={{ fontSize: 16, fontWeight: "bold", color: "#38A3A5" }}>
                            KES {product.price}
                          </Text>
                          {isBestPrice && (
                            <View style={{ backgroundColor: "#dcfce7", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
                              <Text style={{ fontSize: 9, fontWeight: "bold", color: "#23676A" }}>
                                Lowest
                              </Text>
                            </View>
                          )}
                        </View>
                        {product.originalPrice ? (
                          <Text style={{ fontSize: 11, color: "#9ca3af", marginTop: 2 }}>
                            Was KES {product.originalPrice} (-{discount}%)
                          </Text>
                        ) : null}
                      </View>

                      {/* Rating */}
                      <View style={{ borderTopWidth: 1, borderTopColor: "#f3f4f6", marginTop: 10, paddingTop: 10 }}>
                        <Text style={{ fontSize: 10, fontWeight: "700", color: "#9ca3af", textTransform: "uppercase" }}>
                          Rating
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4, flexWrap: "wrap" }}>
                          <Star size={14} color="#f59e0b" fill="#f59e0b" />
                          <Text style={{ fontSize: 13, fontWeight: "700", color: "#111827" }}>
                            {ratingVal ? ratingVal.toFixed(1) : "—"}
                          </Text>
                          <Text style={{ fontSize: 11, color: "#9ca3af" }}>
                            ({product.reviewCount || 0})
                          </Text>
                          {isTopRated && (
                            <View style={{ backgroundColor: "#fef3c7", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
                              <Text style={{ fontSize: 9, fontWeight: "bold", color: "#b45309" }}>
                                Top Rated
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>

                      {/* Unit & Stock */}
                      <View style={{ borderTopWidth: 1, borderTopColor: "#f3f4f6", marginTop: 10, paddingTop: 10 }}>
                        <Text style={{ fontSize: 10, fontWeight: "700", color: "#9ca3af", textTransform: "uppercase" }}>
                          Unit & Stock
                        </Text>
                        <Text style={{ fontSize: 12, color: "#374151", marginTop: 3 }}>
                          per {product.unit}
                        </Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
                          {inStock ? (
                            <>
                              <Check size={12} color="#16a34a" />
                              <Text style={{ fontSize: 11, fontWeight: "600", color: "#16a34a" }}>
                                In Stock
                              </Text>
                            </>
                          ) : (
                            <Text style={{ fontSize: 11, fontWeight: "600", color: "#dc2626" }}>
                              Out of Stock
                            </Text>
                          )}
                        </View>
                      </View>

                      {/* Highlights */}
                      <View style={{ borderTopWidth: 1, borderTopColor: "#f3f4f6", marginTop: 10, paddingTop: 10 }}>
                        <Text style={{ fontSize: 10, fontWeight: "700", color: "#9ca3af", textTransform: "uppercase" }}>
                          Deals
                        </Text>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                          {product.isFlashSale && (
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: "#ffedd5", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
                              <Zap size={10} color="#ea580c" />
                              <Text style={{ fontSize: 10, fontWeight: "600", color: "#ea580c" }}>Flash Sale</Text>
                            </View>
                          )}
                          {product.isBestSeller && (
                            <View style={{ backgroundColor: "#dcfce7", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
                              <Text style={{ fontSize: 10, fontWeight: "600", color: "#23676A" }}>Best Seller</Text>
                            </View>
                          )}
                          {!product.isFlashSale && !product.isBestSeller && (
                            <Text style={{ fontSize: 11, color: "#9ca3af" }}>Standard</Text>
                          )}
                        </View>
                      </View>

                      {/* Description */}
                      <View style={{ borderTopWidth: 1, borderTopColor: "#f3f4f6", marginTop: 10, paddingTop: 10, flex: 1 }}>
                        <Text style={{ fontSize: 10, fontWeight: "700", color: "#9ca3af", textTransform: "uppercase" }}>
                          Description
                        </Text>
                        <Text style={{ fontSize: 12, color: "#4b5563", lineHeight: 17, marginTop: 4 }}>
                          {product.description || "Fresh quality grocery product delivered fast."}
                        </Text>
                      </View>

                      {/* Add to Cart */}
                      <TouchableOpacity
                        onPress={() => addToCart.mutate(product.id)}
                        disabled={!inStock || addToCart.isPending}
                        style={{
                          marginTop: 14,
                          backgroundColor: inStock ? "#38A3A5" : "#d1d5db",
                          borderRadius: 10,
                          paddingVertical: 10,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                        }}
                      >
                        <ShoppingCart size={14} color="white" />
                        <Text style={{ color: "white", fontWeight: "700", fontSize: 12 }}>
                          Add to Cart
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
