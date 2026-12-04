import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowLeft, Boxes, ClipboardList, Plus, Truck, PackageCheck, AlertTriangle } from "lucide-react";
import { api } from "../lib/api";

const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#38A3A5]";
const money = (value: number) => "KES " + Number(value || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 });

export default function ProcurementPage() {
  const qc = useQueryClient();
  const [supplier, setSupplier] = useState({ name: "", phone: "", contactPerson: "", location: "" });
  const [po, setPo] = useState({ supplierId: "", transportCost: "0", expectedDelivery: "" });
  const [poLines, setPoLines] = useState([{ productId: "", quantity: "", unitCost: "" }]);
  const [receive, setReceive] = useState<any>(null);
  const [receivedBy, setReceivedBy] = useState("");
  const [accepted, setAccepted] = useState<Record<number, string>>({});
  const [rejected, setRejected] = useState<Record<number, string>>({});
  const [batch, setBatch] = useState<Record<number, string>>({});
  const [rejectionReason, setRejectionReason] = useState<Record<number, string>>({});

  const staffSessionQ = useQuery({
    queryKey: ["staff-session"],
    queryFn: async () => {
      const response = await api["staff-auth"].me.$get();
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Please sign in to access procurement.");
      return payload.staff;
    },
  });
  const staff = staffSessionQ.data;
  const canAccess = !!staff && ["owner", "admin", "procurement"].includes(staff.role);

  const suppliersQ = useQuery({ queryKey: ["bem-suppliers"], queryFn: async () => (await api.procurement.suppliers.$get()).json(), enabled: canAccess });
  const ordersQ = useQuery({ queryKey: ["bem-pos"], queryFn: async () => (await api.procurement["purchase-orders"].$get()).json(), enabled: canAccess });
  const productsQ = useQuery({ queryKey: ["bem-products"], queryFn: async () => (await api.products.$get()).json(), enabled: canAccess });
  const inventoryQ = useQuery({ queryKey: ["bem-inventory"], queryFn: async () => (await api.procurement.inventory.summary.$get()).json(), enabled: canAccess });
  const movementsQ = useQuery({ queryKey: ["bem-movements"], queryFn: async () => (await api.procurement.inventory.movements.$get()).json(), enabled: canAccess });
  const quotesQ = useQuery({ queryKey: ["bem-business-quotes"], queryFn: async () => (await api.admin["business-quote-requests"].$get()).json(), enabled: canAccess });
  const updateQuoteStatus = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) => (await api.admin["business-quote-requests"][":id"].status.$patch({ param: { id: String(id) }, json: { status } as any })).json(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bem-business-quotes"] }),
  });
  const refresh = () => {
    for (const key of [["bem-suppliers"], ["bem-pos"], ["bem-products"], ["bem-inventory"], ["bem-movements"], ["admin-products"]]) {
      qc.invalidateQueries({ queryKey: key });
    }
  };

  const addSupplier = useMutation({
    mutationFn: async () => (await api.procurement.suppliers.$post({ json: supplier as any })).json(),
    onSuccess: () => { setSupplier({ name: "", phone: "", contactPerson: "", location: "" }); refresh(); },
  });
  const createPo = useMutation({
    mutationFn: async () => (await api.procurement["purchase-orders"].$post({ json: {
      supplierId: Number(po.supplierId), transportCost: Number(po.transportCost || 0),
      expectedDelivery: po.expectedDelivery || undefined,
      items: poLines.map((line) => ({ productId: Number(line.productId), quantity: Number(line.quantity), unitCost: Number(line.unitCost) })),
    } as any })).json(),
    onSuccess: () => { setPo({ supplierId: "", transportCost: "0", expectedDelivery: "" }); setPoLines([{ productId: "", quantity: "", unitCost: "" }]); refresh(); },
  });
  const receivePo = useMutation({
    mutationFn: async () => {
      if (!receive) throw new Error("Choose a purchase order.");
      const items = receive.items.map((item: any) => ({
        purchaseOrderItemId: item.id, quantityAccepted: Number(accepted[item.id] || 0),
        quantityRejected: Number(rejected[item.id] || 0), batchCode: batch[item.id] || "", rejectionReason: rejectionReason[item.id] || "",
      })).filter((item: any) => item.quantityAccepted + item.quantityRejected > 0);
      return (await api.procurement["purchase-orders"][":id"].receive.$post({
        param: { id: String(receive.id) },
        json: { receivedBy, items } as any,
      })).json();
    },
    onSuccess: () => { setReceive(null); setReceivedBy(""); setAccepted({}); setRejected({}); setBatch({}); setRejectionReason({}); refresh(); },
  });

  const suppliers = suppliersQ.data?.suppliers ?? [];
  const orders = ordersQ.data?.purchaseOrders ?? [];
  const products = productsQ.data?.products ?? [];
  const inventory = inventoryQ.data;
  const quotes = quotesQ.data?.requests ?? [];
  const openOrders = orders.filter((order: any) => ["ordered", "partially_received"].includes(order.status));

  if (staffSessionQ.isLoading) return <div className="flex min-h-screen items-center justify-center bg-[#F7F8F4] text-sm text-slate-500">Checking staff access...</div>;
  if (!canAccess) return <div className="flex min-h-screen items-center justify-center bg-[#F7F8F4] p-4">
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center">
      <h1 className="text-xl font-bold text-slate-900">Procurement access required</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">{staffSessionQ.isError ? "Sign in with a Beimma staff account to continue." : "Your assigned staff role does not include procurement access."}</p>
      <Link to="/admin" className="mt-5 inline-flex rounded-xl bg-[#23676A] px-4 py-3 text-sm font-semibold text-white">Go to staff sign in</Link>
    </div>
  </div>;

  return <div className="min-h-screen bg-[#F7F8F4] text-slate-900">
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3">
          <Link to="/admin" className="rounded-xl bg-[#E6F2EF] p-2 text-[#23676A]"><ArrowLeft size={18} /></Link>
          <div><p className="font-bold text-[#23676A]">Beimma Procurement</p><p className="text-xs text-slate-500">Internal purchasing and stock control</p></div>
        </div>
        <Link to="/" className="text-sm font-semibold text-[#23676A]">Storefront</Link>
      </div>
    </header>
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
      <div><p className="text-xs font-bold uppercase tracking-widest text-[#38A3A5]">Operations</p><h1 className="text-2xl font-bold">Procurement & inventory</h1><p className="mt-1 text-sm text-slate-500">Buy produce, receive and inspect deliveries, then make accepted stock available for sale.</p></div>

      <section className="grid gap-3 sm:grid-cols-3">
        <Metric label="Products tracked" value={inventory?.productCount ?? "—"} icon={<Boxes size={18} />} />
        <Metric label="Units on hand" value={Number(inventory?.unitsOnHand ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })} icon={<PackageCheck size={18} />} />
        <Metric label="Low-stock items" value={inventory?.lowStockCount ?? "—"} icon={<AlertTriangle size={18} />} warning />
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center gap-2"><Plus size={18} className="text-[#38A3A5]" /><h2 className="font-bold">Add supplier</h2></div>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); addSupplier.mutate(); }}>
            <input required placeholder="Supplier / company name" className={field} value={supplier.name} onChange={(e) => setSupplier({ ...supplier, name: e.target.value })} />
            <input required placeholder="Phone number" className={field} value={supplier.phone} onChange={(e) => setSupplier({ ...supplier, phone: e.target.value })} />
            <input placeholder="Contact person" className={field} value={supplier.contactPerson} onChange={(e) => setSupplier({ ...supplier, contactPerson: e.target.value })} />
            <input placeholder="Town / location" className={field} value={supplier.location} onChange={(e) => setSupplier({ ...supplier, location: e.target.value })} />
            <button disabled={addSupplier.isPending} className="rounded-xl bg-[#23676A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2">{addSupplier.isPending ? "Saving…" : "Save supplier"}</button>
          </form>
          {addSupplier.isError && <p className="mt-2 text-sm text-red-600">Could not save supplier. Check the details and retry.</p>}
          <div className="mt-4 border-t border-slate-100 pt-3"><p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Supplier directory ({suppliers.length})</p>
            <div className="max-h-40 space-y-2 overflow-auto">{suppliers.map((item: any) => <div key={item.id} className="flex justify-between gap-2 text-sm"><span className="font-medium">{item.name}</span><span className="text-slate-500">{item.phone}</span></div>)}</div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center gap-2"><ClipboardList size={18} className="text-[#38A3A5]" /><h2 className="font-bold">Create purchase order</h2></div>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createPo.mutate(); }}>
            <select required className={field} value={po.supplierId} onChange={(e) => setPo({ ...po, supplierId: e.target.value })}>
              <option value="">Choose supplier</option>{suppliers.map((item: any) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <div className="space-y-2">
              <div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Purchase order lines</p><button type="button" onClick={() => setPoLines([...poLines, { productId: "", quantity: "", unitCost: "" }])} className="inline-flex items-center gap-1 text-xs font-semibold text-[#23676A]"><Plus size={14} /> Add product</button></div>
              {poLines.map((line, index) => <div key={index} className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">Line {index + 1}</span>{poLines.length > 1 && <button type="button" onClick={() => setPoLines(poLines.filter((_, i) => i !== index))} className="text-xs text-red-600">Remove</button>}</div>
                <select required className={field + " mb-2"} value={line.productId} onChange={(e) => setPoLines(poLines.map((row, i) => i === index ? { ...row, productId: e.target.value } : row))}>
                  <option value="">Choose product</option>{products.map((item: any) => <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-slate-500">Quantity<input required type="number" min="0.001" step="0.001" className={field + " mt-1"} value={line.quantity} onChange={(e) => setPoLines(poLines.map((row, i) => i === index ? { ...row, quantity: e.target.value } : row))} /></label>
                  <label className="text-xs text-slate-500">Unit cost (KES)<input required type="number" min="0" step="0.01" className={field + " mt-1"} value={line.unitCost} onChange={(e) => setPoLines(poLines.map((row, i) => i === index ? { ...row, unitCost: e.target.value } : row))} /></label>
                </div>
                {line.quantity && line.unitCost && <p className="mt-2 text-right text-xs font-semibold text-slate-600">Line total: {money(Number(line.quantity) * Number(line.unitCost))}</p>}
              </div>)}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-500">Transport cost (KES)<input type="number" min="0" step="0.01" className={field + " mt-1"} value={po.transportCost} onChange={(e) => setPo({ ...po, transportCost: e.target.value })} /></label>
              <label className="text-xs text-slate-500">Expected delivery<input type="date" className={field + " mt-1"} value={po.expectedDelivery} onChange={(e) => setPo({ ...po, expectedDelivery: e.target.value })} /></label>
            </div>
            <div className="rounded-xl bg-[#F4F8F5] p-3 text-sm"><div className="flex justify-between"><span className="text-slate-500">Goods subtotal</span><strong>{money(poLines.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.unitCost || 0), 0))}</strong></div><div className="mt-1 flex justify-between"><span className="text-slate-500">Estimated purchase total</span><strong className="text-[#23676A]">{money(poLines.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.unitCost || 0), 0) + Number(po.transportCost || 0))}</strong></div></div>
            <button disabled={createPo.isPending || suppliers.length === 0 || products.length === 0 || poLines.some(line => !line.productId || !(Number(line.quantity) > 0) || !(Number(line.unitCost) >= 0))} className="w-full rounded-xl bg-[#23676A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{createPo.isPending ? "Creating…" : "Create purchase order"}</button>
          </form>
          {createPo.isError && <p className="mt-2 text-sm text-red-600">Could not create the purchase order. Check supplier, product, quantity and costs.</p>}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">Purchase orders</h2><p className="text-xs text-slate-500">{openOrders.length} awaiting or partially received</p></div><Truck size={20} className="text-[#38A3A5]" /></div>
        {ordersQ.isLoading ? <p className="py-8 text-center text-sm text-slate-400">Loading purchase orders…</p> : <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b text-xs uppercase text-slate-400"><tr><th className="py-2">PO number</th><th>Supplier</th><th>Status</th><th>Total</th><th></th></tr></thead><tbody className="divide-y divide-slate-100">
          {orders.map((order: any) => <tr key={order.id}><td className="py-3 font-semibold">{order.poNumber}</td><td>{order.supplier?.name || "—"}</td><td><span className="rounded-full bg-slate-100 px-2 py-1 text-xs">{order.status.replaceAll("_", " ")}</span></td><td>{money(order.totalCost)}</td><td className="text-right">{["ordered", "partially_received"].includes(order.status) && <button onClick={() => { setReceive(order); setAccepted(Object.fromEntries(order.items.map((item: any) => [item.id, String(Math.max(0, item.quantityOrdered - item.quantityReceived))]))); setRejected({}); setBatch({}); setRejectionReason({}); }} className="rounded-lg bg-[#E6F2EF] px-3 py-1.5 text-xs font-semibold text-[#23676A]">Receive goods</button>}</td></tr>)}
          {orders.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-slate-400">No purchase orders have been created yet.</td></tr>}
        </tbody></table></div>}
      </section>


      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="font-bold">Mama Mboga & business enquiries</h2><p className="text-xs text-slate-500">{quotes.length} bulk quote request{quotes.length === 1 ? "" : "s"} received</p></div>
          <span className="rounded-full bg-[#E6F2EF] px-3 py-1 text-xs font-semibold text-[#23676A]">Customer requests</span>
        </div>
        {quotesQ.isLoading ? <p className="py-5 text-sm text-slate-400">Loading business enquiries…</p> : quotes.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">No business enquiries yet. Mama Mboga and shop owners will appear here when they submit a restock request.</p> : <div className="space-y-3">
          {quotes.map((quote: any) => <article key={quote.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="font-semibold text-slate-900">{quote.businessName}</p><p className="mt-1 text-xs text-slate-500">{quote.contactName} · {quote.phone} · {quote.location}</p><p className="mt-1 text-xs text-slate-500">Ref: {quote.reference} · {quote.fulfilment === "pickup" ? "Collection" : "Delivery"}</p></div>
              <select aria-label="Update business enquiry status" value={quote.status} onChange={(e) => updateQuoteStatus.mutate({ id: quote.id, status: e.target.value })} className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700">
                <option value="pending">Pending</option><option value="contacted">Contacted</option><option value="quoted">Quoted</option><option value="closed">Closed</option>
              </select>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">{quote.items.map((item: any) => <span key={item.id} className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">{item.productNameSnapshot}: <strong>{item.quantityRequested} {item.unit}</strong></span>)}</div>
            {quote.notes && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{quote.notes}</p>}
          </article>)}
        </div>}
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="mb-3 font-bold">Reorder attention</h2>{(inventory?.lowStock ?? []).length === 0 ? <p className="text-sm text-slate-500">No products currently cross their configured reorder level.</p> : inventory.lowStock.map((item: any) => <div key={item.id} className="flex justify-between border-b border-slate-100 py-2 text-sm"><span>{item.name}</span><span className="font-semibold text-amber-700">{item.stock} / {item.reorderLevel} {item.unit}</span></div>)}</div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="mb-3 font-bold">Recent stock movements</h2>{(movementsQ.data?.movements ?? []).slice(0, 8).map((item: any) => <div key={item.id} className="flex justify-between gap-2 border-b border-slate-100 py-2 text-sm"><span>{item.product?.name || "Product"} <small className="text-slate-400">· {item.movementType.replaceAll("_", " ")}</small></span><strong className="text-emerald-700">+{item.quantityChange} {item.product?.unit}</strong></div>)}</div>
      </section>
    </main>

    {receive && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3"><div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-5 shadow-xl">
      <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">Receive {receive.poNumber}</h2><p className="text-xs text-slate-500">Accepted quantity enters available stock; rejected quantity is recorded but not stocked.</p></div><button onClick={() => setReceive(null)} className="text-slate-400">✕</button></div>
      <label className="mb-4 block text-sm font-semibold">Received by<input required className={field + " mt-1"} value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} placeholder="Staff member name" /></label>
      <div className="space-y-3">{receive.items.map((item: any) => <div key={item.id} className="rounded-xl border border-slate-200 p-3"><p className="mb-2 font-semibold">{item.productNameSnapshot} <span className="text-xs font-normal text-slate-500">Outstanding: {item.quantityOrdered - item.quantityReceived} {item.unit}</span></p><div className="grid gap-2 sm:grid-cols-3"><label className="text-xs text-slate-500">Accepted<input className={field} type="number" min="0" max={item.quantityOrdered - item.quantityReceived} step="0.001" value={accepted[item.id] || ""} onChange={(e) => setAccepted({ ...accepted, [item.id]: e.target.value })} /></label><label className="text-xs text-slate-500">Rejected<input className={field} type="number" min="0" max={item.quantityOrdered - item.quantityReceived} step="0.001" value={rejected[item.id] || ""} onChange={(e) => setRejected({ ...rejected, [item.id]: e.target.value })} /></label><label className="text-xs text-slate-500">Batch code<input className={field} value={batch[item.id] || ""} onChange={(e) => setBatch({ ...batch, [item.id]: e.target.value })} /></label></div>{Number(rejected[item.id] || 0) > 0 && <label className="mt-2 block text-xs text-slate-500">Reason for rejection<input className={field + " mt-1"} value={rejectionReason[item.id] || ""} onChange={(e) => setRejectionReason({ ...rejectionReason, [item.id]: e.target.value })} placeholder="e.g. damaged, poor quality, underweight" /></label>}</div>)}</div>
      {receivePo.isError && <p className="mt-3 text-sm text-red-600">The goods receipt could not be saved. Check received quantities.</p>}
      <div className="mt-5 flex justify-end gap-2"><button onClick={() => setReceive(null)} className="rounded-xl border px-4 py-2 text-sm">Cancel</button><button disabled={!receivedBy.trim() || receivePo.isPending} onClick={() => receivePo.mutate()} className="rounded-xl bg-[#23676A] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{receivePo.isPending ? "Saving…" : "Confirm goods receipt"}</button></div>
    </div></div>}
  </div>;
}

function Metric({ label, value, icon, warning = false }: { label: string; value: string | number; icon: React.ReactNode; warning?: boolean }) {
  return <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4"><div><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></div><span className={warning ? "rounded-xl bg-amber-50 p-3 text-amber-700" : "rounded-xl bg-[#E6F2EF] p-3 text-[#23676A]"}>{icon}</span></div>;
}
