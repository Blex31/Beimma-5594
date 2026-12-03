import { useEffect, useMemo, useState } from "react";
import { Alert, ActivityIndicator, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, Moon, ShoppingBasket, Sun, Users, X } from "lucide-react-native";
import { useRouter } from "expo-router";
import { api, getSessionId } from "../lib/api";
import { getCustomerProfile, getCustomerToken } from "../lib/customer-auth";

const DAYS = [
  { id: "monday", label: "Monday" }, { id: "tuesday", label: "Tuesday" },
  { id: "wednesday", label: "Wednesday" }, { id: "thursday", label: "Thursday" },
  { id: "friday", label: "Friday" }, { id: "saturday", label: "Saturday" },
  { id: "sunday", label: "Sunday" },
];
const emptyPlan = () => Object.fromEntries(DAYS.map(day => [day.id, { lunch: "", dinner: "" }]));
const card = { backgroundColor: "white", borderRadius: 16, padding: 15, marginBottom: 12, borderWidth: 1, borderColor: "#edf1ef" } as const;
const button = { backgroundColor: "#23676A", borderRadius: 12, paddingVertical: 13, paddingHorizontal: 16, alignItems: "center" as const };
const textStyle = { color: "#111827", fontSize: 13 } as const;

function mondayOfThisWeek() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function MealPlannerScreen() {
  const customer = getCustomerProfile();
  const router = useRouter();
  const queryClient = useQueryClient();
  const weekStart = useMemo(mondayOfThisWeek, []);
  const [servings, setServings] = useState("4");
  const [plan, setPlan] = useState<Record<string, { lunch: string; dinner: string }>>(emptyPlan);
  const [editing, setEditing] = useState<{ day: string; slot: "lunch" | "dinner" } | null>(null);
  const [showGroceries, setShowGroceries] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState("");

  const recipesQuery = useQuery({
    queryKey: ["meal-planner-recipes"],
    queryFn: async () => (await api["meal-planner"].recipes.$get()).json() as any,
  });
  const planQuery = useQuery({
    queryKey: ["mobile-meal-plan", weekStart],
    queryFn: async () => (await api["meal-planner"]["my-plan"].$get({ query: { weekStart } })).json() as any,
    enabled: !!customer && !!getCustomerToken(),
  });
  useEffect(() => {
    const saved = planQuery.data?.plan;
    if (saved?.plan) {
      setPlan(saved.plan);
      setServings(String(saved.servings || 4));
      setShowGroceries(false);
    } else {
      setPlan(emptyPlan());
      setServings("4");
    }
  }, [planQuery.data]);

  const recipes = recipesQuery.data?.recipes || [];
  const mealCount = DAYS.reduce((total, day) => total + (plan[day.id]?.lunch ? 1 : 0) + (plan[day.id]?.dinner ? 1 : 0), 0);
  const groceriesQuery = useQuery({
    queryKey: ["mobile-meal-plan-groceries", weekStart],
    queryFn: async () => (await api["meal-planner"]["my-plan"].groceries.$get({ query: { weekStart } })).json() as any,
    enabled: showGroceries && !!planQuery.data?.plan,
  });

  const savePlan = useMutation({
    mutationFn: async () => {
      const response = await api["meal-planner"]["my-plan"].$put({
        json: { weekStart, servings: Number(servings), plan } as any,
      });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Could not save your meal plan.");
      }
      return response.json();
    },
    onSuccess: async () => {
      setNotice("Your weekly meal plan has been saved.");
      setShowGroceries(true);
      await queryClient.invalidateQueries({ queryKey: ["mobile-meal-plan", weekStart] });
      await queryClient.invalidateQueries({ queryKey: ["mobile-meal-plan-groceries", weekStart] });
    },
    onError: error => Alert.alert("Meal plan", (error as Error).message),
  });

  const addToCart = useMutation({
    mutationFn: async () => {
      const items = ((groceriesQuery.data as any)?.items || []).flatMap((item: any) => {
        const options = [...(item.products || []), ...(item.substitutions || [])]
          .filter((candidate: any) => Number.isFinite(candidate.orderQuantity) && candidate.orderQuantity > 0)
          .filter((candidate: any, index: number, all: any[]) =>
            all.findIndex((other: any) => (other.id ?? other.productId) === (candidate.id ?? candidate.productId)) === index
          );
        const selectedId = selectedProducts[item.ingredientId];
        const selected = options.find((candidate: any) => (candidate.id ?? candidate.productId) === selectedId)
          || options.find((candidate: any) => candidate.canFulfil);
        const productId = selected?.id ?? selected?.productId;
        return selected && productId && selected.canFulfil
          ? [{ productId, quantity: selected.orderQuantity }]
          : [];
      });
      if (!items.length) throw new Error("There are no fully available matching products to add yet.");
      const response = await api["meal-planner"]["my-plan"]["add-to-cart"].$post({
        json: { sessionId: getSessionId(), items } as any,
      });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Some groceries could not be added.");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      Alert.alert("Basket updated", "Available groceries from your meal plan have been added to your cart.");
    },
    onError: error => Alert.alert("Could not add groceries", (error as Error).message),
  });

  const setMeal = (value: string) => {
    if (!editing) return;
    setPlan(old => ({ ...old, [editing.day]: { ...old[editing.day], [editing.slot]: value } }));
    setEditing(null);
    setShowGroceries(false);
    setNotice("");
  };

  if (!customer || !getCustomerToken()) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: "#F7FAF8", justifyContent: "center", padding: 22 }}>
      <View style={[card, { alignItems: "center", padding: 24 }]}>
        <CalendarDays size={38} color="#38A3A5"/>
        <Text style={{ marginTop: 12, fontSize: 20, fontWeight: "bold", color: "#111827" }}>Plan your family's week</Text>
        <Text style={{ marginTop: 8, fontSize: 13, color: "#64748b", textAlign: "center", lineHeight: 20 }}>Sign in to save your lunches and dinners, calculate ingredients and create your grocery basket.</Text>
        <TouchableOpacity onPress={() => router.push("/auth" as any)} style={[button, { marginTop: 18, width: "100%" }]}><Text style={{ color: "white", fontWeight: "bold" }}>Sign in to continue</Text></TouchableOpacity>
      </View>
    </SafeAreaView>;
  }

  return <SafeAreaView style={{ flex: 1, backgroundColor: "#F7FAF8" }}>
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
      <View style={{ backgroundColor: "#23676A", borderRadius: 22, padding: 20, marginBottom: 15 }}>
        <Text style={{ color: "#FFDA63", fontSize: 10, fontWeight: "bold", letterSpacing: 1.6 }}>BEIMMA · HOUSEHOLD PLANNING</Text>
        <Text style={{ marginTop: 7, color: "white", fontSize: 25, fontWeight: "bold" }}>What's cooking this week?</Text>
        <Text style={{ marginTop: 7, color: "#e3f4ef", fontSize: 12, lineHeight: 19 }}>Plan local Kenyan lunches and dinners. Beimma combines the ingredients and checks what is available in the grocery catalogue.</Text>
      </View>

      <View style={{ flexDirection: "row", gap: 9, marginBottom: 14 }}>
        <View style={[card, { flex: 1, marginBottom: 0 }]}><CalendarDays size={17} color="#38A3A5"/><Text style={{ marginTop: 8, fontSize: 22, fontWeight: "bold", color: "#111827" }}>{mealCount}/14</Text><Text style={{ fontSize: 10, color: "#64748b" }}>Meals planned</Text></View>
        <View style={[card, { flex: 1, marginBottom: 0 }]}><Users size={17} color="#38A3A5"/><Text style={{ marginTop: 8, fontSize: 22, fontWeight: "bold", color: "#111827" }}>{servings}</Text><Text style={{ fontSize: 10, color: "#64748b" }}>People eating</Text></View>
      </View>

      <View style={card}>
        <Text style={{ fontWeight: "bold", color: "#111827" }}>Household size</Text>
        <Text style={{ marginTop: 4, fontSize: 11, color: "#64748b" }}>Ingredient quantities scale with the number of servings.</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 }}>
          <TouchableOpacity onPress={() => {setServings(String(Math.max(1, Number(servings || 1)-1)));setShowGroceries(false);}} style={{ width: 42, height: 42, borderRadius: 12, borderWidth: 1, borderColor: "#dbe3e7", alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 22, color: "#23676A" }}>−</Text></TouchableOpacity>
          <TextInput keyboardType="number-pad" value={servings} onChangeText={v=>{setServings(v.replace(/[^0-9]/g,"").slice(0,2));setShowGroceries(false);}} style={{ flex: 1, textAlign: "center", borderWidth: 1, borderColor: "#dbe3e7", borderRadius: 12, padding: 11, fontSize: 18, fontWeight: "bold", color: "#111827" }}/>
          <TouchableOpacity onPress={() => {setServings(String(Math.min(30, Number(servings || 1)+1)));setShowGroceries(false);}} style={{ width: 42, height: 42, borderRadius: 12, borderWidth: 1, borderColor: "#dbe3e7", alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 22, color: "#23676A" }}>+</Text></TouchableOpacity>
        </View>
      </View>

      <Text style={{ marginBottom: 8, fontSize: 17, fontWeight: "bold", color: "#111827" }}>Seven-day meal calendar</Text>
      {recipesQuery.isLoading ? <ActivityIndicator color="#38A3A5" style={{ marginVertical: 20 }}/> : DAYS.map(day => <View key={day.id} style={card}>
        <Text style={{ marginBottom: 10, fontWeight: "bold", color: "#111827" }}>{day.label}</Text>
        {(["lunch", "dinner"] as const).map(slot => {
          const name = recipes.find((recipe: any) => recipe.id === plan[day.id]?.[slot])?.name;
          return <TouchableOpacity key={slot} onPress={() => setEditing({ day: day.id, slot })} style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: "#e3ebe7", backgroundColor: "#fbfdfb" }}>
            {slot === "lunch" ? <Sun size={17} color="#d97706"/> : <Moon size={17} color="#6366f1"/>}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase" }}>{slot}</Text>
              <Text style={{ marginTop: 2, fontSize: 12, fontWeight: "600", color: name ? "#111827" : "#94a3b8" }}>{name || "Skip this meal"}</Text>
            </View>
            <Text style={{ color: "#23676A", fontSize: 11, fontWeight: "bold" }}>Change</Text>
          </TouchableOpacity>;
        })}
      </View>)}

      <TouchableOpacity disabled={mealCount === 0 || savePlan.isPending || Number(servings) < 1 || Number(servings) > 30} onPress={() => savePlan.mutate()} style={[button, { opacity: mealCount === 0 || savePlan.isPending ? 0.5 : 1 }]}>
        {savePlan.isPending ? <ActivityIndicator color="white"/> : <Text style={{ color: "white", fontWeight: "bold" }}>Save plan & calculate groceries</Text>}
      </TouchableOpacity>
      {!!notice && <Text style={{ marginTop: 12, color: "#23676A", fontSize: 12, textAlign: "center" }}>{notice}</Text>}

      {showGroceries && <View style={{ marginTop: 18 }}>
        <Text style={{ marginBottom: 8, fontSize: 18, fontWeight: "bold", color: "#111827" }}>Your weekly grocery list</Text>
        {(groceriesQuery.data as any)?.items?.map((item: any) => {
          const options = [...(item.products || []), ...(item.substitutions || [])]
            .filter((candidate: any) => Number.isFinite(candidate.orderQuantity) && candidate.orderQuantity > 0)
            .filter((candidate: any, index: number, all: any[]) =>
              all.findIndex((other: any) => (other.id ?? other.productId) === (candidate.id ?? candidate.productId)) === index
            );
          const defaultOption = options.find((candidate: any) => candidate.canFulfil);
          const selectedId = selectedProducts[item.ingredientId] ?? (defaultOption?.id ?? defaultOption?.productId ?? 0);
          return <View key={item.ingredientId} style={[card, { marginBottom: 8 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "bold", color: "#111827" }}>{item.name}</Text>
                <Text style={{ marginTop: 3, fontSize: 10, color: "#64748b" }}>Used in {item.usedInMeals} meals</Text>
                <Text style={{ marginTop: 5, fontSize: 10, color: item.availability === "in_stock" ? "#047857" : "#b45309" }}>{String(item.availability).replaceAll("_"," ")}</Text>
              </View>
              <Text style={{ fontWeight: "bold", color: "#23676A" }}>{item.quantity} {item.unit}</Text>
            </View>
            {options.length > 0 ? <View style={{ marginTop: 10 }}>
              <Text style={{ marginBottom: 6, fontSize: 10, color: "#64748b", fontWeight: "600" }}>Choose a product or same-unit substitute</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                {options.map((candidate: any) => {
                  const id = candidate.id ?? candidate.productId;
                  const enough = candidate.canFulfil;
                  const active = selectedId === id;
                  return <TouchableOpacity key={id} disabled={!enough} onPress={() => setSelectedProducts(old => ({ ...old, [item.ingredientId]: id }))} style={{ maxWidth: "100%", paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: active ? "#23676A" : "#dbe3e7", backgroundColor: active ? "#E6F2EF" : "white", opacity: enough ? 1 : 0.4 }}>
                    <Text style={{ color: "#1f2937", fontSize: 10, fontWeight: "600" }}>{candidate.name}</Text>
                    <Text style={{ marginTop: 2, color: "#64748b", fontSize: 9 }}>{candidate.stock} {candidate.unit} · need {candidate.orderQuantity} · KES {Number(candidate.price || 0).toFixed(0)}</Text>
                  </TouchableOpacity>;
                })}
              </View>
              {!defaultOption && !selectedProducts[item.ingredientId] && <Text style={{ marginTop: 6, color: "#b45309", fontSize: 10 }}>No matching option currently has enough stock.</Text>}
            </View> : <Text style={{ marginTop: 8, color: "#b45309", fontSize: 10 }}>No matching catalogue product with the required unit is available.</Text>}
          </View>;
        })}
        <TouchableOpacity disabled={addToCart.isPending || !(groceriesQuery.data as any)?.items?.length} onPress={() => addToCart.mutate()} style={[button, { marginTop: 5 }]}>
          {addToCart.isPending ? <ActivityIndicator color="white"/> : <Text style={{ color: "white", fontWeight: "bold" }}>Add available groceries to cart</Text>}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push("/(tabs)/cart" as any)} style={{ marginTop: 12, alignItems: "center" }}><Text style={{ color: "#23676A", fontWeight: "bold", fontSize: 12 }}>Review shopping cart</Text></TouchableOpacity>
        <Text style={{ marginTop: 9, fontSize: 10, color: "#64748b", lineHeight: 15 }}>Recipe quantities are estimates. Product availability and prices are checked against Beimma's catalogue.</Text>
      </View>}
    </ScrollView>

    <Modal visible={!!editing} animationType="slide" transparent onRequestClose={() => setEditing(null)}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.35)" }}>
        <View style={{ maxHeight: "75%", backgroundColor: "#F7FAF8", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <View><Text style={{ fontSize: 18, fontWeight: "bold", color: "#111827" }}>Choose a meal</Text><Text style={{ fontSize: 11, color: "#64748b" }}>{editing ? DAYS.find(day=>day.id===editing.day)?.label + " · " + editing.slot : ""}</Text></View>
            <TouchableOpacity onPress={() => setEditing(null)}><X color="#64748b"/></TouchableOpacity>
          </View>
          <ScrollView>
            <TouchableOpacity onPress={() => setMeal("")} style={[card, { marginBottom: 8 }]}><Text style={{ color: "#64748b", fontSize: 13 }}>Skip this meal</Text></TouchableOpacity>
            {recipes.map((recipe: any) => <TouchableOpacity key={recipe.id} onPress={() => setMeal(recipe.id)} style={[card, { marginBottom: 8 }]}><Text style={{ color: "#111827", fontSize: 13, fontWeight: "600" }}>{recipe.name}</Text><Text style={{ marginTop: 3, fontSize: 10, color: "#64748b" }}>{recipe.category} · {recipe.ingredients.length} ingredients</Text></TouchableOpacity>)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}
