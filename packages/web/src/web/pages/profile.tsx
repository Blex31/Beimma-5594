import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Package, ShoppingCart, Tag, Trash2, UserRound } from "lucide-react";
import { Link } from "wouter";
import { api, getSessionId } from "../lib/api";
import { getStoredCustomer, signOutCustomer, subscribeToCustomerChanges, type CustomerProfile } from "../lib/customer-auth";
import { Layout } from "../components/Layout";

export default function ProfilePage() {
  const [customer,setCustomer]=useState<CustomerProfile|null>(()=>getStoredCustomer());
  useEffect(()=>subscribeToCustomerChanges(()=>setCustomer(getStoredCustomer())),[]);
  const sessionId=getSessionId();
  const queryClient=useQueryClient();
  const [tab,setTab]=useState<"saved"|"activity">("saved");
  const wishlist=useQuery({queryKey:["wishlist",sessionId],queryFn:async()=> (await api.wishlist[":sessionId"].$get({param:{sessionId}})).json()});
  const orders=useQuery({queryKey:["orders","guest"],queryFn:async()=> (await api.orders.$get({query:{userId:"guest"}})).json()});
  const promos=useQuery({queryKey:["promos"],queryFn:async()=> (await api.promos.$get()).json()});
  const remove=useMutation({
    mutationFn:async(productId:number)=>{
      await api.wishlist[":sessionId"][":productId"].$delete({param:{sessionId,productId:String(productId)}});
    },
    onSuccess:()=>queryClient.invalidateQueries({queryKey:["wishlist",sessionId]}),
  });
  const moveToCart=useMutation({
    mutationFn:async(productId:number)=>{
      const res=await api.cart[":sessionId"].$post({param:{sessionId},json:{productId,quantity:1}});
      if(!res.ok) throw new Error("Product is not currently available.");
    },
    onSuccess:()=>queryClient.invalidateQueries({queryKey:["cart",sessionId]}),
  });
  const items=wishlist.data?.items ?? [];
  const orderItems=orders.data?.orders ?? [];
  const delivered=orderItems.filter((order:any)=>order.status==="delivered").length;
  return <Layout>
    <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#B5DDDA] bg-white p-5 shadow-sm">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E6F2EF] text-2xl">{customer?.accountType === "organisation" ? "🥬" : "🏡"}</div>
        <div className="min-w-0">
          {customer ? <>
            <p className="text-xs font-bold uppercase tracking-wider text-[#38A3A5]">{customer.accountType === "organisation" ? "Business / Organisation account" : "Individual / Household account"}</p>
            <p className="truncate font-bold text-slate-900">{customer.fullName}</p>
            <p className="truncate text-xs text-slate-500">{customer.email}{customer.accountType === "organisation" && customer.businessName ? " · " + customer.businessName : ""}</p>
            {customer.accountType === "organisation" && <p className="mt-1 text-xs font-semibold text-amber-700">{customer.approvalStatus === "approved" ? "Business account approved" : customer.approvalStatus === "rejected" ? "Business account needs follow-up" : customer.approvalStatus === "suspended" ? "Business account suspended" : "Business account pending review"}</p>}
            {customer.accountType === "organisation" && customer.beimmaBusinessId && <p className="mt-1 text-xs font-semibold text-[#23676A]">Beimma Business ID: {customer.beimmaBusinessId}</p>}
            {customer.accountType === "organisation" && customer.wholesaleEnabled && <p className="mt-1 text-xs font-semibold text-emerald-700">Approved trade pricing is active</p>}
          </> : <>
            <p className="font-bold text-slate-900">You are browsing as a guest</p>
            <p className="text-xs text-slate-500">Create an account to save your household or organisation shopping details.</p>
          </>}
        </div>
      </div>
      {customer
        ? <button onClick={()=>{void signOutCustomer().then(()=>setCustomer(null));}} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Sign out</button>
        : <Link to="/signup" className="rounded-xl bg-[#23676A] px-4 py-2.5 text-sm font-bold text-white">Sign up / Sign in</Link>}
    </section>
    {customer?.accountType === "organisation" && customer.approvalStatus === "pending_review" && <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">Your business account has been created and is awaiting Beimma review. You can sign in, browse produce and submit a business enquiry. Approved business pricing is not active yet.</div>}
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F2EF] text-[#23676A]"><UserRound size={23}/></div><div><h1 className="text-2xl font-bold">Your Beimma space</h1><p className="text-sm text-slate-500">Saved produce, orders and available offers</p></div></div><div className="flex rounded-xl border bg-white p-1"><button onClick={()=>setTab("saved")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab==="saved"?"bg-[#23676A] text-white":"text-slate-600"}`}><Heart size={14} className="mr-1 inline"/>Saved ({items.length})</button><button onClick={()=>setTab("activity")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab==="activity"?"bg-[#23676A] text-white":"text-slate-600"}`}><Package size={14} className="mr-1 inline"/>Activity</button></div></div>
    <div className="mb-7 grid grid-cols-3 gap-3"><Metric label="Saved items" value={items.length}/><Metric label="Orders" value={orderItems.length}/><Metric label="Delivered" value={delivered}/></div>
    {tab==="saved"?<section><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">Your saved produce</h2><Link to="/products" className="text-sm font-semibold text-[#23676A]">Browse catalogue</Link></div>{wishlist.isLoading?<p className="py-10 text-center text-sm text-slate-400">Loading saved items…</p>:items.length===0?<div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><Heart size={32} className="mx-auto mb-3 text-[#38A3A5]"/><h3 className="font-bold">Your list is empty</h3><p className="mt-1 text-sm text-slate-500">Save products from the catalogue to find them quickly later.</p><Link to="/products" className="mt-4 inline-block rounded-xl bg-[#23676A] px-5 py-2.5 text-sm font-semibold text-white">Explore produce</Link></div>:<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((row:any)=>{const product=row.product;if(!product)return null;return <article key={row.id} className="flex gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm"><Link to={`/products/${product.id}`}><img src={product.image||""} alt={product.name} className="h-24 w-24 rounded-xl bg-slate-100 object-cover"/></Link><div className="min-w-0 flex-1"><Link to={`/products/${product.id}`}><h3 className="truncate text-sm font-semibold">{product.name}</h3></Link><p className="mt-1 text-xs text-slate-500">per {product.unit}</p><p className="mt-1 font-bold text-[#23676A]">KES {product.price}</p><div className="mt-2 flex gap-2"><button onClick={()=>moveToCart.mutate(product.id)} className="rounded-lg bg-[#23676A] px-3 py-1.5 text-xs font-semibold text-white"><ShoppingCart size={12} className="mr-1 inline"/>Add</button><button onClick={()=>remove.mutate(product.id)} className="rounded-lg border px-2 text-slate-500" aria-label="Remove saved product"><Trash2 size={13}/></button></div></div></article>})}</div>}</section>:<div className="grid gap-6 md:grid-cols-2"><section className="rounded-2xl border border-slate-100 bg-white p-5"><h2 className="mb-4 font-bold">Order activity</h2>{orderItems.length===0?<p className="text-sm text-slate-500">Orders you place will appear here.</p>:orderItems.slice(0,5).map((order:any)=><div key={order.id} className="flex items-center justify-between border-b py-3 text-sm"><span>Order #{order.id}</span><span className="rounded-full bg-[#E6F2EF] px-2 py-1 text-xs text-[#23676A]">{order.status.replaceAll("_"," ")}</span></div>)}<Link to="/orders" className="mt-4 inline-block text-sm font-semibold text-[#23676A]">View all orders</Link></section><section className="rounded-2xl border border-slate-100 bg-white p-5"><h2 className="mb-4 flex items-center gap-2 font-bold"><Tag size={17}/>Available offers</h2>{(promos.data?.promos??[]).length===0?<p className="text-sm text-slate-500">There are no active offers at the moment.</p>:(promos.data?.promos??[]).map((promo:any)=><div key={promo.id} className="mb-3 rounded-xl bg-[#F5F5DC] p-3"><strong className="font-mono text-sm text-[#23676A]">{promo.code}</strong><p className="mt-1 text-xs text-slate-600">{promo.discountType==="percent"?promo.discountValue+"% off":"KES "+promo.discountValue+" off"}</p></div>)}</section></div>}
  </Layout>;
}
function Metric({label,value}:{label:string,value:number}){return <div className="rounded-2xl border border-slate-100 bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold tabular-nums">{value}</p></div>}
