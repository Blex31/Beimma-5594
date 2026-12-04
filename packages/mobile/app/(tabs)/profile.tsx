import { View, Text, TouchableOpacity, ScrollView, Alert, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { api, getSessionId } from "../../lib/api";
import { useRouter } from "expo-router";
import { MapPin, Tag, Package, ChevronRight, Phone, Mail, Info, Star, CalendarDays, Sparkles } from "lucide-react-native";
import { setCustomerAccountType } from "../../lib/customer-mode";
import { clearCustomerSession, getCustomerProfile } from "../../lib/customer-auth";

const PROMO_COLORS = ["#E6F2EF", "#dbeafe", "#fef3c7", "#fce7f3", "#ede9fe"];
const PROMO_TEXT_COLORS = ["#38A3A5", "#2563eb", "#d97706", "#be185d", "#7c3aed"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 20 }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: "#6b7280", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
        {title}
      </Text>
      <View style={{
        backgroundColor: "white", borderRadius: 14,
        shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
        overflow: "hidden",
      }}>
        {children}
      </View>
    </View>
  );
}

function NavItem({ icon, label, onPress, last = false }: { icon: React.ReactNode; label: string; onPress: () => void; last?: boolean }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{
        flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14,
        borderBottomWidth: last ? 0 : 1, borderBottomColor: "#f3f4f6",
      }}
    >
      <View style={{ marginRight: 12 }}>{icon}</View>
      <Text style={{ flex: 1, fontSize: 15, color: "#111827" }}>{label}</Text>
      <ChevronRight size={16} color="#9ca3af" />
    </TouchableOpacity>
  );
}

export default function ProfileScreen() {
  const sessionId = getSessionId();
  const router = useRouter();
  const customer = getCustomerProfile();

  const { data: ordersData } = useQuery({
    queryKey: ["orders", sessionId],
    queryFn: async () => {
      const res = await api.orders.$get({ query: { sessionId } });
      return res.json();
    },
  });

  const { data: promosData } = useQuery({
    queryKey: ["promos"],
    queryFn: async () => {
      const res = await api.promos.$get();
      return res.json();
    },
  });

  const orders = Array.isArray((ordersData as any)?.orders)
    ? (ordersData as any).orders
    : Array.isArray(ordersData)
    ? ordersData
    : [];
  const promos = Array.isArray((promosData as any)?.promos)
    ? (promosData as any).promos
    : Array.isArray(promosData)
    ? promosData
    : [];
  const delivered = orders.filter((o: any) => o.status === "delivered").length;
  const active = orders.filter((o: any) => !["delivered", "cancelled"].includes(o.status)).length;

  const signOut = () => {
    const performSignOut = () => {
      void (async () => {
        try {
          await api.auth.logout.$post();
        } catch {
          // Always clear local credentials even if the server is unreachable.
        } finally {
          clearCustomerSession();
          setCustomerAccountType(null);
          router.replace("/auth" as any);
        }
      })();
    };

    if (Platform.OS === "web") {
      performSignOut();
      return;
    }
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: performSignOut },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f8fafc" }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        <Text style={{ fontSize: 22, fontWeight: "bold", color: "#111827", marginBottom: 20 }}>Profile</Text>
        <Section title="Account type">
          <View style={{ padding: 14 }}>
            {customer ? <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: "#E6F2EF", alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontSize: 24 }}>{customer.accountType === "mama_mboga" ? "🥬" : "🏡"}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "bold", color: "#111827" }}>{customer.accountType === "mama_mboga" ? "Business / Organisation" : "Individual / Household"}</Text>
                  <Text style={{ marginTop: 3, fontSize: 11, color: "#6b7280" }}>{customer.fullName} · {customer.email}</Text>
                  {customer.businessName ? <Text style={{ marginTop: 2, fontSize: 11, color: "#6b7280" }}>{customer.businessName} · {customer.businessLocation}</Text> : null}
                  {customer.beimmaBusinessId ? <Text style={{ marginTop: 2, fontSize: 11, color: "#23676A", fontWeight: "700" }}>Beimma ID: {customer.beimmaBusinessId}</Text> : null}
                </View>
              </View>
              {customer.accountType === "mama_mboga" && <View style={{ marginTop: 13, borderRadius: 11, backgroundColor: customer.approvalStatus === "approved" ? "#E6F2EF" : "#FFF7E6", padding: 12 }}>
                <Text style={{ fontSize: 12, fontWeight: "bold", color: customer.approvalStatus === "approved" ? "#23676A" : "#92400e" }}>{customer.approvalStatus === "approved" ? "Business account approved" : customer.approvalStatus === "rejected" ? "Business account needs follow-up" : customer.approvalStatus === "suspended" ? "Business account suspended" : "Business account pending review"}</Text>
                <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16, color: "#6b7280" }}>Verification and trade pricing are separate. Beimma staff enable wholesale pricing after review.</Text>
              </View>}
              <TouchableOpacity onPress={signOut} style={{ marginTop: 14, minHeight: 44, borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 11, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: "#334155" }}>Sign out</Text>
              </TouchableOpacity>
            </> : <>
              <Text style={{ fontSize: 12, color: "#6b7280", lineHeight: 18 }}>You are browsing as a guest. Create an account to save whether you shop for your home or restock a business.</Text>
              <TouchableOpacity onPress={() => router.push("/auth" as any)} style={{ marginTop: 12, minHeight: 44, borderRadius: 11, backgroundColor: "#23676A", alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 13, fontWeight: "bold", color: "white" }}>Sign up / Sign in</Text>
              </TouchableOpacity>
            </>}
          </View>
        </Section>

        {/* Stats */}
        <View style={{
          flexDirection: "row", gap: 12, marginBottom: 24,
        }}>
          {[
            { label: "Total Orders", value: orders.length, icon: "📦" },
            { label: "Delivered", value: delivered, icon: "✅" },
            { label: "Active", value: active, icon: "🚴" },
          ].map((stat) => (
            <View key={stat.label} style={{
              flex: 1, backgroundColor: "white", borderRadius: 14, padding: 14, alignItems: "center",
              shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
            }}>
              <Text style={{ fontSize: 22 }}>{stat.icon}</Text>
              <Text style={{ fontSize: 20, fontWeight: "bold", color: "#111827", marginTop: 4 }}>{stat.value}</Text>
              <Text style={{ fontSize: 11, color: "#6b7280", textAlign: "center", marginTop: 2 }}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {/* Promo Codes */}
        {promos.length > 0 && (
          <Section title="Available Promos">
            {promos.map((promo: any, i: number) => (
              <View key={promo.id} style={{
                flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14,
                borderBottomWidth: i < promos.length - 1 ? 1 : 0, borderBottomColor: "#f3f4f6",
              }}>
                <View style={{
                  backgroundColor: PROMO_COLORS[i % PROMO_COLORS.length], borderRadius: 8,
                  paddingHorizontal: 10, paddingVertical: 6, marginRight: 12,
                }}>
                  <Text style={{
                    fontSize: 13, fontWeight: "bold",
                    color: PROMO_TEXT_COLORS[i % PROMO_TEXT_COLORS.length],
                    fontFamily: "monospace",
                  }}>{promo.code}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "600", color: "#111827" }}>
                    {promo.discountType === "percentage"
                      ? `${promo.discountValue}% off`
                      : `KES ${promo.discountValue} off`}
                  </Text>
                  {promo.minOrder > 0 && (
                    <Text style={{ fontSize: 12, color: "#9ca3af" }}>Min. order KES {promo.minOrder}</Text>
                  )}
                </View>
                <Tag size={16} color="#9ca3af" />
              </View>
            ))}
          </Section>
        )}

        {/* Quick links */}
        <Section title="My Account">
          <NavItem icon={<CalendarDays size={18} color="#38A3A5" />} label="Weekly meal planner" onPress={() => router.push("/meal-planner" as any)} />
          <NavItem icon={<Sparkles size={18} color="#38A3A5" />} label="Beimma AI Kitchen" onPress={() => router.push("/ai-kitchen" as any)} />
          <NavItem
            icon={<Package size={18} color="#38A3A5" />}
            label="My Orders"
            onPress={() => router.push("/(tabs)/orders" as any)}
          />
          <NavItem
            icon={<MapPin size={18} color="#38A3A5" />}
            label="Saved Addresses"
            onPress={() => Alert.alert("Addresses", "Manage your delivery addresses")}
          />
          <NavItem
            icon={<Star size={18} color="#38A3A5" />}
            label="Flash Deals"
            onPress={() => router.push("/(tabs)" as any)}
            last
          />
        </Section>

        <Section title="Support">
          <NavItem
            icon={<Phone size={18} color="#6b7280" />}
            label="Call Us: +254 700 123 456"
            onPress={() => Alert.alert("Call", "Dial +254 700 123 456")}
          />
          <NavItem
            icon={<Mail size={18} color="#6b7280" />}
            label="Contact Beimma support"
            onPress={() => Alert.alert("Support", "Beimma support contact details are being configured.")}
          />
          <NavItem
            icon={<Info size={18} color="#6b7280" />}
            label="About Beimma"
            onPress={() => Alert.alert("About", "Beimma — Quality produce. Reliable supply.\nWholesale, distribution and retail.")}
            last
          />
        </Section>

        {/* App version */}
        <View style={{ alignItems: "center", paddingVertical: 8 }}>
          <Text style={{ fontSize: 12, color: "#d1d5db" }}>Beimma v1.0.0 · Made in Kenya 🇰🇪</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
