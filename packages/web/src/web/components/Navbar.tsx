import { Link, useLocation } from "wouter";
import { ShoppingCart, MapPin, Search, Menu, X, Leaf, Heart, CalendarDays } from "lucide-react";
import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, getSessionId } from "../lib/api";
import { useCustomerMode } from "../lib/customer-mode";

export function Navbar() {
  const [location, navigate] = useLocation();
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { mode, setMode } = useCustomerMode();
  const sessionId = typeof window !== "undefined" ? getSessionId() : "default";
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const wishlist = useQuery({
    queryKey: ["wishlist", sessionId],
    queryFn: async () => (await api.wishlist[":sessionId"].$get({ param: { sessionId } })).json(),
    staleTime: 30000,
  });
  const wishlistCount = wishlist.data?.items?.length || 0;

  const cart = useQuery({
    queryKey: ["cart", sessionId],
    queryFn: async () => (await api.cart[":sessionId"].$get({ param: { sessionId } })).json(),
    refetchInterval: 3000,
  });

  const productsQuery = useQuery({
    queryKey: ["products", "navbar-search"],
    queryFn: async () => (await api.products.$get({ query: {} })).json(),
    staleTime: 60000,
  });

  const liveMatches = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return [];
    const list = productsQuery.data?.products || [];
    return list
      .filter(
        (p: any) =>
          p.name.toLowerCase().includes(term) ||
          (p.categoryName || "").toLowerCase().includes(term) ||
          (p.description || "").toLowerCase().includes(term)
      )
      .slice(0, 6);
  }, [search, productsQuery.data]);

  const cartCount = cart.data?.items?.reduce((sum: number, i: any) => sum + i.quantity, 0) || 0;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    if (search.trim()) navigate(`/products?search=${encodeURIComponent(search.trim())}`);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setSearchFocused(true);
    if (location.startsWith("/products")) {
      navigate(value.trim() ? `/products?search=${encodeURIComponent(value.trim())}` : "/products");
    }
  };

  return (
    <nav className="sticky top-0 z-50 bg-white border-b border-gray-100 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Logo */}
          <Link to="/">
            <div className="flex items-center gap-2 cursor-pointer flex-shrink-0">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: "#38A3A5" }}>
                <Leaf size={18} color="white" />
              </div>
              <span className="text-xl font-bold" style={{ color: "#23676A" }}>Beimma</span>
            </div>
          </Link>

          {/* Search */}
          <div ref={searchBoxRef} className="relative flex-1 max-w-md hidden sm:block">
            <form onSubmit={handleSearch}>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onFocus={() => setSearchFocused(true)}
                  onChange={e => handleSearchChange(e.target.value)}
                  placeholder="Search fresh produce or category..."
                  className="w-full pl-9 pr-8 py-2 rounded-full border border-gray-200 focus:outline-none focus:border-[#38A3A5] text-sm bg-gray-50 focus:bg-white transition-all"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => handleSearchChange("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </form>

            {searchFocused && search.trim().length > 0 && !location.startsWith("/products") && (
              <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl z-50">
                {liveMatches.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-gray-500">No matching produce found</p>
                ) : (
                  <div>
                    {liveMatches.map((item: any) => (
                      <Link
                        key={item.id}
                        to={`/products/${item.id}`}
                        onClick={() => setSearchFocused(false)}
                      >
                        <div className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 cursor-pointer border-b border-gray-50 last:border-b-0">
                          <img
                            src={item.image || "https://images.unsplash.com/photo-1542838132-92c53300491e?w=80&h=80&fit=crop"}
                            alt={item.name}
                            className="h-9 w-9 rounded-lg object-cover bg-gray-100 flex-shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-gray-900">{item.name}</p>
                            <p className="text-xs text-gray-400">
                              {item.categoryName ? `${item.categoryName} · ` : ""}per {item.unit}
                            </p>
                          </div>
                          <span className="text-xs font-bold text-[#23676A]">KES {item.price}</span>
                        </div>
                      </Link>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setSearchFocused(false);
                        navigate(`/products?search=${encodeURIComponent(search.trim())}`);
                      }}
                      className="w-full bg-[#E6F2EF] px-4 py-2 text-xs font-semibold text-[#23676A] hover:bg-[#d5ebe6]"
                    >
                      View all results for "{search.trim()}"
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right */}
          <div className="flex items-center gap-3">
            <Link to={customer ? "/profile" : "/signup"}><button className="hidden md:inline-flex rounded-full border border-[#B5DDDA] bg-[#E6F2EF] px-3 py-2 text-xs font-semibold text-[#23676A]">{customer ? (customer.accountType === "organisation" ? "My business account" : "My household account") : "Sign up / Sign in"}</button></Link>
            <Link to="/meal-planner">
              <button className="hidden lg:flex items-center gap-1.5 text-sm text-gray-600 hover:text-[#23676A] transition-colors font-medium">
                <CalendarDays size={16} /> Meal planner
              </button>
            </Link>
            <Link to="/orders">
              <button className="hidden sm:flex items-center gap-1.5 text-sm text-gray-600 hover:text-[#23676A] transition-colors font-medium">
                <MapPin size={16} />
                Orders
              </button>
            </Link>
            <Link to="/profile">
              <button aria-label="Saved produce" className="relative rounded-full p-2 transition-colors hover:bg-[#E6F2EF]">
                <Heart size={20} color="#38A3A5" fill={wishlistCount > 0 ? "#38A3A5" : "none"} />
                {wishlistCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FFDA63] px-1 text-[10px] font-bold text-slate-900">{wishlistCount > 9 ? "9+" : wishlistCount}</span>}
              </button>
            </Link>
            <Link to="/cart">
              <button className="relative p-2 rounded-full hover:bg-[#E6F2EF] transition-colors">
                <ShoppingCart size={22} style={{ color: "#38A3A5" }} />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white animate-scale-in" style={{ background: "#f97316" }}>
                    {cartCount > 9 ? "9+" : cartCount}
                  </span>
                )}
              </button>
            </Link>
            <button className="sm:hidden p-1" onClick={() => setMenuOpen(!menuOpen)}>
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {/* Mobile search + menu */}
        {menuOpen && (
          <div className="sm:hidden pb-4 space-y-3 animate-fade-up">
            <form onSubmit={handleSearch}>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={e => handleSearchChange(e.target.value)}
                  placeholder="Search fresh produce or category..."
                  className="w-full pl-9 pr-4 py-2.5 rounded-full border border-gray-200 focus:outline-none focus:border-[#38A3A5] text-sm"
                />
              </div>
            </form>
            <div className="flex gap-4 px-1">
              <Link to="/products"><span className="text-sm font-medium text-gray-700">Products</span></Link>
              <Link to="/profile"><span className="text-sm font-medium text-gray-700">Saved</span></Link>
              <Link to={customer ? "/profile" : "/signup"}><span className="text-sm font-medium text-[#23676A]">{customer ? "My account" : "Sign up / Sign in"}</span></Link>
              <Link to="/meal-planner"><span className="text-sm font-medium text-gray-700">Meal planner</span></Link>
              <Link to="/orders"><span className="text-sm font-medium text-gray-700">Orders</span></Link>
              <Link to="/admin"><span className="text-sm font-medium text-gray-700">Admin</span></Link>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
