import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Layout } from "../components/Layout";
import { ProductCard } from "../components/ProductCard";
import { useSearch } from "wouter";
import { useState, useEffect, useMemo } from "react";
import { SlidersHorizontal, X, Check } from "lucide-react";
import { ProductGridSkeleton } from "../components/ui/Skeleton";
import { useCustomerMode } from "../lib/customer-mode";
import { Link } from "wouter";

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

const DEFAULT_MIN_PRICE = 0;
const DEFAULT_MAX_PRICE = 500;

export default function ProductsPage() {
  const searchStr = useSearch();
  const { mode } = useCustomerMode();
  const params = new URLSearchParams(searchStr);
  const [searchInput, setSearchInput] = useState(params.get("search") || "");
  const [selectedCategory, setSelectedCategory] = useState<string>(params.get("categoryId") || "");
  const [filter, setFilter] = useState({
    flashSale: params.get("flashSale") === "true",
    bestSeller: params.get("bestSeller") === "true",
    featured: params.get("featured") === "true",
  });
  const [showFilters, setShowFilters] = useState(false);

  // Price filter state
  const [selectedBuckets, setSelectedBuckets] = useState<string[]>([]);
  const [minPrice, setMinPrice] = useState<number>(DEFAULT_MIN_PRICE);
  const [maxPrice, setMaxPrice] = useState<number>(DEFAULT_MAX_PRICE);
  const [sliderActive, setSliderActive] = useState(false);

  useEffect(() => {
    const nextParams = new URLSearchParams(searchStr);
    setSearchInput(nextParams.get("search") || "");
    setSelectedCategory(nextParams.get("categoryId") || "");
    setFilter({
      flashSale: nextParams.get("flashSale") === "true",
      bestSeller: nextParams.get("bestSeller") === "true",
      featured: nextParams.get("featured") === "true",
    });
  }, [searchStr]);

  const { data: catData } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.categories.$get()).json(),
  });

  const queryParams: Record<string, string> = {};
  if (searchInput) queryParams.search = searchInput;
  if (selectedCategory) queryParams.categoryId = selectedCategory;
  if (filter.flashSale) queryParams.flashSale = "true";
  if (filter.bestSeller) queryParams.bestSeller = "true";
  if (filter.featured) queryParams.featured = "true";
  if (sliderActive) {
    queryParams.minPrice = String(minPrice);
    queryParams.maxPrice = String(maxPrice);
  }

  const { data: productsData, isLoading } = useQuery({
    queryKey: ["products", queryParams],
    queryFn: async () => (await api.products.$get({ query: queryParams })).json(),
  });

  const categories = catData?.categories || [];
  const rawProducts = productsData?.products || [];
  const [catalogCeiling, setCatalogCeiling] = useState(DEFAULT_MAX_PRICE);

  useEffect(() => {
    const maxFound = rawProducts.reduce((acc: number, p: any) => Math.max(acc, Number(p.price) || 0), 0);
    const nextCeiling = Math.max(DEFAULT_MAX_PRICE, Math.ceil(maxFound / 50) * 50);
    setCatalogCeiling((prev) => {
      const updated = Math.max(prev, nextCeiling);
      if (!sliderActive) setMaxPrice(updated);
      return updated;
    });
  }, [rawProducts, sliderActive]);

  // Apply multi-select price category buckets when active
  const products = useMemo(() => {
    if (selectedBuckets.length === 0) return rawProducts;
    const activeRanges = PRICE_BUCKETS.filter((b) => selectedBuckets.includes(b.id));
    return rawProducts.filter((p: any) =>
      activeRanges.some((r) => p.price >= r.min && (r.max === null || p.price <= r.max))
    );
  }, [rawProducts, selectedBuckets]);

  const toggleBucket = (bucketId: string) => {
    setSliderActive(false);
    setMinPrice(DEFAULT_MIN_PRICE);
    setMaxPrice(catalogCeiling);
    setSelectedBuckets((prev) =>
      prev.includes(bucketId) ? prev.filter((id) => id !== bucketId) : [...prev, bucketId]
    );
  };

  const handleMinSlider = (val: number) => {
    const clamped = Math.min(val, maxPrice - 10);
    setSelectedBuckets([]);
    setSliderActive(true);
    setMinPrice(Math.max(0, clamped));
  };

  const handleMaxSlider = (val: number) => {
    const clamped = Math.max(val, minPrice + 10);
    setSelectedBuckets([]);
    setSliderActive(true);
    setMaxPrice(Math.min(catalogCeiling, clamped));
  };

  const resetPriceFilter = () => {
    setSelectedBuckets([]);
    setSliderActive(false);
    setMinPrice(DEFAULT_MIN_PRICE);
    setMaxPrice(catalogCeiling);
  };

  const hasBudgetFilter = selectedBuckets.length > 0 || sliderActive;
  const minPct = Math.round((minPrice / catalogCeiling) * 100);
  const maxPct = Math.round((maxPrice / catalogCeiling) * 100);

  const catIcons: Record<string, string> = {
    Fruits: "🍎", Vegetables: "🥦", Dairy: "🥛", Bakery: "🍞",
    Meat: "🥩", Beverages: "🧃", Snacks: "🍿", Frozen: "🧊",
    Pantry: "🫙", "Personal Care": "🧴"
  };

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">{mode === "mama_mboga" ? "Restock your shop" : "Fresh produce for home"}</h1>
        <p className="text-gray-500 text-sm">{products.length} items available {mode === "mama_mboga" ? "· Build a larger restock basket, then request bulk pricing" : "· Browse and add the quantities you need"}</p>
      </div>

      {mode === "mama_mboga" && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F5F5DC] p-4"><p className="text-sm text-[#23676A]">Buying for resale? Add your restock quantities, then ask Beimma for a bulk quote.</p><Link to="/business-quote" className="text-sm font-bold text-[#23676A] underline">Request bulk pricing</Link></div>}

      {/* Search + Filter bar */}
      <div className="flex gap-3 mb-4">
        <div className="flex-1 relative">
          <input
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            placeholder="Search by product name or category..."
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:border-green-500 text-sm bg-white"
          />
          {searchInput && (
            <button onClick={() => setSearchInput("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
              <X size={16} />
            </button>
          )}
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl border font-medium text-sm transition-colors"
          style={{
            background: showFilters ? "#38A3A5" : "white",
            color: showFilters ? "white" : "#374151",
            borderColor: showFilters ? "#38A3A5" : "#e5e7eb"
          }}
        >
          <SlidersHorizontal size={16} /> Filters
        </button>
      </div>

      {/* Deal Filter chips */}
      {showFilters && (
        <div className="flex gap-2 mb-4 flex-wrap animate-fade-up">
          {[
            { key: "flashSale", label: "🔥 Flash Sale" },
            { key: "bestSeller", label: "⭐ Best Sellers" },
            { key: "featured", label: "✨ Featured" },
          ].map(f => (
            <button
              key={f.key}
              onClick={() => setFilter(prev => ({ ...prev, [f.key]: !prev[f.key as keyof typeof filter] }))}
              className="px-4 py-2 rounded-full text-sm font-medium border transition-all"
              style={{
                background: filter[f.key as keyof typeof filter] ? "#38A3A5" : "white",
                color: filter[f.key as keyof typeof filter] ? "white" : "#374151",
                borderColor: filter[f.key as keyof typeof filter] ? "#38A3A5" : "#e5e7eb"
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Category pills */}
      <div className="flex gap-2 overflow-x-auto pb-3 mb-4">
        <button
          onClick={() => setSelectedCategory("")}
          className="flex-shrink-0 px-4 py-2 rounded-full text-sm font-medium border transition-all"
          style={{
            background: !selectedCategory ? "#38A3A5" : "white",
            color: !selectedCategory ? "white" : "#374151",
            borderColor: !selectedCategory ? "#38A3A5" : "#e5e7eb"
          }}
        >
          All
        </button>
        {categories.map((cat: any) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(selectedCategory === String(cat.id) ? "" : String(cat.id))}
            className="flex-shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium border transition-all"
            style={{
              background: selectedCategory === String(cat.id) ? "#38A3A5" : "white",
              color: selectedCategory === String(cat.id) ? "white" : "#374151",
              borderColor: selectedCategory === String(cat.id) ? "#38A3A5" : "#e5e7eb"
            }}
          >
            <span>{catIcons[cat.name] || cat.icon}</span>
            {cat.name}
          </button>
        ))}
      </div>

      {/* Budget / Price Range Slider + Multi-Select Price Tiers */}
      <div className="card bg-white p-4 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-gray-900">Budget & Price Filter</span>
            {hasBudgetFilter && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-800">
                {selectedBuckets.length > 0
                  ? `${selectedBuckets.length} tier${selectedBuckets.length === 1 ? "" : "s"} selected`
                  : `KES ${minPrice} – KES ${maxPrice}`}
              </span>
            )}
          </div>
          {hasBudgetFilter && (
            <button
              type="button"
              onClick={resetPriceFilter}
              className="text-xs font-medium text-green-700 hover:underline"
            >
              Reset price
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
          {/* Multi-select Price Category Chips */}
          <div>
            <p className="text-xs font-medium text-gray-500 mb-2">Price Categories (Multi-select)</p>
            <div className="flex flex-wrap gap-2">
              {PRICE_BUCKETS.map((bucket) => {
                const active = selectedBuckets.includes(bucket.id);
                return (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() => toggleBucket(bucket.id)}
                    aria-pressed={active}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all"
                    style={{
                      background: active ? "#16a34a" : "#f9fafb",
                      color: active ? "white" : "#374151",
                      borderColor: active ? "#16a34a" : "#e5e7eb",
                    }}
                  >
                    {active && <Check size={12} />}
                    {bucket.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dual Range Slider */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-gray-500">Custom Price Range</span>
              <span className="font-bold text-green-700">
                KES {minPrice} – KES {maxPrice}
              </span>
            </div>
            <div className="relative h-7 flex items-center">
              <div className="w-full h-2 rounded-full bg-gray-200 relative overflow-hidden">
                <div
                  className="h-full bg-green-600 absolute"
                  style={{
                    left: `${minPct}%`,
                    width: `${Math.max(0, maxPct - minPct)}%`,
                  }}
                />
              </div>
              <input
                type="range"
                aria-label="Minimum price"
                min={0}
                max={catalogCeiling}
                step={10}
                value={minPrice}
                onChange={(e) => handleMinSlider(Number(e.target.value))}
                className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-green-600 [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow cursor-pointer"
              />
              <input
                type="range"
                aria-label="Maximum price"
                min={0}
                max={catalogCeiling}
                step={10}
                value={maxPrice}
                onChange={(e) => handleMaxSlider(Number(e.target.value))}
                className="absolute inset-0 w-full appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-green-700 [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow cursor-pointer"
              />
            </div>
            <div className="flex justify-between text-[11px] text-gray-400">
              <span>KES 0</span>
              <span>KES {catalogCeiling}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Products grid */}
      {isLoading ? (
        <ProductGridSkeleton count={10} />
      ) : products.length === 0 ? (
        <div className="text-center py-16">
          <div className="text-5xl mb-4">🔍</div>
          <p className="text-gray-500 font-medium">No products found</p>
          <p className="text-gray-400 text-sm mt-1">Try adjusting your search or budget filters</p>
          <button
            onClick={() => {
              setSearchInput("");
              setSelectedCategory("");
              setFilter({ flashSale: false, bestSeller: false, featured: false });
              resetPriceFilter();
            }}
            className="mt-4 btn-primary text-sm"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 pb-20">
          {products.map((p: any) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </Layout>
  );
}
