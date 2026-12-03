import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowLeft, Store, Truck, PackageCheck, ClipboardList } from "lucide-react";
import { api, getSessionId } from "../lib/api";
import { getCustomerToken, getStoredCustomer } from "../lib/customer-auth";
import { Layout } from "../components/Layout";

const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-[#38A3A5]";
const money = (value:number) => "KES " + Number(value || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 });

export default function BusinessQuotePage() {
  const sessionId = getSessionId();
  const customer = getStoredCustomer();
  const [form,setForm] = useState({businessName:customer?.businessName || "",contactName:customer?.fullName || "",phone:customer?.phone || "",location:customer?.businessLocation || "",fulfilment:"delivery",notes:""});
  const [submitted,setSubmitted] = useState<any>(null);
  const cart = useQuery({
    queryKey:["cart",sessionId],
    queryFn:async()=> (await api.cart[":sessionId"].$get({param:{sessionId}})).json(),
  });

  const request = useMutation({
    mutationFn:async()=>{
      const items = (cart.data?.items ?? []).map((item:any)=>({productId:item.productId ?? item.product?.id,quantity:Number(item.quantity)}));
      const token = getCustomerToken();
      if (!token) throw new Error("Sign in with your business or organisation account before requesting bulk pricing.");
      const response = await fetch("/api/business/quote-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...form, items }),
      });
      if(!response.ok){
        const payload = await response.json();
        throw new Error(payload.error || "Your request could not be submitted.");
      }
      return response.json();
    },
    onSuccess:(data:any)=>setSubmitted(data),
  });

  const items = cart.data?.items ?? [];
  const subtotal = cart.data?.subtotal ?? 0;

  if(submitted?.request) return <Layout>
    <div className="mx-auto max-w-2xl rounded-3xl border border-[#B5DDDA] bg-white p-7 text-center shadow-sm sm:p-10">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#E6F2EF] text-[#23676A]"><PackageCheck size={32}/></div>
      <p className="text-xs font-bold uppercase tracking-widest text-[#38A3A5]">Enquiry received</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Asante. We have your restock request.</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">{submitted.message}</p>
      <div className="my-6 rounded-2xl bg-[#F5F5DC] p-4"><p className="text-xs text-slate-500">Your reference</p><p className="mt-1 font-mono text-lg font-bold text-[#23676A]">{submitted.request.reference}</p><p className="mt-1 text-xs text-slate-500">{submitted.request.itemCount} product lines · awaiting Beimma follow-up</p></div>
      <p className="text-xs leading-relaxed text-slate-500">This is a quotation request, not a confirmed order. Stock is not reserved and no price or delivery slot is locked in yet.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><Link to="/products" className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">Continue shopping</Link><Link to="/orders" className="rounded-xl bg-[#23676A] px-5 py-3 text-sm font-semibold text-white">View orders</Link></div>
    </div>
  </Layout>;

  if (!customer || customer.accountType !== "organisation") return <Layout>
    <div className="mx-auto max-w-xl rounded-2xl border border-[#B5DDDA] bg-white p-7 text-center">
      <div className="text-4xl">🥬</div>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">Business account required</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Bulk quotation requests are only available to signed-in business and organisation customers. Create a business account or sign in to continue.</p>
      <div className="mt-5 flex justify-center gap-3"><Link to="/signup" className="rounded-xl bg-[#23676A] px-5 py-3 text-sm font-bold text-white">Create business account</Link><Link to="/login" className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">Sign in</Link></div>
    </div>
  </Layout>;

  return <Layout>
    <div className="mb-5"><Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-[#23676A]"><ArrowLeft size={16}/> Back to shopping</Link></div>
    <div className="mb-7 max-w-3xl"><p className="text-xs font-bold uppercase tracking-widest text-[#38A3A5]">Business supply · Business / organisation</p><h1 className="mt-2 text-3xl font-bold text-slate-900">Request bulk pricing for your shop</h1><p className="mt-2 text-sm leading-relaxed text-slate-600">Send Beimma the products and quantities you need. We will follow up to confirm the current availability, volume pricing and delivery or collection arrangements.</p></div>
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 font-bold"><Store size={18} className="text-[#38A3A5]"/>Your business details</h2>
        <form className="space-y-3" onSubmit={(event)=>{event.preventDefault();request.mutate();}}>
          <label className="block text-sm font-medium text-slate-700">Shop / business name<input required maxLength={120} className={field+" mt-1"} placeholder="e.g. Wendo Fresh Veg" value={form.businessName} onChange={e=>setForm({...form,businessName:e.target.value})}/></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">Your name<input required maxLength={100} className={field+" mt-1"} placeholder="Contact person" value={form.contactName} onChange={e=>setForm({...form,contactName:e.target.value})}/></label>
            <label className="block text-sm font-medium text-slate-700">Phone number<input required type="tel" maxLength={30} className={field+" mt-1"} placeholder="+254 7XX XXX XXX" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
          </div>
          <label className="block text-sm font-medium text-slate-700">Market / town / delivery area<input required maxLength={160} className={field+" mt-1"} placeholder="e.g. Kitengela, Athi River market" value={form.location} onChange={e=>setForm({...form,location:e.target.value})}/></label>
          <fieldset><legend className="mb-2 text-sm font-medium text-slate-700">How would you like to receive the order?</legend><div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={()=>setForm({...form,fulfilment:"delivery"})} className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold ${form.fulfilment==="delivery"?"border-[#38A3A5] bg-[#E6F2EF] text-[#23676A]":"border-slate-200 text-slate-600"}`}><Truck size={17}/> Delivery</button>
            <button type="button" onClick={()=>setForm({...form,fulfilment:"pickup"})} className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold ${form.fulfilment==="pickup"?"border-[#38A3A5] bg-[#E6F2EF] text-[#23676A]":"border-slate-200 text-slate-600"}`}><Store size={17}/> Collection</button>
          </div></fieldset>
          <label className="block text-sm font-medium text-slate-700">Additional notes<textarea maxLength={1000} rows={3} className={field+" mt-1"} placeholder="Preferred delivery time, pack sizes, or other instructions" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
          {request.isError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{(request.error as Error).message}</p>}
          <button type="submit" disabled={request.isPending || items.length===0 || cart.isLoading} className="w-full rounded-xl bg-[#23676A] px-5 py-3.5 text-sm font-bold text-white disabled:opacity-40">{request.isPending?"Sending request…":"Send bulk quote request"}</button>
        </form>
      </section>
      <aside className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 flex items-center gap-2 font-bold"><ClipboardList size={18} className="text-[#38A3A5]"/>Your restock list ({items.length})</h2>
          {cart.isLoading?<p className="text-sm text-slate-500">Loading your cart…</p>:items.length===0?<div className="py-5 text-center"><p className="text-sm text-slate-500">Your restock list is empty.</p><Link to="/products" className="mt-3 inline-block text-sm font-semibold text-[#23676A]">Add produce first</Link></div>:<div className="space-y-3">{items.map((item:any)=><div key={item.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 text-sm"><div><p className="font-semibold text-slate-800">{item.product?.name}</p><p className="text-xs text-slate-500">{item.quantity} {item.product?.unit}</p></div><p className="font-medium text-slate-600">{money((item.product?.price||0)*item.quantity)}</p></div>)}<div className="flex justify-between pt-1 text-sm font-bold"><span>Current catalogue subtotal</span><span>{money(subtotal)}</span></div><p className="text-xs leading-relaxed text-slate-500">Shown at listed catalogue prices for guidance only. Bulk rates are not applied or guaranteed here.</p></div>}
        </div>
        <div className="rounded-2xl bg-[#F5F5DC] p-5"><h3 className="font-bold text-[#23676A]">Made for small traders</h3><p className="mt-2 text-sm leading-relaxed text-slate-700">Use one list for the produce you need to restock. Tell us where your shop is and whether you prefer delivery or collection.</p></div>
      </aside>
    </div>
  </Layout>;
}
