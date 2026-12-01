import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export interface ComparableProduct {
  id: number;
  name: string;
  price: number;
  image?: string | null;
  unit?: string | null;
  rating?: number | null;
  stock?: number | null;
  categoryName?: string | null;
}

interface CompareValue {
  items: ComparableProduct[];
  isCompared: (id: number) => boolean;
  toggle: (product: ComparableProduct) => void;
  remove: (id: number) => void;
  clear: () => void;
  open: boolean;
  setOpen: (value: boolean) => void;
  limitMessage: string | null;
}
const KEY = "beimma_compare_items";
const Context = createContext<CompareValue | null>(null);

export function CompareProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ComparableProduct[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = window.localStorage.getItem(KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 4) : [];
    } catch { return []; }
  });
  const [open, setOpen] = useState(false);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);

  useEffect(() => {
    try { window.localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage unavailable */ }
  }, [items]);

  const isCompared = useCallback((id: number) => items.some(item => item.id === id), [items]);
  const toggle = useCallback((product: ComparableProduct) => {
    setItems(current => {
      if (current.some(item => item.id === product.id)) return current.filter(item => item.id !== product.id);
      if (current.length >= 4) { setLimitMessage("Compare up to four products at a time."); return current; }
      return [...current, product];
    });
  }, []);
  const remove = useCallback((id: number) => setItems(current => current.filter(item => item.id !== id)), []);
  const clear = useCallback(() => { setItems([]); setOpen(false); }, []);
  const value = useMemo(() => ({ items, isCompared, toggle, remove, clear, open, setOpen, limitMessage }), [items,isCompared,toggle,remove,clear,open,limitMessage]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useCompare() {
  const value = useContext(Context);
  if (!value) throw new Error("useCompare must be used inside CompareProvider");
  return value;
}
