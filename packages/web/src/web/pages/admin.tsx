import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Link } from "wouter";
import { useEffect, useState, type FormEvent } from "react";
import { getStaffToken, saveStaffToken, clearStaffToken } from "../lib/staff-auth";
import {
  Package, ShoppingBag, Users, TrendingUp, Truck, AlertCircle,
  CheckCircle, Clock, Edit2, Trash2, Plus, Leaf, X, MapPin
} from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  ready_for_pickup: "#0f766e",
  pending: "#f59e0b", confirmed: "#3b82f6", preparing: "#f97316",
  out_for_delivery: "#8b5cf6", delivered: "#16a34a", cancelled: "#ef4444",
};

function AdminDashboard({ staff, onLogout }: { staff: any; onLogout: () => void }) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"overview" | "orders" | "products" | "riders" | "pickup" | "customers" | "team" | "payments">("overview");
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [newProduct, setNewProduct] = useState({ name: "", price: "", originalPrice: "", unit: "kg", image: "", categoryId: "", description: "", isFeatured: false, isBestSeller: false, isFlashSale: false, wholesalePrice: "", reorderLevel: "0" });
  const [pickupDraft, setPickupDraft] = useState({ name: "", county: "", town: "", area: "", address: "", phone: "", capacityPerSlot: "20", instructions: "" });
  const [collectionCodes, setCollectionCodes] = useState<Record<number, string>>({});
  const [newStaff, setNewStaff] = useState({ fullName: "", email: "", password: "", role: "procurement" });
  const [paymentReviewDrafts, setPaymentReviewDrafts] = useState<Record<string, { decision: "paid" | "failed"; receiptNumber: string; note: string }>>({});
  const [revealedIdentifiers, setRevealedIdentifiers] = useState<Record<string, string>>({});

  const { data: stats } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => (await api.admin.stats.$get()).json(),
    refetchInterval: 10000,
  });

  const { data: ordersData } = useQuery({
    queryKey: ["admin-orders"],
    queryFn: async () => (await api.admin.orders.$get()).json(),
    enabled: activeTab === "orders",
  });

  const { data: productsData } = useQuery({
    queryKey: ["admin-products"],
    queryFn: async () => (await api.admin.products.$get()).json(),
    enabled: activeTab === "products",
  });

  const { data: ridersData } = useQuery({
    queryKey: ["riders"],
    queryFn: async () => (await api.riders.$get()).json(),
    enabled: activeTab === "riders",
  });
  const pickupPointsQ = useQuery({
    queryKey: ["pickup-points"],
    queryFn: async () => (await api["pickup-points"].$get()).json(),
    enabled: activeTab === "pickup",
  });
  const customerAccountsQ = useQuery({
    queryKey: ["admin-customer-accounts"],
    queryFn: async () => (await api.admin["customer-accounts"].$get()).json(),
    enabled: activeTab === "customers",
  });
  const paymentReviewsQ = useQuery({
    queryKey: ["payment-reviews"],
    queryFn: async () => {
      const response = await api.admin["payment-reviews"].$get();
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not load payment reviews.");
      return payload;
    },
    enabled: activeTab === "payments" && (staff.role === "owner" || staff.role === "admin"),
  });
  const resolvePaymentReview = useMutation({
    mutationFn: async ({ id, decision, receiptNumber, note }: { id: string; decision: "paid" | "failed"; receiptNumber: string; note: string }) => {
      const response = await api.admin["payment-reviews"][":id"].resolve.$patch({
        param: { id }, json: { decision, receiptNumber, note } as any,
      });
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Payment review could not be resolved.");
      return payload;
    },
    onSuccess: async (_payload, variables) => {
      setPaymentReviewDrafts(old => {
        const next = { ...old };
        delete next[variables.id];
        return next;
      });
      await queryClient.invalidateQueries({ queryKey: ["payment-reviews"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
    },
  });
  const staffUsersQ = useQuery({
    queryKey: ["staff-users"],
    queryFn: async () => (await api["staff-auth"].users.$get()).json(),
    enabled: activeTab === "team" && staff.role === "owner",
  });
  const staffAuditQ = useQuery({
    queryKey: ["staff-audit-logs"],
    queryFn: async () => (await api["staff-auth"]["audit-logs"].$get()).json(),
    enabled: activeTab === "team" && staff.role === "owner",
  });
  const createStaffUser = useMutation({
    mutationFn: async () => {
      const response = await api["staff-auth"].users.$post({ json: newStaff as any });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Staff account could not be created.");
      }
      return response.json();
    },
    onSuccess: async () => {
      setNewStaff({ fullName: "", email: "", password: "", role: "procurement" });
      await queryClient.invalidateQueries({ queryKey: ["staff-users"] });
      await queryClient.invalidateQueries({ queryKey: ["staff-audit-logs"] });
    },
  });
  const updateStaffUser = useMutation({
    mutationFn: async ({ id, role, isActive }: { id: string; role?: string; isActive?: boolean }) => {
      const response = await api["staff-auth"].users[":id"].$patch({
        param: { id }, json: { role, isActive } as any,
      });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Staff account could not be updated.");
      }
      return response.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff-users"] });
      await queryClient.invalidateQueries({ queryKey: ["staff-audit-logs"] });
    },
  });
  const updateCustomerAccount = useMutation({
    mutationFn: async ({ id, approvalStatus, wholesaleEnabled }: { id: string; approvalStatus?: string; wholesaleEnabled?: boolean }) => {
      const response = await api.admin["customer-accounts"][":id"].approval.$patch({
        param: { id }, json: { approvalStatus, wholesaleEnabled } as any,
      });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Organisation account could not be updated.");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-customer-accounts"] }),
  });

  const updateOrderStatus = useMutation({
    mutationFn: async ({ id, status, collectionCode }: { id: number; status: string; collectionCode?: string }) => {
      const response = await api.orders[":id"].status.$patch({ param: { id: String(id) }, json: { status, collectionCode } as any });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Order status could not be updated.");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-orders"] }),
  });

  const deleteProduct = useMutation({
    mutationFn: async (id: number) => {
      await api.admin.products[":id"].$delete({ param: { id: String(id) } });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-products"] }),
  });

  const addProduct = useMutation({
    mutationFn: async () => {
      await api.admin.products.$post({
        json: {
          ...newProduct,
          price: parseFloat(newProduct.price),
          originalPrice: newProduct.originalPrice ? parseFloat(newProduct.originalPrice) : null,
          categoryId: newProduct.categoryId ? parseInt(newProduct.categoryId) : null,
          wholesalePrice: newProduct.wholesalePrice ? parseFloat(newProduct.wholesalePrice) : null,
          retailPrice: parseFloat(newProduct.price),
          reorderLevel: parseFloat(newProduct.reorderLevel || "0"),
        }
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      setShowAddProduct(false);
      setNewProduct({ name: "", price: "", originalPrice: "", unit: "kg", image: "", categoryId: "", description: "", isFeatured: false, isBestSeller: false, isFlashSale: false, wholesalePrice: "", reorderLevel: "0" });
    },
  });

  const updateRiderStatus = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) => {
      await api.riders[":id"].status.$patch({ param: { id: String(id) }, json: { status } });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["riders"] }),
  });

  const createPickupPoint = useMutation({
    mutationFn: async () => {
      const response = await api["pickup-points"].$post({ json: { ...pickupDraft, capacityPerSlot: Number(pickupDraft.capacityPerSlot) } as any });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Pickup point could not be created.");
      }
      return response.json();
    },
    onSuccess: () => {
      setPickupDraft({ name: "", county: "", town: "", area: "", address: "", phone: "", capacityPerSlot: "20", instructions: "" });
      queryClient.invalidateQueries({ queryKey: ["pickup-points"] });
    },
  });
  const updatePickupPoint = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      const response = await api["pickup-points"][":id"].$patch({ param: { id: String(id) }, json: { isActive } });
      if (!response.ok) throw new Error("Pickup point could not be updated.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pickup-points"] }),
  });

  const revealBusinessIdentifier = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.admin["customer-identifiers"][":id"].reveal.$get({ param: { id } });
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Business identifier could not be revealed.");
      return payload.identifier as { id: string; identifierValue: string };
    },
    onSuccess: async (identifier) => {
      setRevealedIdentifiers(old => ({ ...old, [identifier.id]: identifier.identifierValue }));
      await queryClient.invalidateQueries({ queryKey: ["staff-audit-logs"] });
    },
  });

  const updateBusinessIdentifier = useMutation({
    mutationFn: async ({ id, verificationStatus }: { id: string; verificationStatus: string }) => {
      const response = await api.admin["customer-identifiers"][":id"].verification.$patch({
        param: { id }, json: { verificationStatus } as any,
      });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Business identifier could not be updated.");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-customer-accounts"] }),
  });

  const TABS = [
    { key: "overview", label: "Overview", icon: <TrendingUp size={16} /> },
    ...(staff.role === "owner" || staff.role === "admin" || staff.role === "fulfilment"
      ? [{ key: "orders", label: "Orders", icon: <ShoppingBag size={16} /> }]
      : []),
    ...(staff.role === "owner" || staff.role === "admin" || staff.role === "viewer"
      ? [{ key: "products", label: "Products", icon: <Package size={16} /> }]
      : []),
    ...(staff.role === "owner" || staff.role === "admin" || staff.role === "fulfilment"
      ? [{ key: "riders", label: "Riders", icon: <Truck size={16} /> }, { key: "pickup", label: "Pickup points", icon: <MapPin size={16} /> }]
      : []),
    ...(staff.role === "owner" || staff.role === "admin"
      ? [{ key: "customers", label: "Business accounts", icon: <Users size={16} /> }]
      : []),
    ...(staff.role === "owner" || staff.role === "admin"
      ? [{ key: "payments", label: "Payment reviews", icon: <AlertCircle size={16} /> }]
      : []),
    ...(staff.role === "owner"
      ? [{ key: "team", label: "Team & audit", icon: <Users size={16} /> }]
      : []),
  ];

  return (
    <div className="min-h-screen" style={{ background: "#f9fafb" }}>
      {/* Sidebar nav */}
      <div className="flex">
        <aside className="w-56 min-h-screen bg-white border-r border-gray-100 fixed top-0 left-0 bottom-0 hidden md:flex flex-col z-10">
          <div className="p-5 border-b border-gray-100">
            <Link to="/">
              <div className="flex items-center gap-2 cursor-pointer">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: "#16a34a" }}>
                  <Leaf size={18} color="white" />
                </div>
                <span className="font-bold text-lg" style={{ color: "#14532d" }}>Beimma</span>
              </div>
            </Link>
            <p className="text-xs text-gray-400 mt-1">Admin Dashboard</p>
          </div>
          <nav className="flex-1 p-3">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setActiveTab(t.key as any)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium mb-1 transition-all"
                style={{ background: activeTab === t.key ? "#f0fdf4" : "transparent", color: activeTab === t.key ? "#16a34a" : "#6b7280" }}>
                {t.icon} {t.label}
              </button>
            ))}
            {(staff.role === "owner" || staff.role === "admin" || staff.role === "procurement") && <Link to="/admin/procurement"><button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:bg-gray-50 transition-all"><Package size={16} /> Procurement & Inventory</button></Link>}
          </nav>
          <div className="p-3 border-t border-gray-100">
            <Link to="/rider">
              <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:bg-gray-50 transition-all">
                <Truck size={16} /> Rider View
              </button>
            </Link>
            <Link to="/">
              <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:bg-gray-50 transition-all">
                <ShoppingBag size={16} /> Customer View
              </button>
            </Link>
          </div>
        </aside>

        {/* Main */}
        <main className="flex-1 md:ml-56 p-5 md:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3">
            <div><p className="text-sm font-semibold text-slate-900">{staff.fullName}</p><p className="text-xs text-slate-500">{staff.email} · {String(staff.role).replaceAll("_"," ")}</p></div>
            <button type="button" onClick={onLogout} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Sign out</button>
          </div>
          {/* Mobile tabs */}
          <div className="flex gap-2 mb-6 md:hidden overflow-x-auto">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setActiveTab(t.key as any)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium flex-shrink-0 transition-all"
                style={{ background: activeTab === t.key ? "#16a34a" : "#f3f4f6", color: activeTab === t.key ? "white" : "#374151" }}>
                {t.icon} {t.label}
              </button>
            ))}
          </div>

          {/* Overview */}
          {activeTab === "overview" && (
            <div>
              <h1 className="text-2xl font-bold text-gray-900 mb-6">Dashboard Overview</h1>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {[
                  { label: "Total Orders", value: stats?.totalOrders || 0, icon: <ShoppingBag size={20} />, color: "#3b82f6", bg: "#dbeafe" },
                  { label: "Revenue", value: `KES ${(stats?.totalRevenue || 0).toLocaleString()}`, icon: <TrendingUp size={20} />, color: "#16a34a", bg: "#dcfce7" },
                  { label: "Pending", value: stats?.pendingOrders || 0, icon: <Clock size={20} />, color: "#f59e0b", bg: "#fef3c7" },
                  { label: "Active Riders", value: `${stats?.activeRiders || 0}/${stats?.totalRiders || 0}`, icon: <Truck size={20} />, color: "#8b5cf6", bg: "#ede9fe" },
                ].map((stat, i) => (
                  <div key={i} className="card p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: stat.bg, color: stat.color }}>
                        {stat.icon}
                      </div>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{stat.label}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="card p-4 text-center">
                  <p className="text-3xl font-bold" style={{ color: "#16a34a" }}>{stats?.totalProducts || 0}</p>
                  <p className="text-sm text-gray-500 mt-1">Products</p>
                </div>
                <div className="card p-4 text-center">
                  <p className="text-3xl font-bold" style={{ color: "#16a34a" }}>{stats?.deliveredOrders || 0}</p>
                  <p className="text-sm text-gray-500 mt-1">Delivered</p>
                </div>
              </div>
            </div>
          )}

          {/* Orders */}
          {activeTab === "orders" && (
            <div>
              <h1 className="text-2xl font-bold text-gray-900 mb-6">Orders</h1>
              <div className="space-y-3">
                {(ordersData?.orders || []).map((order: any) => (
                  <div key={order.id} className="card p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-bold text-gray-900 text-sm">Order #{order.id}</p>
                      <p className="text-xs text-gray-400">{new Date(order.createdAt).toLocaleDateString("en-KE")}</p>
                    </div>
                    <span className="badge text-white text-xs" style={{ background: STATUS_COLORS[order.status] || "#6b7280" }}>
                      {order.status}
                    </span>
                    <p className="font-bold text-sm" style={{ color: "#16a34a" }}>KES {order.total?.toFixed(0)}</p>
                    {(staff.role === "owner" || staff.role === "admin" || staff.role === "fulfilment") ? <>
                      <select
                        value={order.status}
                        onChange={e => updateOrderStatus.mutate({ id: order.id, status: e.target.value, collectionCode: collectionCodes[order.id] })}
                        className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-green-500"
                      >
                        {(order.fulfilmentType === "pickup"
                          ? ["pending", "confirmed", "preparing", "ready_for_pickup", "delivered", "cancelled"]
                          : ["pending", "confirmed", "preparing", "out_for_delivery", "delivered", "cancelled"]).map(s => (
                          <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
                        ))}
                      </select>
                      {order.fulfilmentType === "pickup" && order.status === "ready_for_pickup" && (
                        <input aria-label={`Collection code for order ${order.id}`} value={collectionCodes[order.id] || ""} onChange={e=>setCollectionCodes(old=>({...old,[order.id]:e.target.value.toUpperCase()}))} placeholder="Collection code" maxLength={6} className="w-28 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-mono"/>
                      )}
                    </> : <span className="text-xs text-slate-500">Read only</span>}
                    <Link to={`/track/${order.id}`}>
                      <button className="text-xs text-blue-600 hover:underline">View</button>
                    </Link>
                  </div>
                ))}
                {ordersData?.orders?.length === 0 && (
                  <div className="text-center py-10 text-gray-400">No orders yet</div>
                )}
              </div>
            </div>
          )}

          {/* Products */}
          {activeTab === "products" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-gray-900">Products</h1>
                {(staff.role === "owner" || staff.role === "admin") && <button onClick={() => setShowAddProduct(true)}
                  className="btn-primary text-sm flex items-center gap-2">
                  <Plus size={16} /> Add Product
                </button>}
              </div>

              {showAddProduct && (staff.role === "owner" || staff.role === "admin") && (
                <div className="card p-5 mb-5 animate-fade-up">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-bold text-gray-900">New Product</h3>
                    <button onClick={() => setShowAddProduct(false)}><X size={18} className="text-gray-400" /></button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input placeholder="Name" value={newProduct.name} onChange={e => setNewProduct({ ...newProduct, name: e.target.value })}
                      className="col-span-2 px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-green-500" />
                    <input type="number" placeholder="Price (KES)" value={newProduct.price} onChange={e => setNewProduct({ ...newProduct, price: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-green-500" />
                    <input type="number" placeholder="Original Price" value={newProduct.originalPrice} onChange={e => setNewProduct({ ...newProduct, originalPrice: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-green-500" />
                    <input type="number" min="0" step="0.01" placeholder="Wholesale price (KES)" value={newProduct.wholesalePrice} onChange={e => setNewProduct({ ...newProduct, wholesalePrice: e.target.value })} className="px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-green-500" />
                    <input type="number" min="0" step="0.001" placeholder="Reorder level" value={newProduct.reorderLevel} onChange={e => setNewProduct({ ...newProduct, reorderLevel: e.target.value })} className="px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-green-500" />
                    <input placeholder="Unit (kg/piece/etc)" value={newProduct.unit} onChange={e => setNewProduct({ ...newProduct, unit: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-green-500" />
                    <input placeholder="Image URL" value={newProduct.image} onChange={e => setNewProduct({ ...newProduct, image: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-green-500" />
                    <textarea placeholder="Description" value={newProduct.description} onChange={e => setNewProduct({ ...newProduct, description: e.target.value })}
                      className="col-span-2 px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-green-500 resize-none" rows={2} />
                    <div className="col-span-2 flex gap-4">
                      {["isFeatured", "isBestSeller", "isFlashSale"].map(key => (
                        <label key={key} className="flex items-center gap-2 text-sm cursor-pointer">
                          <input type="checkbox" checked={newProduct[key as keyof typeof newProduct] as boolean}
                            onChange={e => setNewProduct({ ...newProduct, [key]: e.target.checked })}
                            style={{ accentColor: "#16a34a" }} />
                          {key.replace("is", "")}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <button onClick={() => addProduct.mutate()} disabled={!newProduct.name || !newProduct.price || addProduct.isPending}
                      className="btn-primary text-sm">
                      {addProduct.isPending ? "Adding..." : "Add Product"}
                    </button>
                    <button onClick={() => setShowAddProduct(false)} className="btn-outline text-sm">Cancel</button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {(productsData?.products || []).map((p: any) => (
                  <div key={p.id} className="card p-3 flex items-center gap-3">
                    <img src={p.image} alt={p.name} className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
                      onError={(e) => { (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1542838132-92c53300491e?w=50&h=50&fit=crop"; }} />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-gray-900 truncate">{p.name}</p>
                      <p className="text-xs text-gray-400">KES {p.price} / {p.unit} · Stock: {p.stock}</p>
                    </div>
                    <div className="flex gap-1">
                      {p.isBestSeller && <span className="badge badge-green text-xs">Top</span>}
                      {p.isFlashSale && <span className="badge badge-orange text-xs">Sale</span>}
                    </div>
                    {(staff.role === "owner" || staff.role === "admin") && <button onClick={() => deleteProduct.mutate(p.id)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-red-50 transition-colors">
                      <Trash2 size={14} color="#ef4444" />
                    </button>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Riders */}
          {activeTab === "payments" && (staff.role === "owner" || staff.role === "admin") && (
            <div>
              <h1 className="mb-2 text-2xl font-bold text-gray-900">M-Pesa payment reviews</h1>
              <p className="mb-6 text-sm leading-6 text-gray-500">These payments did not match the normal automated checks. Confirm them only after checking the transaction in Safaricom’s authorised records. Manual confirmation requires the receipt number and an audit note.</p>
              {resolvePaymentReview.isError && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{(resolvePaymentReview.error as Error).message}</p>}
              {paymentReviewsQ.isLoading && <p className="text-sm text-slate-500">Loading payment reviews…</p>}
              {paymentReviewsQ.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{(paymentReviewsQ.error as Error).message}</p>}
              <div className="space-y-3">
                {(paymentReviewsQ.data as any)?.reviews?.map((payment:any) => {
                  const draft = paymentReviewDrafts[payment.id] || { decision: "paid" as const, receiptNumber: "", note: "" };
                  const setDraft = (patch: Partial<typeof draft>) => setPaymentReviewDrafts(old => ({
                    ...old, [payment.id]: { ...draft, ...patch },
                  }));
                  const canSubmit = draft.note.trim().length >= 8 &&
                    (draft.decision === "failed" || /^[A-Z0-9]{6,20}$/.test(draft.receiptNumber.trim().toUpperCase()));
                  return <div key={payment.id} className="rounded-2xl border border-amber-200 bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-slate-900">Order #{payment.orderId} · KES {Number(payment.amount).toLocaleString("en-KE")}</p>
                        <p className="mt-1 text-xs text-slate-500">{payment.customerName || "Customer"}{payment.customerEmail ? " · " + payment.customerEmail : ""}</p>
                        <p className="mt-1 text-xs text-slate-500">M-Pesa phone: {payment.phoneNumber} · order status: {String(payment.orderStatus).replaceAll("_"," ")}</p>
                        <p className="mt-1 break-all text-[11px] text-slate-400">Created: {payment.createdAt ? new Date(payment.createdAt).toLocaleString() : "Time unavailable"}</p>
                        {payment.merchantRequestId && <p className="mt-1 break-all text-[11px] text-slate-400">Merchant request: {payment.merchantRequestId}</p>}
                        {payment.checkoutRequestId && <p className="mt-1 break-all text-[11px] text-slate-400">Checkout request: {payment.checkoutRequestId}</p>}
                        <p className="mt-2 text-xs leading-5 text-amber-800">{payment.resultDescription || "Provider result requires manual review."}</p>
                      </div>
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">Review required</span>
                    </div>
                    <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                      <label className="text-xs font-semibold text-slate-600">Resolution
                        <select value={draft.decision} onChange={event=>setDraft({decision:event.target.value as "paid" | "failed"})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal">
                          <option value="paid">Confirm paid (verified in Safaricom)</option>
                          <option value="failed">Confirm payment failed</option>
                        </select>
                      </label>
                      {draft.decision === "paid" && <label className="text-xs font-semibold text-slate-600">Verified M-Pesa receipt number
                        <input maxLength={20} value={draft.receiptNumber} onChange={event=>setDraft({receiptNumber:event.target.value.toUpperCase()})} placeholder="e.g. QWE1234567" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"/>
                      </label>}
                      <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Reconciliation note (required)
                        <textarea rows={2} maxLength={500} value={draft.note} onChange={event=>setDraft({note:event.target.value})} placeholder="Record what was checked, who confirmed it and any support reference." className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"/>
                      </label>
                      <button type="button" disabled={!canSubmit || resolvePaymentReview.isPending} onClick={()=>resolvePaymentReview.mutate({id:payment.id,decision:draft.decision,receiptNumber:draft.receiptNumber,note:draft.note})} className="rounded-xl bg-[#23676A] px-4 py-3 text-sm font-bold text-white disabled:opacity-40 sm:col-span-2">
                        {resolvePaymentReview.isPending ? "Saving reconciliation…" : draft.decision === "paid" ? "Confirm verified payment" : "Mark payment failed"}
                      </button>
                    </div>
                  </div>;
                })}
                {!(paymentReviewsQ.data as any)?.reviews?.length && !paymentReviewsQ.isLoading && !paymentReviewsQ.isError && <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
                  <CheckCircle className="mx-auto text-emerald-600" size={28}/>
                  <p className="mt-3 font-semibold text-slate-900">No payments awaiting review</p>
                  <p className="mt-1 text-xs text-slate-500">M-Pesa transactions needing staff verification will appear here.</p>
                </div>}
              </div>
            </div>
          )}

          {activeTab === "team" && staff.role === "owner" && (
            <div>
              <h1 className="mb-2 text-2xl font-bold text-gray-900">Team & access</h1>
              <p className="mb-6 text-sm text-gray-500">Create named staff accounts, assign only the access each role needs, and review the recent staff activity log.</p>
              {(createStaffUser.isError || updateStaffUser.isError) && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{((createStaffUser.error || updateStaffUser.error) as Error).message}</p>}
              <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-5">
                <h2 className="mb-4 font-bold text-slate-900">Add a staff member</h2>
                <form onSubmit={event=>{event.preventDefault();createStaffUser.mutate();}} className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-600">Full name<input required maxLength={100} value={newStaff.fullName} onChange={e=>setNewStaff({...newStaff,fullName:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"/></label>
                  <label className="text-xs font-semibold text-slate-600">Work email<input required type="email" maxLength={160} value={newStaff.email} onChange={e=>setNewStaff({...newStaff,email:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"/></label>
                  <label className="text-xs font-semibold text-slate-600">Temporary password (14+ characters)<input required type="password" minLength={14} autoComplete="new-password" value={newStaff.password} onChange={e=>setNewStaff({...newStaff,password:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"/></label>
                  <label className="text-xs font-semibold text-slate-600">Role<select value={newStaff.role} onChange={e=>setNewStaff({...newStaff,role:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"><option value="admin">Administrator</option><option value="procurement">Procurement</option><option value="fulfilment">Fulfilment</option><option value="viewer">Read-only viewer</option><option value="owner">Owner</option></select></label>
                  <p className="text-xs leading-5 text-slate-500 sm:col-span-2">Share the temporary password securely. Staff should use a unique password and sign out on shared devices.</p>
                  <button type="submit" disabled={createStaffUser.isPending || newStaff.password.length<14} className="rounded-xl bg-[#23676A] px-4 py-3 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{createStaffUser.isPending?"Creating account…":"Create staff account"}</button>
                </form>
              </div>

              <div className="mb-7">
                <h2 className="mb-3 text-lg font-bold text-slate-900">Staff accounts</h2>
                {staffUsersQ.isLoading && <p className="text-sm text-slate-500">Loading staff accounts…</p>}
                <div className="space-y-3">
                  {(staffUsersQ.data as any)?.users?.map((member:any)=><div key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4">
                    <div><p className="font-bold text-slate-900">{member.fullName}</p><p className="mt-1 text-xs text-slate-500">{member.email}</p><p className="mt-1 text-xs text-slate-400">{member.lastLoginAt ? "Last sign-in: " + new Date(member.lastLoginAt).toLocaleString() : "Never signed in"}</p></div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select value={member.role} onChange={e=>updateStaffUser.mutate({id:member.id,role:e.target.value})} className="rounded-lg border border-slate-200 px-2 py-2 text-xs">
                        <option value="owner">Owner</option><option value="admin">Administrator</option><option value="procurement">Procurement</option><option value="fulfilment">Fulfilment</option><option value="viewer">Read-only</option>
                      </select>
                      <button type="button" disabled={member.id===staff.id || updateStaffUser.isPending} onClick={()=>updateStaffUser.mutate({id:member.id,isActive:!member.isActive})} className={"rounded-lg border px-3 py-2 text-xs font-semibold "+(member.isActive?"border-amber-200 text-amber-700":"border-emerald-200 text-emerald-700")}>{member.id===staff.id?"You":member.isActive?"Deactivate":"Activate"}</button>
                      <span className={"rounded-full px-2 py-1 text-xs font-semibold "+(member.isActive?"bg-emerald-50 text-emerald-700":"bg-slate-100 text-slate-500")}>{member.isActive?"Active":"Inactive"}</span>
                    </div>
                  </div>)}
                  {!(staffUsersQ.data as any)?.users?.length && !staffUsersQ.isLoading && <div className="rounded-xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">No staff accounts found.</div>}
                </div>
              </div>

              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold text-slate-900">Recent activity</h2><span className="text-xs text-slate-500">Latest 100 events</span></div>
                {staffAuditQ.isLoading && <p className="text-sm text-slate-500">Loading audit events…</p>}
                <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white">
                  {(staffAuditQ.data as any)?.logs?.map((log:any)=><div key={log.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 p-3 last:border-0">
                    <div><p className="text-sm font-semibold text-slate-800">{String(log.action).replaceAll("_"," ")}</p><p className="mt-1 text-xs text-slate-500">{log.staffEmail} · {log.entityType}{log.entityId ? " #" + log.entityId : ""}</p></div>
                    <time className="text-xs text-slate-400">{log.createdAt ? new Date(log.createdAt).toLocaleString() : ""}</time>
                  </div>)}
                  {!(staffAuditQ.data as any)?.logs?.length && !staffAuditQ.isLoading && <div className="p-6 text-sm text-slate-500">No staff activity has been recorded yet.</div>}
                </div>
              </div>
            </div>
          )}

          {activeTab === "customers" && (
            <div>
              <h1 className="mb-2 text-2xl font-bold text-gray-900">Business & organisation accounts</h1>
              <p className="mb-6 text-sm text-gray-500">Review traders, retailers, hotels, restaurants, schools and other organisations. Verification and wholesale pricing are separate decisions.</p>
              {(updateCustomerAccount.isError || updateBusinessIdentifier.isError) && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{((updateCustomerAccount.error || updateBusinessIdentifier.error) as Error).message}</p>}
              {customerAccountsQ.isLoading && <p className="py-8 text-sm text-slate-500">Loading organisation accounts…</p>}
              <div className="space-y-3">
                {(customerAccountsQ.data as any)?.accounts?.map((account:any)=><div key={account.id} className="rounded-2xl border border-slate-100 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">{account.businessName || "Unnamed organisation"}</p>
                      <p className="mt-1 text-xs text-slate-500">{account.organisationType || account.businessType || "Uncategorised"} · {account.legalForm || "Legal form not provided"}</p>
                      <p className="mt-1 text-xs text-slate-500">{account.fullName} · {account.email} · {account.phone}</p>
                      <p className="mt-1 text-xs text-slate-500">{account.businessLocation || "Location not provided"} · {account.beimmaBusinessId || "No Beimma Business ID"}</p>
                      {(account.identifiers || []).map((identifier:any)=><div key={identifier.id} className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="font-medium">{identifier.identifierType}:</span>
                        <span className="font-mono">{revealedIdentifiers[identifier.id] || identifier.identifierValue}</span>
                        {identifier.encryptedAtRest && <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] text-slate-500">Encrypted at rest</span>}
                        <span className={"rounded-full px-2 py-1 font-semibold "+(identifier.verificationStatus==="verified"?"bg-emerald-50 text-emerald-700":identifier.verificationStatus==="rejected"?"bg-red-50 text-red-700":"bg-amber-50 text-amber-800")}>{identifier.verificationStatus}</span>
                        {revealedIdentifiers[identifier.id]
                          ? <button type="button" onClick={()=>setRevealedIdentifiers(old=>{const next={...old};delete next[identifier.id];return next;})} className="rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-600">Hide</button>
                          : <button type="button" onClick={()=>revealBusinessIdentifier.mutate(identifier.id)} disabled={revealBusinessIdentifier.isPending} className="rounded-md border border-[#B5DDDA] px-2 py-1 font-semibold text-[#23676A]">{revealBusinessIdentifier.isPending ? "Revealing…" : "Reveal"}</button>}
                        {identifier.verificationStatus!=="verified" && <button type="button" onClick={()=>updateBusinessIdentifier.mutate({id:identifier.id,verificationStatus:"verified"})} disabled={updateBusinessIdentifier.isPending || !revealedIdentifiers[identifier.id]} className="rounded-md border border-emerald-200 px-2 py-1 font-semibold text-emerald-700 disabled:opacity-40">Mark verified</button>}
                        {identifier.verificationStatus!=="rejected" && <button type="button" onClick={()=>updateBusinessIdentifier.mutate({id:identifier.id,verificationStatus:"rejected"})} disabled={updateBusinessIdentifier.isPending} className="rounded-md border border-red-200 px-2 py-1 font-semibold text-red-700">Mark invalid</button>}
                      </div>)}
                      {(revealBusinessIdentifier.isError) && <p role="alert" className="mt-2 text-xs text-red-600">{(revealBusinessIdentifier.error as Error).message}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">{String(account.approvalStatus).replaceAll("_"," ")}</span>
                      <span className={"rounded-full px-2 py-1 text-xs font-semibold "+(account.wholesaleEnabled?"bg-emerald-50 text-emerald-800":"bg-slate-100 text-slate-600")}>{account.wholesaleEnabled?"Trade pricing enabled":"Trade pricing off"}</span>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    {account.approvalStatus !== "approved" && <button onClick={()=>updateCustomerAccount.mutate({id:account.id,approvalStatus:"approved"})} disabled={updateCustomerAccount.isPending} className="rounded-lg bg-[#23676A] px-3 py-2 text-xs font-semibold text-white">Approve organisation</button>}
                    {account.approvalStatus !== "rejected" && <button onClick={()=>updateCustomerAccount.mutate({id:account.id,approvalStatus:"rejected"})} disabled={updateCustomerAccount.isPending} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">Reject</button>}
                    {account.approvalStatus === "approved" && <button onClick={()=>updateCustomerAccount.mutate({id:account.id,wholesaleEnabled:!account.wholesaleEnabled})} disabled={updateCustomerAccount.isPending} className="rounded-lg border border-[#B5DDDA] px-3 py-2 text-xs font-semibold text-[#23676A]">{account.wholesaleEnabled?"Disable trade pricing":"Enable trade pricing"}</button>}
                  </div>
                </div>)}
                {!(customerAccountsQ.data as any)?.accounts?.length && !customerAccountsQ.isLoading && <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">No organisation accounts have registered yet.</div>}
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-500">Approving a business does not automatically enable wholesale prices. Staff must explicitly turn on trade pricing after verifying the appropriate supporting details.</p>
            </div>
          )}

          {activeTab === "pickup" && (
            <div>
              <h1 className="mb-2 text-2xl font-bold text-gray-900">Pickup points</h1>
              <p className="mb-6 text-sm text-gray-500">Manage Beimma collection locations, their local areas and per-slot capacity.</p>
              <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-5">
                <h2 className="mb-4 font-bold">Add a collection point</h2>
                <form onSubmit={event=>{event.preventDefault();createPickupPoint.mutate();}} className="grid gap-3 sm:grid-cols-2">
                  <input required placeholder="Pickup point name" value={pickupDraft.name} onChange={e=>setPickupDraft({...pickupDraft,name:e.target.value})} className="rounded-xl border px-3 py-2.5 text-sm"/>
                  <input required placeholder="County" value={pickupDraft.county} onChange={e=>setPickupDraft({...pickupDraft,county:e.target.value})} className="rounded-xl border px-3 py-2.5 text-sm"/>
                  <input required placeholder="Town" value={pickupDraft.town} onChange={e=>setPickupDraft({...pickupDraft,town:e.target.value})} className="rounded-xl border px-3 py-2.5 text-sm"/>
                  <input placeholder="Estate / area" value={pickupDraft.area} onChange={e=>setPickupDraft({...pickupDraft,area:e.target.value})} className="rounded-xl border px-3 py-2.5 text-sm"/>
                  <input required placeholder="Street address / landmark" value={pickupDraft.address} onChange={e=>setPickupDraft({...pickupDraft,address:e.target.value})} className="rounded-xl border px-3 py-2.5 text-sm sm:col-span-2"/>
                  <input placeholder="Contact phone" value={pickupDraft.phone} onChange={e=>setPickupDraft({...pickupDraft,phone:e.target.value})} className="rounded-xl border px-3 py-2.5 text-sm"/>
                  <input required type="number" min="1" max="1000" placeholder="Orders per slot" value={pickupDraft.capacityPerSlot} onChange={e=>setPickupDraft({...pickupDraft,capacityPerSlot:e.target.value})} className="rounded-xl border px-3 py-2.5 text-sm"/>
                  <input placeholder="Collection instructions" value={pickupDraft.instructions} onChange={e=>setPickupDraft({...pickupDraft,instructions:e.target.value})} className="rounded-xl border px-3 py-2.5 text-sm sm:col-span-2"/>
                  {createPickupPoint.isError && <p className="text-sm text-red-600 sm:col-span-2">{(createPickupPoint.error as Error).message}</p>}
                  <button type="submit" disabled={createPickupPoint.isPending} className="rounded-xl bg-[#23676A] px-4 py-3 text-sm font-bold text-white sm:col-span-2 disabled:opacity-50">{createPickupPoint.isPending?"Saving…":"Add pickup point"}</button>
                </form>
              </div>
              <div className="space-y-3">
                {pickupPointsQ.isLoading && <p className="text-sm text-slate-500">Loading pickup points…</p>}
                {(pickupPointsQ.data as any)?.pickupPoints?.map((point:any)=><div key={point.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4">
                  <div><p className="font-bold text-slate-900">{point.name}</p><p className="text-xs text-slate-500">{point.address}, {point.area ? point.area+", " : ""}{point.town}, {point.county}</p><p className="mt-1 text-xs text-slate-500">Capacity: {point.capacityPerSlot} orders per collection slot · {point.phone || "No phone added"}</p></div>
                  <div className="flex items-center gap-2"><span className={"rounded-full px-2 py-1 text-xs font-semibold "+(point.isActive?"bg-emerald-50 text-emerald-700":"bg-slate-100 text-slate-500")}>{point.isActive?"Active":"Inactive"}</span><button onClick={()=>updatePickupPoint.mutate({id:point.id,isActive:!point.isActive})} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">{point.isActive?"Disable":"Activate"}</button></div>
                </div>)}
                {!(pickupPointsQ.data as any)?.pickupPoints?.length && !pickupPointsQ.isLoading && <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">No pickup points are configured yet.</div>}
              </div>
            </div>
          )}

          {activeTab === "riders" && (
            <div>
              <h1 className="text-2xl font-bold text-gray-900 mb-6">Riders</h1>
              <div className="space-y-4">
                {(ridersData?.riders || []).map((rider: any) => (
                  <div key={rider.id} className="card p-4">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-full flex items-center justify-center text-2xl" style={{ background: "#dcfce7" }}>🏍️</div>
                      <div className="flex-1">
                        <p className="font-bold text-gray-900">{rider.name}</p>
                        <p className="text-sm text-gray-500">{rider.phone} · {rider.vehiclePlate}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-gray-400">⭐ {rider.rating} · {rider.totalDeliveries} deliveries</span>
                        </div>
                      </div>
                      <div>
                        <span className="badge text-white text-xs px-2 py-1 rounded-full mb-2 block text-center"
                          style={{ background: rider.status === "available" ? "#16a34a" : rider.status === "busy" ? "#f97316" : "#6b7280" }}>
                          {rider.status}
                        </span>
                        <select value={rider.status}
                          onChange={e => updateRiderStatus.mutate({ id: rider.id, status: e.target.value })}
                          className="text-xs border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:border-green-500">
                          <option value="offline">Offline</option>
                          <option value="available">Available</option>
                          <option value="busy">Busy</option>
                        </select>
                      </div>
                    </div>
                    {rider.location && (
                      <div className="mt-2 text-xs text-gray-400 flex items-center gap-1">
                        <span>📍</span>
                        <span>Lat: {rider.location.lat?.toFixed(4)}, Lng: {rider.location.lng?.toFixed(4)}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}


export default function AdminPage() {
  const [token, setToken] = useState(() => getStaffToken());
  const [staff, setStaff] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    if (!token) {
      setStaff(null);
      setChecking(false);
      return () => { active = false; };
    }
    setChecking(true);
    api["staff-auth"].me.$get().then(async (response) => {
      const payload = await response.json() as any;
      if (!active) return;
      if (!response.ok) {
        clearStaffToken();
        setToken("");
        setStaff(null);
        setError(payload.error || "Your staff session has expired. Sign in again.");
        return;
      }
      setStaff(payload.staff);
      setError("");
    }).catch(() => {
      if (active) setError("Unable to check your staff session. Check your connection and try again.");
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [token]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) { setError("Enter your staff email and password."); return; }
    setSubmitting(true);
    setError("");
    try {
      const response = await api["staff-auth"].login.$post({ json: { email: email.trim(), password } });
      const payload = await response.json() as any;
      if (!response.ok) { setError(payload.error || "Staff sign-in failed."); return; }
      saveStaffToken(payload.token);
      setStaff(payload.staff);
      setToken(payload.token);
      setPassword("");
    } catch {
      setError("Unable to reach Beimma. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function signOut() {
    try { await api["staff-auth"].logout.$post(); } catch { /* Always clear the local session. */ }
    clearStaffToken();
    setToken("");
    setStaff(null);
    setPassword("");
    setError("");
  }

  if (checking) return <main className="flex min-h-screen items-center justify-center bg-[#F7F8F4]"><div className="rounded-2xl border border-slate-200 bg-white px-7 py-6 text-center shadow-sm"><div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-[#23676A] border-t-transparent" /><p className="mt-3 text-sm text-slate-600">Checking staff session...</p></div></main>;

  if (!token || !staff) {
    return <main className="min-h-screen bg-[#F7F8F4] px-4 py-12">
      <form onSubmit={signIn} className="mx-auto mt-12 max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E6F2EF] text-[#23676A]"><Leaf size={24} /></div>
        <p className="text-xs font-bold uppercase tracking-widest text-[#38A3A5]">Beimma operations</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Staff sign in</h1>
        <p className="mt-2 text-sm text-slate-600">Use the work account created by your Beimma owner. Customer accounts cannot access the staff workspace.</p>
        <label htmlFor="staff-email" className="mt-6 block text-sm font-semibold text-slate-700">Work email</label>
        <input id="staff-email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#38A3A5]" required />
        <label htmlFor="staff-password" className="mt-4 block text-sm font-semibold text-slate-700">Password</label>
        <input id="staff-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-3 text-sm outline-none focus:border-[#38A3A5]" required />
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={submitting} className="mt-5 w-full rounded-xl bg-[#23676A] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">{submitting ? "Signing in..." : "Sign in to operations"}</button>
        <Link to="/" className="mt-4 block text-center text-sm font-medium text-[#23676A]">Return to Beimma shop</Link>
      </form>
    </main>;
  }

  return <AdminDashboard staff={staff} onLogout={signOut} />;
}
