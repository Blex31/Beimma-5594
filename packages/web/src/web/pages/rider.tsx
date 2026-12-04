import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { Phone, Package, CheckCircle, Navigation, Leaf, MapPin, Clock, LocateFixed } from "lucide-react";

export default function RiderPage() {
  const queryClient = useQueryClient();
  const [riderId, setRiderId] = useState<number | null>(null);
  const [isSharingLocation, setIsSharingLocation] = useState(false);
  const [geoMessage, setGeoMessage] = useState("");
  const watchId = useRef<number | null>(null);

  const staffSessionQ = useQuery({
    queryKey: ["staff-session"],
    queryFn: async () => {
      const response = await api["staff-auth"].me.$get();
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Staff sign-in is required.");
      return payload.staff;
    },
  });
  const staff = staffSessionQ.data;
  const canAccess = !!staff && ["owner", "admin", "fulfilment"].includes(staff.role);

  const { data: ridersData } = useQuery({
    queryKey: ["riders"],
    queryFn: async () => {
      const response = await api.riders.$get();
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not load riders.");
      return payload;
    },
    enabled: canAccess,
  });

  const { data: ordersData } = useQuery({
    queryKey: ["admin-orders"],
    queryFn: async () => {
      const response = await api.admin.orders.$get();
      const payload = await response.json() as any;
      if (!response.ok) throw new Error(payload.error || "Could not load orders.");
      return payload;
    },
    refetchInterval: canAccess ? 8000 : false,
    enabled: canAccess,
  });

  const riders = (ridersData as any)?.riders || [];
  useEffect(() => {
    if (riders.length && !riders.some((r: any) => r.id === riderId)) setRiderId(riders[0].id);
  }, [ridersData, riderId, riders]);

  const currentRider = riders.find((r: any) => r.id === riderId) || riders[0] || null;

  const updateLocation = useMutation({
    mutationFn: async ({ lat, lng }: { lat: number; lng: number }) => {
      if (!currentRider) throw new Error("Select a rider before sharing a location.");
      const response = await api.riders[":id"].location.$patch({
        param: { id: String(currentRider.id) },
        json: { lat, lng, heading: 0 },
      });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Rider location could not be updated.");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["riders"] }),
  });

  const updateStatus = useMutation({
    mutationFn: async (status: string) => {
      if (!currentRider) throw new Error("Select a rider.");
      const response = await api.riders[":id"].status.$patch({ param: { id: String(currentRider.id) }, json: { status } });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Rider status could not be updated.");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["riders"] }),
  });

  const updateOrderStatus = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) => {
      const response = await api.orders[":id"].status.$patch({ param: { id: String(id) }, json: { status } });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Order status could not be updated.");
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-orders"] }),
  });

  function stopLocationSharing() {
    if (watchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setIsSharingLocation(false);
  }

  function startLocationSharing() {
    if (!currentRider) {
      setGeoMessage("Choose a rider before sharing a location.");
      return;
    }
    if (!navigator.geolocation) {
      setGeoMessage("This browser does not support location sharing.");
      return;
    }
    if (watchId.current !== null) return;
    setGeoMessage("Waiting for location permission...");
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        updateLocation.mutate({ lat: position.coords.latitude, lng: position.coords.longitude });
        setIsSharingLocation(true);
        setGeoMessage("This device is sharing its current location for " + currentRider.name + ".");
      },
      (error) => {
        stopLocationSharing();
        setGeoMessage(error.message || "Location permission was not granted.");
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
  }

  useEffect(() => () => {
    if (watchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current);
  }, []);

  const activeOrders = ((ordersData as any)?.orders || []).filter((o: any) =>
    o.riderId === currentRider?.id && ["confirmed", "preparing", "out_for_delivery"].includes(o.status)
  );

  if (staffSessionQ.isLoading) return <div className="flex min-h-screen items-center justify-center bg-[#f9fafb] text-sm text-slate-500">Checking fulfilment staff access...</div>;
  if (!canAccess) return <div className="flex min-h-screen items-center justify-center bg-[#f9fafb] p-4">
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center">
      <h1 className="text-xl font-bold text-slate-900">Fulfilment access required</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">{staffSessionQ.isError ? "Sign in with a Beimma staff account to continue." : "Your staff role does not include delivery fulfilment access."}</p>
      <Link to="/admin" className="mt-5 inline-flex rounded-xl bg-[#23676A] px-4 py-3 text-sm font-semibold text-white">Go to staff sign in</Link>
    </div>
  </div>;

  return (
    <div className="min-h-screen" style={{ background: "#f9fafb" }}>
      {/* Header */}
      <div className="sticky top-0 z-50 bg-white border-b border-gray-100 shadow-sm">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/">
            <div className="flex items-center gap-2 cursor-pointer">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: "#38A3A5" }}>
                <Leaf size={14} color="white" />
              </div>
              <span className="font-bold" style={{ color: "#23676A" }}>Beimma Delivery Team</span>
            </div>
          </Link>
          {currentRider && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">{currentRider.name?.split(" ")[0]}</span>
              <span className="badge text-white text-xs px-2 py-0.5 rounded-full"
                style={{ background: currentRider.status === "available" ? "#38A3A5" : currentRider.status === "busy" ? "#FFDA63" : "#6b7280" }}>
                {currentRider.status}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-4 space-y-4">
        {/* Rider selector */}
        <div className="card p-4">
          <p className="text-xs font-semibold text-gray-400 uppercase mb-2">Select rider for fulfilment updates</p>
          {riders.length === 0 ? <p className="text-sm text-slate-500">No rider accounts are configured yet. Add riders in the staff dashboard first.</p> : <div className="flex gap-2 flex-wrap">
            {riders.map((r: any) => (
              <button key={r.id} onClick={() => { stopLocationSharing(); setRiderId(r.id); setGeoMessage(""); }}
                className="px-3 py-1.5 rounded-full text-sm font-medium transition-all"
                style={{ background: riderId === r.id ? "#38A3A5" : "#f3f4f6", color: riderId === r.id ? "white" : "#374151" }}>
                {r.name?.split(" ")[0]}
              </button>
            ))}
          </div>}
        </div>

                {/* Rider availability */}
        <div className="card p-4">
          <div className="mb-3">
            <p className="font-semibold text-gray-900">Rider availability</p>
            <p className="text-xs text-gray-400">Supervisor controls for the selected delivery rider</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {["available", "busy", "offline"].map(s => (
              <button key={s} onClick={() => updateStatus.mutate(s)} disabled={!currentRider || updateStatus.isPending}
                className="px-3 py-1.5 rounded-full text-xs font-semibold transition-all capitalize disabled:opacity-40"
                style={{ background: currentRider?.status === s ? (s === "available" ? "#38A3A5" : s === "busy" ? "#FFDA63" : "#6b7280") : "#f3f4f6", color: currentRider?.status === s ? "white" : "#374151" }}>
                {s}
              </button>
            ))}
          </div>
          {updateStatus.isError && <p role="alert" className="mt-2 text-xs text-red-600">{(updateStatus.error as Error).message}</p>}
        </div>

        {/* Verified device location */}
        <div className="card overflow-hidden p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-gray-900">Rider location</p>
              <p className="mt-1 text-xs leading-5 text-gray-500">Location is only updated while a fulfilment staff member explicitly shares this device location.</p>
            </div>
            <span className="rounded-full px-2 py-1 text-xs font-semibold" style={{ background: isSharingLocation ? "#dcfce7" : "#f3f4f6", color: isSharingLocation ? "#166534" : "#64748b" }}>{isSharingLocation ? "Sharing location" : "Not sharing"}</span>
          </div>
          {currentRider?.location ? <div className="mt-4 rounded-xl bg-slate-50 p-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><MapPin size={14}/> {currentRider.location.lat?.toFixed(5)}, {currentRider.location.lng?.toFixed(5)}</p>
            <p className="mt-1 text-xs text-slate-500">Last recorded: {currentRider.location.updatedAt ? new Date(currentRider.location.updatedAt).toLocaleString("en-KE") : "Timestamp unavailable"}</p>
          </div> : <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">No location has been received for this rider yet.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {!isSharingLocation
              ? <button type="button" disabled={!currentRider || updateLocation.isPending} onClick={startLocationSharing} className="inline-flex items-center gap-2 rounded-xl bg-[#23676A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><LocateFixed size={15}/> Share this device location</button>
              : <button type="button" onClick={stopLocationSharing} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">Stop sharing</button>}
          </div>
          {geoMessage && <p role="status" className="mt-3 text-xs text-slate-600">{geoMessage}</p>}
          {updateLocation.isError && <p role="alert" className="mt-2 text-xs text-red-600">{(updateLocation.error as Error).message}</p>}
        </div>

        {/* Active orders */}
        <div>
          <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
            <Package size={18} style={{ color: "#38A3A5" }} /> Assigned active deliveries ({activeOrders.length})
          </h2>
          {activeOrders.length === 0 ? (
            <div className="card p-8 text-center">
              <div className="text-4xl mb-2">✅</div>
              <p className="text-gray-500 text-sm">No active deliveries. Stand by!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeOrders.map((order: any) => {
                let addr: { street?: string; area?: string; city?: string } | null = null;
                if (order.addressSnapshot) {
                  try {
                    const parsed = JSON.parse(order.addressSnapshot);
                    addr = typeof parsed === "object" && parsed !== null ? parsed : { street: String(parsed) };
                  } catch {
                    addr = { street: String(order.addressSnapshot) };
                  }
                }
                return (
                  <div key={order.id} className="card p-4">
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-bold text-gray-900">Order #{order.id}</p>
                      <span className="badge badge-orange text-xs">{order.status.replace(/_/g, " ")}</span>
                    </div>
                    {addr && (
                      <div className="flex items-center gap-1.5 text-sm text-gray-500 mb-2">
                        <MapPin size={13} style={{ color: "#38A3A5" }} />
                        {[addr.street, addr.area || addr.city].filter(Boolean).join(", ")}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 text-sm text-gray-500 mb-3">
                      <Clock size={13} />
                      Placed: {new Date(order.createdAt).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}
                    </div>
                    <div className="flex gap-2">
                      {order.status === "confirmed" && (
                        <button onClick={() => updateOrderStatus.mutate({ id: order.id, status: "preparing" })}
                          className="flex-1 text-sm font-medium py-2 rounded-xl transition-all"
                          style={{ background: "#FFDA63", color: "white" }}>
                          Start Preparing
                        </button>
                      )}
                      {order.status === "preparing" && (
                        <button onClick={() => updateOrderStatus.mutate({ id: order.id, status: "out_for_delivery" })}
                          className="flex-1 text-sm font-medium py-2 rounded-xl transition-all"
                          style={{ background: "#8b5cf6", color: "white" }}>
                          🚀 Start Delivery
                        </button>
                      )}
                      {order.status === "out_for_delivery" && (
                        <button onClick={() => updateOrderStatus.mutate({ id: order.id, status: "delivered" })}
                          className="flex-1 text-sm font-medium py-2 rounded-xl transition-all"
                          style={{ background: "#38A3A5", color: "white" }}>
                          <CheckCircle size={14} className="inline mr-1" /> Mark Delivered
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
