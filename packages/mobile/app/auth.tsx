import { useEffect, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { Leaf, Store } from "lucide-react-native";
import { api } from "../lib/api";
import { getCustomerToken, saveCustomerSession } from "../lib/customer-auth";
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
  const [businessType, setBusinessType] = useState("market_trader");
  const [legalForm, setLegalForm] = useState("sole_proprietor");
  const [identifierType, setIdentifierType] = useState("");
  const [identifierValue, setIdentifierValue] = useState("");
  const [businessLocation, setBusinessLocation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (getCustomerToken()) router.replace("/(tabs)" as any);
  }, [router]);

  async function submit() {
    setError("");
    if (screen === "signup" && !accountType) return setError("Choose Individual / Household or Business / Organisation.");
    if (screen === "signup" && password !== confirmPassword) return setError("Your passwords do not match.");
    if (password.length < 8) return setError("Your password must have at least 8 characters.");
    setLoading(true);
    try {
      const response = screen === "signup"
        ? await api.auth.register.$post({ json: {
            accountType, fullName, email, phone, password, businessName,
            businessType, organisationType: businessType, legalForm,
            identifierType, identifierValue, businessLocation,
          } as any })
        : await api.auth.login.$post({ json: { email, password } });
      const result = await response.json().catch(() => ({})) as any;
      if (!response.ok) throw new Error(result.error || "Could not complete your request.");
      const profile = { ...result.user, accountType: result.user.accountType === "organisation" ? "mama_mboga" : "retail" };
      saveCustomerSession(result.token, profile);
      setCustomerAccountType(profile.accountType);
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
              <Text style={{ marginTop: 7, fontSize: 14, fontWeight: "bold", color: "#17212b" }}>Individual / Household</Text>
              <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16, color: "#64748b" }}>For my home and family</Text>
              <Text style={{ marginTop: 9, fontSize: 10, color: "#23676A", fontWeight: "bold" }}>{accountType === "retail" ? "SELECTED" : "CHOOSE RETAIL"}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setAccountType("mama_mboga")} style={{ flex: 1, backgroundColor: accountType === "mama_mboga" ? "#E6F2EF" : "white", borderWidth: accountType === "mama_mboga" ? 2 : 1, borderColor: accountType === "mama_mboga" ? "#38A3A5" : "#e5e7eb", borderRadius: 16, padding: 13 }}>
              <Text style={{ fontSize: 23 }}>🥬</Text>
              <Text style={{ marginTop: 7, fontSize: 14, fontWeight: "bold", color: "#17212b" }}>Business / Organisation</Text>
              <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16, color: "#64748b" }}>For my organisation or institution</Text>
              <Text style={{ marginTop: 9, fontSize: 10, color: "#23676A", fontWeight: "bold" }}>{accountType === "mama_mboga" ? "SELECTED" : "CHOOSE ORGANISATION"}</Text>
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
              <Text style={{ fontSize: 14, fontWeight: "bold", color: "#17212b" }}>Organisation details</Text>
              <Text style={{ marginTop: 4, fontSize: 11, lineHeight: 16, color: "#64748b" }}>For traders, shops, hotels, restaurants, schools, hospitals and other institutions.</Text>
              <Text style={{ marginTop: 12, fontSize: 12, fontWeight: "600", color: "#475569" }}>Organisation / trading name</Text>
              <TextInput value={businessName} onChangeText={setBusinessName} placeholder="e.g. Acacia Hotel or Wendo Fresh Veg" style={fieldStyle}/>
              <Text style={{ marginTop: 12, fontSize: 12, fontWeight: "600", color: "#475569" }}>Organisation category</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 7 }}>
                {[
                  ["market_trader","Market trader"],["grocery_shop","Grocery shop"],["retail_shop","Retail shop"],
                  ["hotel","Hotel / lodge"],["restaurant","Restaurant / café"],["school","School / college"],
                  ["hospital","Hospital"],["caterer","Caterer"],["ngo_office","NGO / office"],["other","Other"],
                ].map(([value,label])=><TouchableOpacity key={value} onPress={()=>setBusinessType(value)} style={{ borderWidth: 1, borderColor: businessType===value?"#23676A":"#dbe3e7", backgroundColor:businessType===value?"#E6F2EF":"white", paddingHorizontal:10, paddingVertical:8, borderRadius:10 }}><Text style={{fontSize:11,color:"#334155"}}>{label}</Text></TouchableOpacity>)}
              </View>
              <Text style={{ marginTop: 12, fontSize: 12, fontWeight: "600", color: "#475569" }}>Legal form</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 7 }}>
                {[
                  ["sole_proprietor","Sole proprietor"],["registered_business_name","Registered business"],
                  ["partnership","Partnership"],["limited_company","Limited company"],["institution","Institution"],["informal","Informal / unregistered"],
                ].map(([value,label])=><TouchableOpacity key={value} onPress={()=>setLegalForm(value)} style={{ borderWidth: 1, borderColor: legalForm===value?"#23676A":"#dbe3e7", backgroundColor:legalForm===value?"#E6F2EF":"white", paddingHorizontal:10, paddingVertical:8, borderRadius:10 }}><Text style={{fontSize:11,color:"#334155"}}>{label}</Text></TouchableOpacity>)}
              </View>
              <Text style={{ marginTop: 12, fontSize: 12, fontWeight: "600", color: "#475569" }}>County / town / operating area</Text>
              <TextInput value={businessLocation} onChangeText={setBusinessLocation} placeholder="e.g. Kitengela, Kajiado County" style={fieldStyle}/>
              <Text style={{ marginTop: 12, fontSize: 12, fontWeight: "600", color: "#475569" }}>Identifier type (optional)</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 7 }}>
                {[
                  ["","Manual review"],["brs_business_name","BRS business name"],["brs_company","BRS company number"],
                  ["kra_pin","KRA PIN"],["tra_licence","TRA licence"],["institutional_registration","Institution licence"],
                  ["county_permit","County permit"],["other","Other"],
                ].map(([value,label])=><TouchableOpacity key={value || "manual"} onPress={()=>setIdentifierType(value)} style={{ borderWidth: 1, borderColor: identifierType===value?"#23676A":"#dbe3e7", backgroundColor:identifierType===value?"#E6F2EF":"white", paddingHorizontal:10, paddingVertical:8, borderRadius:10 }}><Text style={{fontSize:11,color:"#334155"}}>{label}</Text></TouchableOpacity>)}
              </View>
              <TextInput value={identifierValue} onChangeText={setIdentifierValue} placeholder="Identifier number (if available)" style={fieldStyle}/>
              <Text style={{ marginTop: 8, fontSize: 11, lineHeight: 16, color: "#23676A" }}>Beimma issues a Business ID. Informal traders can request manual verification. Wholesale prices require approval.</Text>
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
