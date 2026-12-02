import { createContext, useContext, useState, useCallback } from "react";
import { Alert } from "react-native";

export interface ComparableProduct {
  id: number;
  name: string;
  description?: string | null;
  price: number;
  originalPrice?: number | null;
  image?: string | null;
  unit: string;
  stock?: number | null;
  inStock?: boolean;
  rating?: number | null;
  reviewCount?: number | null;
  categoryName?: string | null;
  isFeatured?: boolean | null;
  isFlashSale?: boolean | null;
  isBestSeller?: boolean | null;
}

interface CompareContextValue {
  compareItems: ComparableProduct[];
  isCompared: (id: number) => boolean;
  toggleCompare: (product: ComparableProduct) => void;
  removeFromCompare: (id: number) => void;
  clearCompare: () => void;
  isCompareOpen: boolean;
  openCompare: () => void;
  closeCompare: () => void;
  maxItems: number;
}

const MAX_COMPARE_ITEMS = 4;

const CompareContext = createContext<CompareContextValue | null>(null);

export function CompareProvider({ children }: { children: React.ReactNode }) {
  const [compareItems, setCompareItems] = useState<ComparableProduct[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);

  const isCompared = useCallback(
    (id: number) => compareItems.some((item) => item.id === id),
    [compareItems]
  );

  const toggleCompare = useCallback((product: ComparableProduct) => {
    setCompareItems((prev) => {
      if (prev.some((item) => item.id === product.id)) {
        return prev.filter((item) => item.id !== product.id);
      }
      if (prev.length >= MAX_COMPARE_ITEMS) {
        Alert.alert(
          "Comparison Limit",
          `You can compare up to ${MAX_COMPARE_ITEMS} products at a time.`
        );
        return prev;
      }
      return [...prev, product];
    });
  }, []);

  const removeFromCompare = useCallback((id: number) => {
    setCompareItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next.length === 0) setIsCompareOpen(false);
      return next;
    });
  }, []);

  const clearCompare = useCallback(() => {
    setCompareItems([]);
    setIsCompareOpen(false);
  }, []);

  return (
    <CompareContext.Provider
      value={{
        compareItems,
        isCompared,
        toggleCompare,
        removeFromCompare,
        clearCompare,
        isCompareOpen,
        openCompare: () => setIsCompareOpen(true),
        closeCompare: () => setIsCompareOpen(false),
        maxItems: MAX_COMPARE_ITEMS,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare() {
  const ctx = useContext(CompareContext);
  if (!ctx) {
    throw new Error("useCompare must be used inside CompareProvider");
  }
  return ctx;
}
