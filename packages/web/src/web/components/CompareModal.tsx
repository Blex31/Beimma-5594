import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Scale, ShoppingCart, Trash2, X } from "lucide-react";
import { Link } from "wouter";
import { api, getSessionId } from "../lib/api";
import { useCompare } from "../lib/compare";

export function CompareTrayAndModal() {
  const { items, remove, clear, open, setOpen, limitMessage } = useCompare();
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const addToCart = useMutation({
    mutationFn: async (productId: number) => {
      const res = await api.cart[":sessionId"].$post({ param: { sessionId }, json: { productId, quantity: 1 } });
      if (!res.ok) throw new Error("This quantity is not currently available.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cart", sessionId] }),
  });

  return <>
    {limitMessage && <div className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs text-white shadow-lg">{limitMessage}</div>}
    {items.length > 0 && !open && <div className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B5DDDA] bg-white px-4 py-3 shadow-xl">
      <div className="flex items-center gap-2 text-sm font-semibold text-[#23676A]"><Scale size={18}/>{items.length} products selected to compare</div>
      <div className="flex gap-2"><button onClick={clear} className="rounded-lg px-3 py-2 text-xs text-slate-500 hover:bg-slate-50">Clear</button><button onClick={() => setOpen(true)} className="rounded-lg bg-[#23676A] px-4 py-2 text-xs font-semibold text-white">Compare products</button></div>
    </div>}
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3" role="dialog" aria-modal="true" aria-label="Compare products">
      <div className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3"><div><h2 className="text-xl font-bold text-slate-900">Compare produce</h2><p className="text-sm text-slate-500">Review unit pricing and availability side by side.</p></div><button onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close comparison"><X size={20}/></button></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{items.map(item => <div key={item.id} className="rounded-xl border border-slate-200 p-3">
          <img src={item.image || ""} alt={item.name} className="mb-3 h-28 w-full rounded-lg bg-slate-100 object-cover"/>
          <Link to={`/products/${item.id}`} onClick={() => setOpen(false)}><h3 className="font-semibold text-slate-900 hover:text-[#23676A]">{item.name}</h3></Link>
          <p className="mt-1 text-sm font-bold text-[#23676A]">KES {Number(item.price).toLocaleString("en-KE")} <span className="font-normal text-slate-500">/ {item.unit || "unit"}</span></p>
          <p className="mt-1 text-xs text-slate-500">Rating: {item.rating ?? "Not rated"}</p>
          <p className="text-xs text-slate-500">Available: {item.stock ?? 0} {item.unit || "unit"}</p>
          <div className="mt-3 flex gap-2"><button onClick={() => addToCart.mutate(item.id)} disabled={addToCart.isPending || !(item.stock && item.stock > 0)} className="flex-1 rounded-lg bg-[#23676A] px-2 py-2 text-xs font-semibold text-white disabled:opacity-50"><ShoppingCart size={13} className="mr-1 inline"/>Add</button><button onClick={() => remove(item.id)} className="rounded-lg border px-2 text-slate-500" aria-label={`Remove ${item.name}`}><Trash2 size={14}/></button></div>
        </div>)}</div>
        {items.length < 2 && <p className="mt-4 text-sm text-slate-500">Add another product to see a useful side-by-side comparison.</p>}
        <div className="mt-5 flex justify-end gap-2"><button onClick={clear} className="rounded-lg border px-4 py-2 text-sm text-slate-600">Clear all</button><button onClick={() => setOpen(false)} className="rounded-lg bg-[#23676A] px-4 py-2 text-sm font-semibold text-white"><Check size={15} className="mr-1 inline"/>Done</button></div>
      </div>
    </div>}
  </>;
}
