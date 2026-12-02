import { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import { useRouter } from "expo-router";
import { Tag, Zap, Sparkles, ArrowRight } from "lucide-react-native";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const CARD_WIDTH = SCREEN_WIDTH - 32;

interface PromoSlide {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  promoCode?: string;
  ctaLabel: string;
  route: string;
  bgColor: string;
  image: string;
  icon: "tag" | "zap" | "sparkles";
}

const PROMO_SLIDES: PromoSlide[] = [
  {
    id: "welcome-20",
    badge: "LIMITED TIME",
    title: "20% Off First Order",
    subtitle: "Fresh groceries delivered in 30 mins",
    promoCode: "WELCOME20",
    ctaLabel: "Shop Now",
    route: "/(tabs)/categories",
    bgColor: "#ea580c",
    image: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&h=320&fit=crop&auto=format&q=80",
    icon: "tag",
  },
  {
    id: "flash-deals",
    badge: "FLASH DISCOUNTS",
    title: "Up to 30% Off Produce",
    subtitle: "Crisp farm greens & ripe fruits",
    ctaLabel: "Flash Deals",
    route: "/(tabs)/categories?deal=flashSale",
    bgColor: "#15803d",
    image: "https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=600&h=320&fit=crop&auto=format&q=80",
    icon: "zap",
  },
  {
    id: "new-arrivals",
    badge: "NEW ARRIVALS",
    title: "Sweet Seasonal Berries",
    subtitle: "Just stocked — fresh orchard picks",
    ctaLabel: "Explore New",
    route: "/(tabs)/categories?deal=featured",
    bgColor: "#0284c7",
    image: "https://images.unsplash.com/photo-1464965911861-746a04b4bca6?w=600&h=320&fit=crop&auto=format&q=80",
    icon: "sparkles",
  },
  {
    id: "best-sellers",
    badge: "TOP RATED",
    title: "Customer Favorites",
    subtitle: "Everyday organic essentials",
    ctaLabel: "Best Sellers",
    route: "/(tabs)/categories?deal=bestSeller",
    bgColor: "#7c3aed",
    image: "https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?w=600&h=320&fit=crop&auto=format&q=80",
    icon: "sparkles",
  },
];

function BannerSlide({
  slide,
  isNearActive,
  onPress,
}: {
  slide: PromoSlide;
  isNearActive: boolean;
  onPress: () => void;
}) {
  const [imageLoaded, setImageLoaded] = useState(false);

  return (
    <TouchableOpacity
      activeOpacity={0.92}
      onPress={onPress}
      style={{
        width: CARD_WIDTH,
        backgroundColor: slide.bgColor,
        borderRadius: 16,
        overflow: "hidden",
        flexDirection: "row",
        minHeight: 148,
      }}
    >
      <View style={{ flex: 1.25, padding: 14, justifyContent: "space-between" }}>
        <View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              alignSelf: "flex-start",
              backgroundColor: "rgba(255,255,255,0.24)",
              borderRadius: 12,
              paddingHorizontal: 8,
              paddingVertical: 3,
              marginBottom: 6,
            }}
          >
            {slide.icon === "tag" && <Tag size={10} color="white" />}
            {slide.icon === "zap" && <Zap size={10} color="white" />}
            {slide.icon === "sparkles" && <Sparkles size={10} color="white" />}
            <Text style={{ color: "white", fontSize: 9, fontWeight: "bold" }}>
              {slide.badge}
            </Text>
          </View>

          <Text style={{ color: "white", fontSize: 17, fontWeight: "bold", lineHeight: 21 }}>
            {slide.title}
          </Text>
          <Text style={{ color: "rgba(255,255,255,0.88)", fontSize: 11, marginTop: 3 }}>
            {slide.subtitle}
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
          <View
            style={{
              backgroundColor: "white",
              borderRadius: 14,
              paddingHorizontal: 10,
              paddingVertical: 5,
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
            }}
          >
            <Text style={{ color: "#111827", fontSize: 11, fontWeight: "700" }}>
              {slide.ctaLabel}
            </Text>
            <ArrowRight size={11} color="#111827" />
          </View>
          {slide.promoCode && (
            <View
              style={{
                backgroundColor: "rgba(0,0,0,0.22)",
                borderRadius: 12,
                paddingHorizontal: 8,
                paddingVertical: 5,
              }}
            >
              <Text style={{ color: "white", fontSize: 10, fontWeight: "bold", fontFamily: "monospace" }}>
                {slide.promoCode}
              </Text>
            </View>
          )}
        </View>
      </View>

      <View style={{ flex: 0.9, backgroundColor: "rgba(255,255,255,0.14)", position: "relative" }}>
        {!imageLoaded && (
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "rgba(255,255,255,0.16)",
            }}
          />
        )}
        {isNearActive && (
          <Image
            source={{ uri: slide.image }}
            onLoadEnd={() => setImageLoaded(true)}
            style={{
              width: "100%",
              height: "100%",
              opacity: imageLoaded ? 1 : 0,
            }}
            resizeMode="cover"
          />
        )}
      </View>
    </TouchableOpacity>
  );
}

export function PromoCarousel() {
  const router = useRouter();
  const listRef = useRef<FlatList<PromoSlide>>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (isDragging) return;
    const timer = setInterval(() => {
      const next = (activeIndex + 1) % PROMO_SLIDES.length;
      setActiveIndex(next);
      listRef.current?.scrollToIndex({ index: next, animated: true });
    }, 5000);
    return () => clearInterval(timer);
  }, [activeIndex, isDragging]);

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const idx = Math.round(offsetX / CARD_WIDTH);
    if (idx >= 0 && idx < PROMO_SLIDES.length) {
      setActiveIndex(idx);
    }
    setIsDragging(false);
  };

  return (
    <View style={{ marginBottom: 20 }}>
      <FlatList
        ref={listRef}
        data={PROMO_SLIDES}
        horizontal
        pagingEnabled
        snapToInterval={CARD_WIDTH}
        snapToAlignment="start"
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={2}
        removeClippedSubviews
        onScrollBeginDrag={() => setIsDragging(true)}
        onMomentumScrollEnd={handleMomentumEnd}
        getItemLayout={(_, index) => ({
          length: CARD_WIDTH,
          offset: CARD_WIDTH * index,
          index,
        })}
        renderItem={({ item, index }) => {
          const isNearActive =
            index === activeIndex ||
            index === (activeIndex + 1) % PROMO_SLIDES.length ||
            index === (activeIndex - 1 + PROMO_SLIDES.length) % PROMO_SLIDES.length;

          return (
            <BannerSlide
              slide={item}
              isNearActive={isNearActive}
              onPress={() => router.push(item.route as any)}
            />
          );
        }}
      />

      {/* Pagination Dots */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
          gap: 6,
          marginTop: 10,
        }}
      >
        {PROMO_SLIDES.map((slide, idx) => (
          <TouchableOpacity
            key={slide.id}
            onPress={() => {
              setActiveIndex(idx);
              listRef.current?.scrollToIndex({ index: idx, animated: true });
            }}
            style={{
              height: 6,
              width: idx === activeIndex ? 20 : 6,
              borderRadius: 3,
              backgroundColor: idx === activeIndex ? "#16a34a" : "#d1d5db",
            }}
          />
        ))}
      </View>
    </View>
  );
}
