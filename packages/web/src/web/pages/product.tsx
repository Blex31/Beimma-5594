import { useState } from "react";
import { useParams, Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Heart, Minus, Plus, Scale, ShoppingCart, Star, PackageCheck } from "lucide-react";
import { api, getSessionId } from "../lib/api";
import { Layout } from "../components/Layout";
import { ProductCard } from "../components/ProductCard";
import { useCompare } from "../lib/compare";

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const [quantity,setQuantity] = useState(1);
  const { isCompared,toggle } = useCompare();

  const productQuery = useQuery({
    queryKey:["product",id],
    queryFn:async()=> (await api.products[":id"].$get({param:{id:id!}})).json(),
    enabled:!!id,
  });
  const wishlistQuery = useQuery({
    queryKey:["wishlist",sessionId],
    queryFn:async()=> (await api.wishlist[":sessionId"].$get({param:{sessionId}})).json(),
  });
  const reviewsQuery = useQuery({
    queryKey:["reviews",id],
    queryFn:async()=> (await api.reviews.product[":productId"].$get({param:{productId:id!}})).json(),
    enabled:!!id,
  });
  const product = productQuery.data?.product;
  const related = productQuery.data?.related ?? [];
  const reviews = reviewsQuery.data?.reviews ?? [];
  const saved = (wishlistQuery.data?.items ?? []).some((item:any)=>item.productId===Number(id));

  const wishlistMutation = useMutation({
    mutationFn:async()=>{
      const response=await api.wishlist[":sessionId"].toggle.$post({param:{sessionId},json:{productId:Number(id)}});
      if(!response.ok) throw new Error("Could not update your saved items.");
    },
    onSuccess:()=>queryClient.invalidateQueries({queryKey:["wishlist",sessionId]}),
  });
  const cartMutation = useMutation({
    mutationFn:async()=>{
      const response=await api.cart[":sessionId"].$post({param:{sessionId},json:{productId:Number(id),quantity}});
      if(!response.ok) {
        const payload=await response.json();
        throw new Error(payload.error || "This quantity is not currently available.");
      }
    },
    onSuccess:()=>{
      queryClient.invalidateQueries({queryKey:["cart",sessionId]});
      queryClient.invalidateQueries({queryKey:["product",id]});
    },
  });

  if(productQuery.isLoading) return <Layout><div className="py-20 text-center text-slate-500">Loading produce details…</div></Layout>;
  if(!product) return <Layout><div className="py-20 text-center"><p className="font-semibold">Product not found</p><Link to="/products" className="mt-3 inline-block text-[#23676A]">Browse products</Link></div></Layout>;

  const available=Number(product.stock ?? 0);
  const quantityStep = /kg|litre|liter/i.test(product.unit || "") ? 0.5 : 1;
  const comparable={id:product.id,name:product.name,price:product.price,image:product.image,unit:product.unit,rating:product.rating,stock:available};
  return <Layout>
    <div className="mb-5"><Link to="/products" className="inline-flex items-center gap-2 text-sm font-medium text-[#23676A]"><ArrowLeft size={16}/> Back to produce</Link></div>
    <section className="grid gap-7 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:grid-cols-2 md:p-7">
      <div className="overflow-hidden rounded-xl bg-[#F5F5DC]"><img src={product.image || ""} alt={product.name} className="h-full max-h-[440px] min-h-64 w-full object-cover"/></div>
      <div className="flex flex-col">
        <div className="mb-3 flex flex-wrap gap-2">{product.categoryName && <span className="rounded-full bg-[#E6F2EF] px-3 py-1 text-xs font-semibold text-[#23676A]">{product.categoryName}</span>}<span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">Sold per {product.unit}</span></div>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{product.name}</h1>
        <div className="mt-3 flex items-center gap-2 text-sm text-slate-500"><Star size={16} fill="#F4B942" color="#F4B942"/><strong className="text-slate-800">{product.rating ?? "New"}</strong><span>({product.reviewCount ?? 0} ratings)</span></div>
        <p className="mt-5 text-3xl font-bold text-[#23676A]">KES {Number(product.price).toLocaleString("en-KE")}<span className="ml-2 text-sm font-normal text-slate-500">/ {product.unit}</span></p>
        <p className="mt-4 leading-relaxed text-slate-600">{product.description || "Quality produce selected and supplied by Beimma."}</p>
        <div className="mt-5 flex items-center gap-2 text-sm">{available>0?<><PackageCheck size={17} className="text-emerald-600"/><span className="font-semibold text-emerald-700">Available: {available} {product.unit}</span></>:<><PackageCheck size={17} className="text-amber-600"/><span className="font-semibold text-amber-700">Currently unavailable</span></>}</div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-xl border border-slate-200"><button type="button" aria-label="Decrease quantity" onClick={()=>setQuantity(q=>Math.max(quantityStep,Number((q-quantityStep).toFixed(3))))} className="p-3"><Minus size={15}/></button><span className="min-w-10 text-center text-sm font-semibold">{quantity}</span><button type="button" aria-label="Increase quantity" onClick={()=>setQuantity(q=>Number((q+quantityStep).toFixed(3)))} className="p-3"><Plus size={15}/></button></div>
          <button onClick={()=>cartMutation.mutate()} disabled={cartMutation.isPending || available<quantity} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#23676A] px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"><ShoppingCart size={17}/>{cartMutation.isPending?"Adding…":"Add to cart"}</button>
          <button onClick={()=>wishlistMutation.mutate()} aria-label={saved?"Remove from saved items":"Save for later"} className="rounded-xl border border-slate-200 p-3 text-[#23676A]"><Heart size={18} fill={saved?"#DC2626":"none"} color={saved?"#DC2626":"#23676A"}/></button>
          <button onClick={()=>toggle(comparable)} aria-pressed={isCompared(product.id)} className="rounded-xl border border-slate-200 p-3 text-[#23676A]"><Scale size={18}/></button>
        </div>
        {cartMutation.isError && <p className="mt-3 text-sm text-red-600">{(cartMutation.error as Error).message}</p>}
        <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">Need larger quantities for a shop, restaurant or institution? Contact Beimma to discuss wholesale and scheduled supply. Wholesale prices are confirmed through approved business accounts.</p>
      </div>
    </section>

    <section className="mt-8 rounded-2xl border border-slate-100 bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-bold text-slate-900">Customer reviews</h2><p className="mt-1 text-sm text-slate-500">Feedback shared by Beimma customers.</p></div><div className="flex items-center gap-2 rounded-xl bg-[#E6F2EF] px-4 py-2"><Star size={17} fill="#F4B942" color="#F4B942"/><strong>{product.rating ?? "New"}</strong><span className="text-xs text-slate-500">({reviews.length})</span></div></div>
      {reviewsQuery.isLoading?<p className="py-8 text-center text-sm text-slate-400">Loading reviews…</p>:reviews.length===0?<p className="py-8 text-center text-sm text-slate-500">No written reviews yet. Customer reviews will appear here.</p>:<div className="mt-5 grid gap-3 md:grid-cols-2">{reviews.map((review:any)=><article key={review.id} className="rounded-xl bg-slate-50 p-4"><div className="flex items-center justify-between"><strong className="text-sm">{review.reviewerName}</strong><span className="text-xs text-amber-600">{"★".repeat(review.rating)}</span></div><p className="mt-2 text-sm leading-relaxed text-slate-600">{review.comment}</p></article>)}</div>}
      <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">Review submissions are temporarily disabled while customer sign-in and verified order ownership are being completed. This prevents unverified ratings.</p>
    </section>

    {related.length>0 && <section className="mt-8"><h2 className="mb-4 text-xl font-bold">You may also like</h2><div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{related.slice(0,4).map((item:any)=><ProductCard key={item.id} product={item}/>)}</div></section>}
  </Layout>;
}
