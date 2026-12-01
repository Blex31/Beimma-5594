import { Plus, Star, Zap, Heart, Scale, Check } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getSessionId } from "../lib/api";
import { Link } from "wouter";
import { ScrollReveal } from "./ScrollReveal";
import { useCompare } from "../lib/compare";

interface Product {
  id: number; name: string; description?: string | null; price: number;
  originalPrice?: number | null; image: string; unit: string; rating?: number | null;
  reviewCount?: number | null; categoryName?: string | null; isBestSeller?: boolean | null;
  isFlashSale?: boolean | null; isFeatured?: boolean | null; stock?: number | null;
}

export function ProductCard({ product }: { product: Product }) {
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const { isCompared, toggle } = useCompare();
  const compared = isCompared(product.id);
  const wishlist = useQuery({
    queryKey: ["wishlist", sessionId],
    queryFn: async () => (await api.wishlist[":sessionId"].$get({ param: { sessionId } })).json(),
    staleTime: 30_000,
  });
  const saved = (wishlist.data?.items || []).some((item:any) => item?.productId === product.id);
  const toggleWishlist = useMutation({
    mutationFn: async () => {
      const result = await api.wishlist[":sessionId"].toggle.$post({ param: { sessionId }, json: { productId: product.id } });
      if (!result.ok) throw new Error("Could not update wishlist.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["wishlist", sessionId] }),
  });
  const addToCart = useMutation({
    mutationFn: async () => {
      const result = await api.cart[":sessionId"].$post({ param: { sessionId }, json: { productId: product.id, quantity: 1 } });
      if (!result.ok) throw new Error("This quantity is not currently available.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cart", sessionId] }),
  });
  const discount = product.originalPrice ? Math.round(((product.originalPrice-product.price)/product.originalPrice)*100) : 0;
  return <ScrollReveal className="h-full"><div className="card group flex h-full flex-col overflow-hidden bg-white">
    <div className="relative h-40 overflow-hidden">
      <Link to={`/products/${product.id}`}><img src={product.image || "https://images.unsplash.com/photo-1542838132-92c53300491e?w=300&h=300&fit=crop"} alt={product.name} className="h-full w-full cursor-pointer object-cover transition-transform duration-300 group-hover:scale-105"/></Link>
      <div className="absolute left-2 top-2 flex flex-col gap-1">{product.isFlashSale && <span className="badge bg-[#FFDA63] text-slate-900"><Zap size={10} className="mr-1 inline"/>SALE</span>}{discount>0 && <span className="badge badge-red">-{discount}%</span>}</div>
      <button type="button" onClick={()=>toggleWishlist.mutate()} disabled={toggleWishlist.isPending} aria-label={saved?"Remove from wishlist":"Save to wishlist"} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow"><Heart size={16} color={saved?"#dc2626":"#64748b"} fill={saved?"#dc2626":"none"}/></button>
    </div>
    <div className="flex flex-1 flex-col p-3">
      <Link to={`/products/${product.id}`}><p className="mb-1 line-clamp-2 cursor-pointer text-sm font-semibold text-slate-900 hover:text-[#23676A]">{product.name}</p></Link>
      <p className="mb-2 text-xs text-slate-400">per {product.unit}</p>
      {product.rating && <div className="mb-2 flex items-center gap-1"><Star size={11} fill="#f59e0b" color="#f59e0b"/><span className="text-xs text-slate-500">{product.rating} ({product.reviewCount||0})</span></div>}
      <div className="mt-auto flex items-center justify-between gap-2"><div><span className="text-base font-bold text-[#23676A]">KES {product.price}</span>{product.originalPrice && <span className="ml-1 text-xs text-slate-400 line-through">KES {product.originalPrice}</span>}</div><button onClick={()=>addToCart.mutate()} disabled={addToCart.isPending || !(product.stock && product.stock>0)} aria-label={`Add ${product.name} to cart`} className="flex h-8 w-8 items-center justify-center rounded-full bg-[#23676A] text-white disabled:opacity-40"><Plus size={18}/></button></div>
      <button type="button" onClick={()=>toggle(product)} aria-pressed={compared} className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${compared?"border-[#B5DDDA] bg-[#E6F2EF] text-[#23676A]":"border-slate-200 bg-slate-50 text-slate-600"}`}>{compared?<Check size={13}/>:<Scale size={13}/>} {compared?"Selected to compare":"Compare"}</button>
    </div>
  </div></ScrollReveal>;
}
