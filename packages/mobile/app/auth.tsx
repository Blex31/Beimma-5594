import { useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { Leaf, Store } from "lucide-react-native";
import { api } from "../lib/api";
import { saveCustomerSession } from "../lib/customer-auth";
import { setCustomerAccountType, type CustomerMode } from "../lib/customer-mode";

const fieldStyle = {
  backgroundColor: "white", borderWidth: 1, borderColor: "#dbe3e7",
  borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13,
  color: "#111827", fontSize: 14, marginTop: 6,
} as const;

export default function AuthScreen() {
  const router = useRouter();
  const [screen, setScreen] = useState<"signup" | "login">("signup");
  const [accountType, setAccountType] = useState<CustomerMode | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState("market_stall");
  const [businessLocation, setBusinessLocation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError("");
    if (screen === "signup" && !accountType) return setError("Choose Retail customer or Mama Mboga / Business.");
    if (screen === "signup" && password !== confirmPassword) return setError("Your passwords do not match.");
    if (password.length < 8) return setError("Your password must have at least 8 characters.");
    setLoading(true);
    try {
      const response = screen === "signup"
        ? await api.auth.register.$post({ json: { accountType, fullName, email, phone, password, businessName, businessType, businessLocation } as any })
        : await api.auth.login.$post({ json: { email, password } });
      const result = await response.json().catch(() => ({})) as any;
      if (!response.ok) throw new Error(result.error || "Could not complete your request.");
      saveCustomerSession(result.token, result.user);
      setCustomerAccountType(result.user.accountType);
      router.replace("/(tabs)" as any);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F7FAF8" }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: "#23676A", borderRadius: 22, padding: 21, marginBottom: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "#ffffff22", alignItems: "center", justifyContent: "center" }}><Leaf color="white" size={20}/></View>
            <Text style={{ fontSize: 22, fontWeight: "bold", color: "white" }}>Beimma</Text>
          </View>
          <Text style={{ marginTop: 23, color: "#FFDA63", fontSize: 11, fontWeight: "bold", letterSpacing: 1.5 }}>FRESH FROM THE SOURCE</Text>
          <Text style={{ marginTop: 7, color: "white", fontSize: 27, fontWeight: "bold", lineHeight: 33 }}>{screen === "signup" ? "How will you shop with Beimma?" : "Welcome back."}</Text>
          <Text style={{ marginTop: 7, color: "#E7F5F2", fontSize: 13, lineHeight: 20 }}>{screen === "signup" ? "Choose your account type so we can give you the right shopping experience." : "Sign in with the account you created."}</Text>
        </View>

        {screen === "signup" && (
          <View style={{ flexDirection: "row", gap: 10, marginBottom: 18 }}>
            <TouchableOpacity onPress={() => setAccountType("retail")} style={{ flex: 1, backgroundColor: accountType === "retail" ? "#E6F2EF" : "white", borderWidth: accountType === "retail" ? 2 : 1, borderColor: accountType === "retail" ? "#38A3A5" : "#e5e7eb", borderRadius: 16, padding: 13 }}>
              <Text style={{ fontSize: 23 }}>🏡</Text>
              <Text style={{ marginTop: 7, fontSize: 14, fontWeight: "bold", color: "#17212b" }}>Retail customer</Text>
              <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16, color: "#64748b" }}>For my home and family</Text>
              <Text style={{ marginTop: 9, fontSize: 10, color: "#23676A", fontWeight: "bold" }}>{accountType === "retail" ? "SELECTED" : "CHOOSE RETAIL"}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setAccountType("mama_mboga")} style={{ flex: 1, backgroundColor: accountType === "mama_mboga" ? "#E6F2EF" : "white", borderWidth: accountType === "mama_mboga" ? 2 : 1, borderColor: accountType === "mama_mboga" ? "#38A3A5" : "#e5e7eb", borderRadius: 16, padding: 13 }}>
              <Text style={{ fontSize: 23 }}>🥬</Text>
              <Text style={{ marginTop: 7, fontSize: 14, fontWeight: "bold", color: "#17212b" }}>Mama Mboga / Business</Text>
              <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16, color: "#64748b" }}>For my shop or business</Text>
              <Text style={{ marginTop: 9, fontSize: 10, color: "#23676A", fontWeight: "bold" }}>{accountType === "mama_mboga" ? "SELECTED" : "CHOOSE BUSINESS"}</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ backgroundColor: "white", borderRadius: 18, borderWidth: 1, borderColor: "#edf1f2", padding: 17 }}>
          {screen === "signup" && <>
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#475569" }}>Full name</Text>
            <TextInput autoComplete="name" value={fullName} onChangeText={setFullName} placeholder="Your full name" style={fieldStyle}/>
          </>}
          <Text style={{ marginTop: 13, fontSize: 12, fontWeight: "600", color: "#475569" }}>Email address</Text>
          <TextInput autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} placeholder="you@example.com" style={fieldStyle}/>
          {screen === "signup" && <>
            <Text style={{ marginTop: 13, fontSize: 12, fontWeight: "600", color: "#475569" }}>Phone number</Text>
            <TextInput keyboardType="phone-pad" autoComplete="tel" value={phone} onChangeText={setPhone} placeholder="+254 7XX XXX XXX" style={fieldStyle}/>
          </>}

          {screen === "signup" && accountType === "mama_mboga" && (
            <View style={{ marginTop: 17, borderRadius: 14, borderWidth: 1, borderColor: "#B5DDDA", backgroundColor: "#F7FBF9", padding: 13 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Store color="#23676A" size={18}/><Text style={{ fontSize: 14, fontWeight: "bold", color: "#17212b" }}>Your business details</Text></View>
              <Text style={{ marginTop: 11, fontSize: 12, color: "#475569", fontWeight: "600" }}>Shop / business name</Text>
              <TextInput value={businessName} onChangeText={setBusinessName} placeholder="e.g. Wendo Fresh Veg" style={fieldStyle}/>
              <Text style={{ marginTop: 11, fontSize: 12, color: "#475569", fontWeight: "600" }}>Type of business</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 7 }}>
                {[
                  { value: "market_stall", label: "Market stall" },
                  { value: "grocery_shop", label: "Grocery / kiosk" },
                  { value: "restaurant", label: "Restaurant" },
                  { value: "retailer", label: "Produce retailer" },
                  { value: "other", label: "Other" },
                ].map(option => <TouchableOpacity key={option.value} onPress={() => setBusinessType(option.value)} style={{ borderWidth: 1, borderColor: businessType === option.value ? "#38A3A5" : "#e2e8f0", backgroundColor: businessType === option.value ? "#E6F2EF" : "white", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 }}><Text style={{ fontSize: 11, fontWeight: "600", color: "#23676A" }}>{option.label}</Text></TouchableOpacity>)}
              </View>
              <Text style={{ marginTop: 11, fontSize: 12, color: "#475569", fontWeight: "600" }}>Market / town / shop location</Text>
              <TextInput value={businessLocation} onChangeText={setBusinessLocation} placeholder="e.g. Kitengela market, Athi River" style={fieldStyle}/>
              <Text style={{ marginTop: 10, fontSize: 11, lineHeight: 16, color: "#23676A" }}>Your business account will be marked Pending review. Approved business pricing is only enabled after Beimma reviews your details.</Text>
            </View>
          )}

          <Text style={{ marginTop: 13, fontSize: 12, fontWeight: "600", color: "#475569" }}>Password</Text>
          <TextInput secureTextEntry value={password} onChangeText={setPassword} placeholder="At least 8 characters" style={fieldStyle}/>
          {screen === "signup" && <>
            <Text style={{ marginTop: 13, fontSize: 12, fontWeight: "600", color: "#475569" }}>Confirm password</Text>
            <TextInput secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Enter password again" style={fieldStyle}/>
          </>}
          {error ? <Text style={{ marginTop: 12, color: "#b91c1c", fontSize: 12, lineHeight: 18 }}>{error}</Text> : null}

          <TouchableOpacity disabled={loading || (screen === "signup" && !accountType)} onPress={submit} style={{ marginTop: 18, minHeight: 48, borderRadius: 12, backgroundColor: "#23676A", alignItems: "center", justifyContent: "center", opacity: loading || (screen === "signup" && !accountType) ? 0.5 : 1 }}>
            {loading ? <ActivityIndicator color="white"/> : <Text style={{ color: "white", fontWeight: "bold", fontSize: 14 }}>{screen === "signup" ? "Create my Beimma account" : "Sign in to Beimma"}</Text>}
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={() => { setError(""); setScreen(screen === "signup" ? "login" : "signup"); }} style={{ marginTop: 20, alignItems: "center", padding: 8 }}>
          <Text style={{ color: "#23676A", fontSize: 13, fontWeight: "600" }}>{screen === "signup" ? "Already have an account? Sign in" : "New to Beimma? Create an account"}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.replace("/(tabs)" as any)} style={{ marginTop: 5, alignItems: "center", padding: 8 }}>
          <Text style={{ color: "#94a3b8", fontSize: 12 }}>Continue browsing as a guest</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
