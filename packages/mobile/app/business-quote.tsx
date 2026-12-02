import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, getSessionId } from "../lib/api";
import { API_BASE_URL } from "../lib/api";
import { getCustomerProfile, getCustomerToken } from "../lib/customer-auth";
import { useRouter } from "expo-router";
import { Store, Truck, PackageCheck } from "lucide-react-native";

const inputStyle = {
  backgroundColor: "white", borderWidth: 1, borderColor: "#dbe3e7",
  borderRadius: 12, paddingHorizontal: 13, paddingVertical: 12,
  color: "#111827", fontSize: 14, marginTop: 6,
} as const;

export default function BusinessQuoteScreen() {
  const sessionId = getSessionId();
  const customer = getCustomerProfile();
  const router = useRouter();
  const [businessName,setBusinessName] = useState(customer?.businessName || "");
  const [contactName,setContactName] = useState(customer?.fullName || "");
  const [phone,setPhone] = useState(customer?.phone || "");
  const [location,setLocation] = useState(customer?.businessLocation || "");
  const [fulfilment,setFulfilment] = useState<"delivery"|"pickup">("delivery");
  const [notes,setNotes] = useState("");
  const [success,setSuccess] = useState<any>(null);

  const cart = useQuery({
    queryKey:["cart",sessionId],
    queryFn:async()=> (await api.cart[":sessionId"].$get({param:{sessionId}})).json(),
  });
  const items = cart.data?.items ?? [];
  const request = useMutation({
    mutationFn:async()=>{
      const token = getCustomerToken();
      if (!token) throw new Error("Sign in with your Mama Mboga or business account before requesting bulk pricing.");
      const response = await fetch(`${API_BASE_URL}/api/business/quote-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          businessName,contactName,phone,location,fulfilment,notes,
          items:items.map((item:any)=>({productId:item.productId ?? item.product?.id,quantity:Number(item.quantity)})),
        }),
      });
      const payload = await response.json();
      if(!response.ok) throw new Error(payload.error || "Could not send the request.");
      return payload;
    },
    onSuccess:(data:any)=>setSuccess(data),
  });

  if (!customer || customer.accountType !== "mama_mboga" || !getCustomerToken()) {
    return <SafeAreaView style={{flex:1,backgroundColor:"#f8fafc",justifyContent:"center",padding:22}}>
      <View style={{backgroundColor:"white",borderRadius:22,padding:24,alignItems:"center"}}>
        <Text style={{fontSize:34}}>🥬</Text>
        <Text style={{marginTop:12,fontSize:21,fontWeight:"bold",color:"#111827",textAlign:"center"}}>Business account required</Text>
        <Text style={{marginTop:8,fontSize:13,lineHeight:20,color:"#6b7280",textAlign:"center"}}>Sign in with a Mama Mboga or business account to request bulk pricing. Your business details will be taken from your registered account.</Text>
        <TouchableOpacity onPress={()=>router.push("/auth" as any)} style={{marginTop:18,backgroundColor:"#23676A",borderRadius:12,paddingVertical:13,paddingHorizontal:24}}><Text style={{color:"white",fontWeight:"bold"}}>Sign in / Create account</Text></TouchableOpacity>
      </View>
    </SafeAreaView>;
  }

  if(success?.request) return <SafeAreaView style={{flex:1,backgroundColor:"#f8fafc",justifyContent:"center",padding:22}}>
    <View style={{backgroundColor:"white",borderRadius:24,padding:24,alignItems:"center"}}>
      <View style={{width:64,height:64,borderRadius:32,backgroundColor:"#E6F2EF",alignItems:"center",justifyContent:"center"}}><PackageCheck color="#23676A" size={30}/></View>
      <Text style={{marginTop:16,fontSize:22,fontWeight:"bold",color:"#111827",textAlign:"center"}}>Request received</Text>
      <Text style={{marginTop:8,fontSize:14,color:"#6b7280",textAlign:"center",lineHeight:21}}>{success.message}</Text>
      <View style={{marginTop:18,backgroundColor:"#F5F5DC",borderRadius:14,padding:16,width:"100%",alignItems:"center"}}>
        <Text style={{fontSize:11,color:"#6b7280"}}>YOUR REFERENCE</Text>
        <Text style={{marginTop:4,fontSize:17,fontWeight:"bold",color:"#23676A"}}>{success.request.reference}</Text>
      </View>
      <Text style={{marginTop:14,fontSize:12,color:"#6b7280",textAlign:"center",lineHeight:18}}>This is a quotation request, not a confirmed order. Stock is not reserved and bulk pricing is not locked in.</Text>
      <TouchableOpacity onPress={()=>router.replace("/(tabs)" as any)} style={{marginTop:20,backgroundColor:"#23676A",borderRadius:12,paddingVertical:14,paddingHorizontal:28}}><Text style={{color:"white",fontWeight:"bold"}}>Back to Beimma</Text></TouchableOpacity>
    </View>
  </SafeAreaView>;

  return <SafeAreaView style={{flex:1,backgroundColor:"#f8fafc"}}>
    <ScrollView contentContainerStyle={{padding:18,paddingBottom:42}} keyboardShouldPersistTaps="handled">
      <Text style={{fontSize:12,fontWeight:"bold",letterSpacing:1.3,color:"#38A3A5"}}>BUSINESS SUPPLY · MAMA MBOGA</Text>
      <Text style={{marginTop:7,fontSize:26,fontWeight:"bold",color:"#111827"}}>Request bulk pricing</Text>
      <Text style={{marginTop:7,fontSize:14,lineHeight:21,color:"#6b7280"}}>Send us your shop restock list. Beimma will follow up to confirm availability, volume pricing and fulfilment.</Text>

      <View style={{marginTop:20,backgroundColor:"white",padding:16,borderRadius:18}}>
        <Text style={{fontSize:16,fontWeight:"bold",color:"#111827",marginBottom:12}}>Your shop details</Text>
        <Text style={{fontSize:12,fontWeight:"600",color:"#4b5563"}}>Shop / business name</Text>
        <TextInput value={businessName} onChangeText={setBusinessName} placeholder="e.g. Wendo Fresh Veg" style={inputStyle}/>
        <Text style={{marginTop:13,fontSize:12,fontWeight:"600",color:"#4b5563"}}>Your name</Text>
        <TextInput value={contactName} onChangeText={setContactName} placeholder="Contact person" style={inputStyle}/>
        <Text style={{marginTop:13,fontSize:12,fontWeight:"600",color:"#4b5563"}}>Phone number</Text>
        <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+254 7XX XXX XXX" style={inputStyle}/>
        <Text style={{marginTop:13,fontSize:12,fontWeight:"600",color:"#4b5563"}}>Market / town / delivery area</Text>
        <TextInput value={location} onChangeText={setLocation} placeholder="e.g. Kitengela or Athi River market" style={inputStyle}/>
        <Text style={{marginTop:16,fontSize:12,fontWeight:"600",color:"#4b5563"}}>Fulfilment preference</Text>
        <View style={{flexDirection:"row",gap:9,marginTop:7}}>
          <TouchableOpacity onPress={()=>setFulfilment("delivery")} style={{flex:1,padding:13,borderRadius:12,borderWidth:1,borderColor:fulfilment==="delivery"?"#38A3A5":"#e5e7eb",backgroundColor:fulfilment==="delivery"?"#E6F2EF":"white",alignItems:"center"}}>
            <Truck color="#23676A" size={18}/><Text style={{marginTop:5,fontSize:12,fontWeight:"600",color:"#23676A"}}>Delivery</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={()=>setFulfilment("pickup")} style={{flex:1,padding:13,borderRadius:12,borderWidth:1,borderColor:fulfilment==="pickup"?"#38A3A5":"#e5e7eb",backgroundColor:fulfilment==="pickup"?"#E6F2EF":"white",alignItems:"center"}}>
            <Store color="#23676A" size={18}/><Text style={{marginTop:5,fontSize:12,fontWeight:"600",color:"#23676A"}}>Collection</Text>
          </TouchableOpacity>
        </View>
        <Text style={{marginTop:14,fontSize:12,fontWeight:"600",color:"#4b5563"}}>Additional notes</Text>
        <TextInput value={notes} onChangeText={setNotes} multiline numberOfLines={3} placeholder="Preferred time, pack sizes or instructions" style={[inputStyle,{minHeight:78,textAlignVertical:"top"}]}/>
      </View>

      <View style={{marginTop:16,backgroundColor:"white",padding:16,borderRadius:18}}>
        <Text style={{fontSize:16,fontWeight:"bold",color:"#111827"}}>Restock list ({items.length})</Text>
        {cart.isLoading?<ActivityIndicator color="#38A3A5" style={{marginTop:14}}/>:items.length===0?<Text style={{marginTop:10,fontSize:13,color:"#6b7280"}}>Your cart is empty. Add produce before requesting a bulk quote.</Text>:items.map((item:any)=><View key={item.id} style={{flexDirection:"row",justifyContent:"space-between",paddingVertical:10,borderBottomWidth:1,borderBottomColor:"#f1f5f9"}}><View style={{flex:1,paddingRight:10}}><Text style={{fontSize:13,fontWeight:"600",color:"#111827"}}>{item.product?.name}</Text><Text style={{marginTop:2,fontSize:11,color:"#6b7280"}}>{item.quantity} {item.product?.unit}</Text></View><Text style={{fontSize:12,fontWeight:"600",color:"#4b5563"}}>KES {((item.product?.price||0)*item.quantity).toFixed(0)}</Text></View>)}
      </View>

      {request.isError && <Text style={{marginTop:12,color:"#b91c1c",fontSize:13}}>{(request.error as Error).message}</Text>}
      <TouchableOpacity disabled={request.isPending||items.length===0||cart.isLoading} onPress={()=>request.mutate()} style={{marginTop:18,backgroundColor:"#23676A",borderRadius:14,padding:16,alignItems:"center",opacity:request.isPending||items.length===0?0.45:1}}>
        <Text style={{color:"white",fontSize:15,fontWeight:"bold"}}>{request.isPending?"Sending request…":"Send bulk quote request"}</Text>
      </TouchableOpacity>
      <Text style={{marginTop:10,fontSize:11,color:"#6b7280",lineHeight:16,textAlign:"center"}}>Catalogue prices are indicative only for this enquiry. A quote request does not confirm stock, price or delivery time.</Text>
    </ScrollView>
  </SafeAreaView>;
}
