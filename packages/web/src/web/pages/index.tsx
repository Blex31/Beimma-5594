import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Layout } from "../components/Layout";
import { ProductCard } from "../components/ProductCard";
import { Link, useLocation } from "wouter";
import { Clock, Shield, Truck, ChevronRight, Zap, Star, Package } from "lucide-react";
import { Skeleton, ProductGridSkeleton } from "../components/ui/Skeleton";
import { PromoCarousel } from "../components/PromoCarousel";
import { useCustomerMode } from "../lib/customer-mode";

export default function HomePage() {
  const [, navigate] = useLocation();
  const { mode } = useCustomerMode();

  const { data: catData, isLoading: catsLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.categories.$get()).json(),
  });

  const { data: bestSellers, isLoading: bsLoading } = useQuery({
    queryKey: ["products", "bestSeller"],
    queryFn: async () => (await api.products.$get({ query: { bestSeller: "true" } })).json(),
  });

  const { data: flashSales } = useQuery({
    queryKey: ["products", "flashSale"],
    queryFn: async () => (await api.products.$get({ query: { flashSale: "true" } })).json(),
  });

  const { data: featured } = useQuery({
    queryKey: ["products", "featured"],
    queryFn: async () => (await api.products.$get({ query: { featured: "true" } })).json(),
  });

  const categories = catData?.categories || [];
  const catIcons: Record<string, string> = {
    Fruits: "🍎", Vegetables: "🥦", Dairy: "🥛", Bakery: "🍞",
    Meat: "🥩", Beverages: "🧃", Snacks: "🍿", Frozen: "🧊",
    Pantry: "🫙", "Personal Care": "🧴"
  };

  return (
    <Layout>
      {/* Hero Banner */}
      <div className="relative rounded-2xl overflow-hidden mb-8 animate-fade-up"
        style={{ background: "linear-gradient(135deg, #23676A 0%, #38A3A5 60%, #75C7BD 100%)", minHeight: "220px" }}>
        <div className="absolute inset-0 opacity-10">
          {[
            { top: "18%", left: "12%" },
            { top: "68%", left: "24%" },
            { top: "30%", left: "48%" },
            { top: "72%", left: "64%" },
            { top: "22%", left: "82%" },
            { top: "58%", left: "90%" },
          ].map((pos, i) => (
            <div key={i} className="absolute rounded-full"
              style={{
                width: `${80 + i * 40}px`, height: `${80 + i * 40}px`,
                background: "white", opacity: 0.15,
                top: pos.top, left: pos.left,
                transform: "translate(-50%,-50%)"
              }} />
          ))}
        </div>
        <div className="relative z-10 p-8 md:p-12 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-medium mb-3">
              <Zap size={12} /> {mode === "mama_mboga" ? "MAMA MBOGA · SMALL BUSINESS SUPPLY" : "RETAIL · FRESH PRODUCE FOR HOME"}
            </div>
            <h1 className="text-3xl md:text-4xl font-bold text-white leading-tight mb-2">
              {mode === "mama_mboga" ? <>Restock Your Shop<br /><span style={{ color: "#FFDA63" }}>With Beimma</span></> : <>Quality Produce<br /><span style={{ color: "#FFDA63" }}>For Your Home</span></>}
            </h1>
            <p className="text-green-100 text-sm mb-6 max-w-xs">
              {mode === "mama_mboga" ? "Build your restock list, tell us your market and request bulk pricing for your shop." : "Shop fresh produce for your household, with clear product units and simple checkout."}
            </p>
            <div className="flex gap-3 flex-wrap">
              <Link to={mode === "mama_mboga" ? "/products?buyer=mama_mboga" : "/products"}>
                <button className="bg-white font-semibold px-6 py-2.5 rounded-full text-sm transition-all hover:bg-green-50 hover:scale-105"
                  style={{ color: "#38A3A5" }}>
                  {mode === "mama_mboga" ? "Build my restock list" : "Shop for home"}
                </button>
              </Link>
              <Link to={mode === "mama_mboga" ? "/business-quote" : "/orders"}>
                <button className="border-2 border-white/50 text-white font-semibold px-6 py-2.5 rounded-full text-sm hover:bg-white/10 transition-all">
                  {mode === "mama_mboga" ? "Request bulk pricing" : "View my orders"}
                </button>
              </Link>
            </div>
          </div>
          <div className="hidden md:block text-8xl select-none">🛒</div>
        </div>
      </div>


      <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4">
          <h2 className="font-bold text-slate-900">Choose your Beimma account</h2>
          <p className="mt-1 text-sm text-slate-500">Your sign-up choice sets your customer profile and the shopping journey you see when you return.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link to="/signup" className="rounded-xl border border-[#B5DDDA] bg-[#F5F5DC] p-4 transition hover:border-[#38A3A5]">
            <span className="text-2xl">🏡</span>
            <span className="mt-2 block font-bold text-slate-900">Retail customer</span>
            <span className="mt-1 block text-sm text-slate-600">For home and family shopping with retail prices and everyday quantities.</span>
            <span className="mt-3 inline-block text-xs font-bold text-[#23676A]">CREATE RETAIL ACCOUNT →</span>
          </Link>
          <Link to="/signup" className="rounded-xl border border-[#B5DDDA] bg-[#E6F2EF] p-4 transition hover:border-[#38A3A5]">
            <span className="text-2xl">🥬</span>
            <span className="mt-2 block font-bold text-slate-900">Mama Mboga / Business</span>
            <span className="mt-1 block text-sm text-slate-600">For shops, stalls and food businesses. Add your business details for review.</span>
            <span className="mt-3 inline-block text-xs font-bold text-[#23676A]">CREATE BUSINESS ACCOUNT →</span>
          </Link>
        </div>
      </section>

      {/* Stats Bar */}
      <div className="grid grid-cols-3 gap-4 mb-8 animate-fade-up" style={{ animationDelay: "0.1s" }}>
        {[
          { icon: <Clock size={20} color="#38A3A5" />, label: "Clear product units", sub: "Know what you are buying" },
          { icon: <Shield size={20} color="#38A3A5" />, label: "Quality checked", sub: "Quality guaranteed" },
          { icon: <Truck size={20} color="#38A3A5" />, label: "Delivery or collection", sub: "Confirm options at checkout" },
        ].map((stat, i) => (
          <div key={i} className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "#E6F2EF" }}>
              {stat.icon}
            </div>
            <div className="hidden sm:block">
              <p className="font-semibold text-sm text-gray-900">{stat.label}</p>
              <p className="text-xs text-gray-400">{stat.sub}</p>
            </div>
            <div className="sm:hidden">
              <p className="font-semibold text-xs text-gray-900">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Customer paths */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#F5F5DC] p-5">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#23676A]">For households</p>
            <p className="text-lg font-bold text-[#23676A]">Shop for your home</p>
            <p className="mt-1 text-sm text-slate-600">Choose the produce and quantities you need for everyday meals.</p>
            <Link to="/products" className="mt-3 inline-flex text-sm font-bold text-[#23676A] underline">Browse retail produce</Link>
          </div>
          <div className="text-4xl">🏡</div>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#E6F2EF] p-5">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#23676A]">For Mama Mboga & shops</p>
            <p className="text-lg font-bold text-[#23676A]">Restock with Beimma</p>
            <p className="mt-1 text-sm text-slate-600">Build your list and request pricing for larger quantities.</p>
            <Link to="/business-quote" className="mt-3 inline-flex text-sm font-bold text-[#23676A] underline">Request bulk pricing</Link>
          </div>
          <div className="text-4xl">🥬</div>
        </div>
      </div>

      <section className="mb-8 flex flex-col gap-4 rounded-2xl border border-[#B5DDDA] bg-[#F5F5DC] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#23676A]">BEIMMA AI KITCHEN</p>
          <h2 className="text-xl font-bold text-[#23676A]">Plan meals. Shop smarter. Waste less.</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">Get Kenyan recipe ideas from your basket, build a grocery list for the week or let Beimma suggest lunch and dinner.</p>
        </div>
        <Link to="/ai-kitchen" className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#23676A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#38A3A5]">Open AI Kitchen</Link>
      </section>

      <PromoCarousel />

      {/* Categories */}
      <section className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-900">Shop fresh produce</h2>
          <Link to="/products">
            <button className="flex items-center gap-1 text-sm font-medium" style={{ color: "#38A3A5" }}>
              View all <ChevronRight size={16} />
            </button>
          </Link>
        </div>
        {catsLoading ? (
          <div className="flex gap-4 overflow-x-auto pb-2">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-2 flex-shrink-0">
                <Skeleton variant="circle" className="w-16 h-16 bg-gray-100" />
                <Skeleton variant="text" className="w-12 h-3 bg-gray-100" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
            {categories.map((cat: any, i: number) => (
              <button
                key={cat.id}
                onClick={() => navigate(`/products?categoryId=${cat.id}`)}
                className="flex flex-col items-center gap-2 flex-shrink-0 group"
                style={{ animationDelay: `${i * 0.05}s` }}
              >
                <div className="w-16 h-16 rounded-full flex items-center justify-center text-2xl transition-all group-hover:scale-110 shadow-sm"
                  style={{ background: "#E6F2EF", border: "2px solid #B5DDDA" }}>
                  {catIcons[cat.name] || cat.icon || "🛒"}
                </div>
                <span className="text-xs font-medium text-gray-700 group-hover:text-green-700 transition-colors whitespace-nowrap">
                  {cat.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Flash Sales */}
      {flashSales?.products?.length > 0 && (
        <section className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Zap size={20} style={{ color: "#f97316" }} />
              <h2 className="text-xl font-bold text-gray-900">Flash Sales</h2>
              <span className="badge badge-orange">Ends Soon</span>
            </div>
            <Link to="/products?flashSale=true">
              <button className="flex items-center gap-1 text-sm font-medium" style={{ color: "#38A3A5" }}>
                See all <ChevronRight size={16} />
              </button>
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {flashSales.products.slice(0, 5).map((p: any) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Best Sellers */}
      <section className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Star size={20} fill="#f59e0b" color="#f59e0b" />
            <h2 className="text-xl font-bold text-gray-900">Best Sellers</h2>
          </div>
          <Link to="/products?bestSeller=true">
            <button className="flex items-center gap-1 text-sm font-medium" style={{ color: "#38A3A5" }}>
              See all <ChevronRight size={16} />
            </button>
          </Link>
        </div>
        {bsLoading ? (
          <ProductGridSkeleton count={5} />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {(bestSellers?.products || []).slice(0, 10).map((p: any) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>

      {/* Featured */}
      {featured?.products?.length > 0 && (
        <section className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Package size={20} style={{ color: "#38A3A5" }} />
              <h2 className="text-xl font-bold text-gray-900">Just In</h2>
            </div>
            <Link to="/products?featured=true">
              <button className="flex items-center gap-1 text-sm font-medium" style={{ color: "#38A3A5" }}>
                See all <ChevronRight size={16} />
              </button>
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {featured.products.slice(0, 5).map((p: any) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </Layout>
  );
}
