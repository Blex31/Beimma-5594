import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { CalendarDays, ChefHat, ShoppingBasket, Sparkles, Clock, X } from "lucide-react-native";
import { api, getSessionId } from "../lib/api";
import { getCustomerProfile } from "../lib/customer-auth";

type Tab = "basket" | "list" | "week";
const card = { backgroundColor: "white", borderRadius: 16, padding: 15, marginBottom: 12, borderWidth: 1, borderColor: "#e2ebe7" } as const;
const button = { backgroundColor: "#23676A", borderRadius: 12, paddingVertical: 13, paddingHorizontal: 15, alignItems: "center" as const };
const inputStyle = { borderWidth: 1, borderColor: "#dbe3e7", borderRadius: 11, backgroundColor: "white", paddingHorizontal: 12, paddingVertical: 11, color: "#111827", fontSize: 13 } as const;
const DAYS = [
  { id: "monday", label: "Monday" }, { id: "tuesday", label: "Tuesday" }, { id: "wednesday", label: "Wednesday" },
  { id: "thursday", label: "Thursday" }, { id: "friday", label: "Friday" }, { id: "saturday", label: "Saturday" }, { id: "sunday", label: "Sunday" },
];
const emptyPlan = () => Object.fromEntries(DAYS.map((day) => [day.id, { lunch: "", dinner: "" }]));

function mondayOfThisWeek() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function AiKitchenScreen() {
  const customer = getCustomerProfile();
  const router = useRouter();
  const queryClient = useQueryClient();
  const sessionId = getSessionId();
  const [tab, setTab] = useState<Tab>("basket");
  const [preferences, setPreferences] = useState("Affordable Kenyan home meals with vegetables, legumes and proteins");
  const [dietary, setDietary] = useState("");
  const [allergies, setAllergies] = useState("");
  const [pantry, setPantry] = useState("");
  const [days, setDays] = useState("7");
  const [servings, setServings] = useState("4");
  const [budget, setBudget] = useState("");
  const [selectedProducts, setSelectedProducts] = useState<Record<string, number>>({});
  const [selectedRecipeProducts, setSelectedRecipeProducts] = useState<Record<string, number>>({});
  const [suggestedPlan, setSuggestedPlan] = useState<Record<string, { lunch: string | null; dinner: string | null }> | null>(null);
  const [weekNotes, setWeekNotes] = useState("");
  const [editing, setEditing] = useState<{ day: string; slot: "lunch" | "dinner" } | null>(null);
  const [notice, setNotice] = useState("");

  const cartQuery = useQuery({
    queryKey: ["cart", sessionId],
    queryFn: async () => (await api.cart[":sessionId"].$get({ param: { sessionId } })).json() as any,
  });
  const recipesQuery = useQuery({
    queryKey: ["meal-planner-recipes"],
    queryFn: async () => (await api["meal-planner"].recipes.$get()).json() as any,
  });
  const cartItems = useMemo(() => (cartQuery.data?.items || []).flatMap((item: any) =>
    item.product?.id ? [{ productId: Number(item.product.id), quantity: Number(item.quantity) }] : []
  ), [cartQuery.data]);
  const recipes = recipesQuery.data?.recipes || [];

  const recipesMutation = useMutation({
    mutationFn: async () => {
      const response = await api["ai-cooking"]["recipes-for-cart"].$post({ json: { cartItems, dietaryRestrictions: dietary || undefined, allergies: allergies || undefined } });
      const result = await response.json() as any;
      if (!response.ok) throw new Error(result.error || "Could not suggest recipes.");
      return result;
    },
    onError: (error) => setNotice((error as Error).message),
    onSuccess: () => setNotice("Recipe ideas are ready. Check which ingredients are already in your basket."),
  });
  const shoppingMutation = useMutation({
    mutationFn: async () => {
      const response = await api["ai-cooking"]["smart-shopping-list"].$post({
        json: {
          mealPreferences: preferences, dietaryRestrictions: dietary || undefined, allergies: allergies || undefined,
          durationInDays: Number(days), numberOfServings: Number(servings),
          budgetKes: budget ? Number(budget) : undefined,
          pantryItems: pantry.split(",").map((value) => value.trim()).filter(Boolean).slice(0, 40),
        },
      });
      const result = await response.json() as any;
      if (!response.ok) throw new Error(result.error || "Could not create your grocery list.");
      return result;
    },
    onError: (error) => setNotice((error as Error).message),
    onSuccess: (data) => {
      setSelectedProducts(Object.fromEntries((data.shoppingList || []).map((item: any, index: number) => [
        String(index), item.products?.find((product: any) => product.canFulfil)?.productId || 0,
      ])));
      setNotice("Review the suggested quantities and product matches below.");
    },
  });
  const weekMutation = useMutation({
    mutationFn: async () => {
      const response = await api["ai-cooking"]["suggest-week"].$post({
        json: {
          mealPreferences: preferences, dietaryRestrictions: dietary || undefined, allergies: allergies || undefined,
          durationInDays: 7, numberOfServings: Number(servings), budgetKes: budget ? Number(budget) : undefined,
          pantryItems: pantry.split(",").map((value) => value.trim()).filter(Boolean).slice(0, 40),
        },
      });
      const result = await response.json() as any;
      if (!response.ok) throw new Error(result.error || "Could not suggest your week.");
      return result;
    },
    onError: (error) => setNotice((error as Error).message),
    onSuccess: (data) => {
      setSuggestedPlan(data.plan);
      setWeekNotes(data.notes || "");
      setNotice("Edit any meal below. The plan is not saved until you tap Save this week.");
    },
  });

  const addItems = async (items: Array<{ productId: number; quantity: number }>) => {
    const quantities = new Map<number, number>();
    items.forEach((item) => quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity));
    const payload = Array.from(quantities.entries()).map(([productId, quantity]) => ({ productId, quantity }));
    if (!payload.length) throw new Error("There are no in-stock catalogue items selected.");
    const response = await api["meal-planner"]["my-plan"]["add-to-cart"].$post({
      json: { sessionId, items: payload } as any,
    });
    const result = await response.json() as any;
    if (!response.ok) throw new Error(result.error || "Some products could not be added. Refresh and try again.");
    await queryClient.invalidateQueries({ queryKey: ["cart", sessionId] });
    return payload.length;
  };

  const selectedShoppingItems = (shoppingMutation.data?.shoppingList || []).flatMap((item: any, index: number) => {
    const productId = selectedProducts[String(index)];
    const product = (item.products || []).find((choice: any) => choice.productId === productId && choice.canFulfil);
    return product ? [{ productId: product.productId, quantity: product.orderQuantity }] : [];
  });

  const saveWeek = useMutation({
    mutationFn: async () => {
      if (!suggestedPlan) throw new Error("Suggest a week first.");
      const response = await api["meal-planner"]["my-plan"].$put({
        json: { weekStart: mondayOfThisWeek(), servings: Number(servings), plan: suggestedPlan } as any,
      });
      const result = await response.json() as any;
      if (!response.ok) throw new Error(result.error || "Could not save the weekly meal plan.");
      return result;
    },
    onSuccess: () => setNotice("Your edited meal plan has been saved. Open the weekly meal planner to calculate groceries."),
    onError: (error) => setNotice((error as Error).message),
  });

  const updateSlot = (recipeId: string) => {
    if (!editing || !suggestedPlan) return;
    setSuggestedPlan((old) => old ? ({
      ...old,
      [editing.day]: { ...old[editing.day], [editing.slot]: recipeId || null },
    }) : old);
    setEditing(null);
  };

  if (!customer) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: "#F7FAF8", justifyContent: "center", padding: 22 }}>
      <View style={[card, { alignItems: "center", padding: 24 }]}>
        <ChefHat size={42} color="#38A3A5"/>
        <Text style={{ marginTop: 12, fontSize: 20, fontWeight: "bold", color: "#111827" }}>Welcome to Beimma AI Kitchen</Text>
        <Text style={{ marginTop: 8, textAlign: "center", color: "#64748b", fontSize: 13, lineHeight: 20 }}>Sign in to use basket-based recipes, smart grocery lists and weekly meal suggestions.</Text>
        <TouchableOpacity onPress={() => router.push("/auth" as any)} style={[button, { width: "100%", marginTop: 18 }]}><Text style={{ color: "white", fontWeight: "bold" }}>Sign in to continue</Text></TouchableOpacity>
      </View>
    </SafeAreaView>;
  }

  const tabs: Array<{ id: Tab; title: string; icon: any }> = [
    { id: "basket", title: "Basket", icon: ChefHat }, { id: "list", title: "Grocery list", icon: ShoppingBasket }, { id: "week", title: "My week", icon: CalendarDays },
  ];

  return <SafeAreaView style={{ flex: 1, backgroundColor: "#F7FAF8" }}>
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50 }}>
      <View style={{ backgroundColor: "#23676A", borderRadius: 22, padding: 20, marginBottom: 14 }}>
        <Text style={{ color: "#FFDA63", fontSize: 10, fontWeight: "bold", letterSpacing: 1.4 }}>BEIMMA · AI KITCHEN</Text>
        <Text style={{ marginTop: 7, color: "white", fontSize: 24, fontWeight: "bold" }}>Make more of what's in your kitchen.</Text>
        <Text style={{ marginTop: 7, color: "#e3f4ef", fontSize: 12, lineHeight: 19 }}>Kenyan recipes, practical grocery lists and lunch/dinner planning, connected to Beimma's live catalogue.</Text>
      </View>

      <View style={{ flexDirection: "row", gap: 7, marginBottom: 14 }}>
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return <TouchableOpacity key={item.id} onPress={() => {setTab(item.id);setNotice("");}} style={{ flex: 1, minHeight: 62, padding: 9, borderRadius: 12, borderWidth: 1, borderColor: active ? "#38A3A5" : "#e2ebe7", backgroundColor: active ? "#E6F2EF" : "white", alignItems: "center", justifyContent: "center" }}>
            <Icon size={17} color="#23676A"/>
            <Text style={{ marginTop: 5, color: "#23676A", fontWeight: "700", fontSize: 10 }}>{item.title}</Text>
          </TouchableOpacity>;
        })}
      </View>

      {!!notice && <View style={{ backgroundColor: "#E6F2EF", borderRadius: 10, padding: 11, marginBottom: 12 }}><Text style={{ color: "#23676A", fontSize: 12, lineHeight: 17 }}>{notice}</Text></View>}

      {tab === "basket" && <View style={card}>
        <Text style={{ fontSize: 18, fontWeight: "bold", color: "#111827" }}>Cook from my basket</Text>
        <Text style={{ marginTop: 4, color: "#64748b", fontSize: 12 }}>{cartItems.length} catalogue products in your basket</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
          {(cartQuery.data?.items || []).map((item: any) => <View key={item.id} style={{ backgroundColor: "#E6F2EF", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 }}><Text style={{ color: "#23676A", fontSize: 10 }}>{item.product?.name} · {item.quantity} {item.product?.unit}</Text></View>)}
        </View>
        <TouchableOpacity disabled={!cartItems.length || recipesMutation.isPending} onPress={() => recipesMutation.mutate()} style={[button, { marginTop: 14, opacity: !cartItems.length || recipesMutation.isPending ? 0.5 : 1 }]}>
          {recipesMutation.isPending ? <ActivityIndicator color="white"/> : <Text style={{ color: "white", fontWeight: "bold" }}>✨ Suggest recipes from basket</Text>}
        </TouchableOpacity>
        {(recipesMutation.data?.recipes || []).map((recipe: any, recipeIndex: number) => {
          const addOns = recipe.ingredients.flatMap((ingredient: any, ingredientIndex: number) => {
            if (ingredient.source === "in_basket") return [];
            const chosenId = selectedRecipeProducts[recipeIndex + ":" + ingredientIndex];
            const selected = (ingredient.products || []).find((product: any) => product.productId === chosenId && product.canFulfil);
            return selected ? [{ productId: selected.productId, quantity: selected.orderQuantity }] : [];
          });
          return <View key={recipe.name + recipeIndex} style={{ marginTop: 15, borderTopWidth: 1, borderTopColor: "#edf1ef", paddingTop: 13 }}>
            <Text style={{ color: "#111827", fontSize: 16, fontWeight: "bold" }}>{recipe.name}</Text>
            <Text style={{ marginTop: 4, color: "#64748b", fontSize: 12, lineHeight: 18 }}>{recipe.summary}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 5 }}><Clock size={11} color="#64748b"/><Text style={{ color: "#64748b", fontSize: 10 }}>{recipe.prepMinutes} min · {recipe.difficulty}</Text></View>
            <Text style={{ marginTop: 10, color: "#23676A", fontSize: 12, fontWeight: "bold" }}>Ingredients</Text>
            {recipe.ingredients.map((ingredient: any, index: number) => <View key={index} style={{ paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: "#f1f5f3" }}>
              <Text style={{ color: "#1f2937", fontSize: 11 }}>{ingredient.name} · {ingredient.quantity} {ingredient.unit}</Text>
              <Text style={{ marginTop: 2, fontSize: 10, color: ingredient.source === "in_basket" ? "#047857" : "#a16207" }}>{ingredient.source === "in_basket" ? "Already in basket" : "Additional · " + String(ingredient.availability).replaceAll("_"," ")}</Text>
              {ingredient.source !== "in_basket" && (ingredient.products || []).map((product: any) => {
                const key = recipeIndex + ":" + index;
                const active = selectedRecipeProducts[key] === product.productId;
                return <TouchableOpacity key={product.productId} disabled={!product.canFulfil} onPress={() => setSelectedRecipeProducts((old) => ({ ...old, [key]: product.productId }))} style={{ marginTop: 6, padding: 8, borderRadius: 9, borderWidth: 1, borderColor: active ? "#23676A" : "#dbe3e7", backgroundColor: active ? "#E6F2EF" : "white", opacity: product.canFulfil ? 1 : 0.4 }}>
                  <Text style={{ color: "#1f2937", fontSize: 10, fontWeight: "600" }}>{active ? "✓ " : ""}{product.name} · {product.orderQuantity} {product.unit}</Text>
                  <Text style={{ marginTop: 2, color: "#64748b", fontSize: 9 }}>KES {product.price} · {product.stock} in stock{product.canFulfil ? "" : " · insufficient stock"}</Text>
                </TouchableOpacity>;
              })}
              {ingredient.source !== "in_basket" && !(ingredient.products || []).length && <Text style={{ marginTop: 4, color: "#a16207", fontSize: 10 }}>No supported catalogue match. Not added to cart.</Text>}
            </View>)}
            <Text style={{ marginTop: 9, color: "#23676A", fontSize: 12, fontWeight: "bold" }}>Method</Text>
            {recipe.instructions.map((step: string, index: number) => <Text key={index} style={{ marginTop: 4, color: "#475569", fontSize: 11, lineHeight: 17 }}>{index + 1}. {step}</Text>)}
            <TouchableOpacity disabled={!addOns.length} onPress={async () => {try {const count = await addItems(addOns);setNotice(count + " selected product choice(s) added to your cart.");}catch(error){setNotice((error as Error).message);}}} style={{ marginTop: 12, padding: 11, backgroundColor: "#FFDA63", borderRadius: 10, alignItems: "center", opacity: addOns.length ? 1 : 0.45 }}>
              <Text style={{ color: "#23676A", fontWeight: "bold", fontSize: 11 }}>Add selected extras</Text>
            </TouchableOpacity>
          </View>;
        })}
      </View>}

      {tab === "list" && <View style={card}>
        <Text style={{ fontSize: 18, fontWeight: "bold", color: "#111827" }}>Smart grocery list</Text>
        <Text style={{ marginTop: 4, color: "#64748b", fontSize: 12, lineHeight: 18 }}>Build a list from your family's preferences, pantry and budget.</Text>
        <Text style={{ marginTop: 12, marginBottom: 5, fontSize: 11, color: "#64748b", fontWeight: "700" }}>MEAL PREFERENCES</Text>
        <TextInput multiline value={preferences} onChangeText={setPreferences} style={[inputStyle, { minHeight: 64, textAlignVertical: "top" }]}/>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Text style={{ marginTop: 10, marginBottom: 5, fontSize: 11, color: "#64748b" }}>DAYS (1–30)</Text><TextInput keyboardType="number-pad" value={days} onChangeText={setDays} style={inputStyle}/></View>
          <View style={{ flex: 1 }}><Text style={{ marginTop: 10, marginBottom: 5, fontSize: 11, color: "#64748b" }}>PEOPLE (1–30)</Text><TextInput keyboardType="number-pad" value={servings} onChangeText={setServings} style={inputStyle}/></View>
          <View style={{ flex: 1 }}><Text style={{ marginTop: 10, marginBottom: 5, fontSize: 11, color: "#64748b" }}>BUDGET KES</Text><TextInput keyboardType="numeric" value={budget} onChangeText={setBudget} placeholder="Optional" style={inputStyle}/></View>
        </View>
        <Text style={{ marginTop: 10, marginBottom: 5, fontSize: 11, color: "#64748b" }}>DIETARY PREFERENCES</Text>
        <TextInput value={dietary} onChangeText={setDietary} placeholder="e.g. vegetarian, no pork" style={inputStyle}/>
        <Text style={{ marginTop: 10, marginBottom: 5, fontSize: 11, color: "#64748b" }}>ALLERGIES / FOODS TO AVOID</Text>
        <TextInput value={allergies} onChangeText={setAllergies} placeholder="e.g. groundnuts" style={inputStyle}/>
        <Text style={{ marginTop: 10, marginBottom: 5, fontSize: 11, color: "#64748b" }}>PANTRY ITEMS YOU ALREADY HAVE</Text>
        <TextInput value={pantry} onChangeText={setPantry} placeholder="maize flour, cooking oil, salt" style={inputStyle}/>
        <TouchableOpacity disabled={shoppingMutation.isPending} onPress={() => {
          const d = Math.max(1, Math.min(30, Number(days) || 7));
          const s = Math.max(1, Math.min(30, Number(servings) || 4));
          setDays(String(d)); setServings(String(s)); shoppingMutation.mutate();
        }} style={[button, { marginTop: 14, opacity: shoppingMutation.isPending ? 0.5 : 1 }]}>
          {shoppingMutation.isPending ? <ActivityIndicator color="white"/> : <Text style={{ color: "white", fontWeight: "bold" }}>Generate shopping list</Text>}
        </TouchableOpacity>
        {(shoppingMutation.data?.shoppingList || []).map((item: any, index: number) => {
          const choices = item.products || [];
          const selectedId = selectedProducts[String(index)] || 0;
          return <View key={index} style={{ marginTop: 12, padding: 11, backgroundColor: "#fbfdfb", borderRadius: 11, borderWidth: 1, borderColor: "#e5ece8" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <View style={{ flex: 1 }}><Text style={{ color: "#111827", fontWeight: "bold", fontSize: 12 }}>{item.itemName}</Text><Text style={{ color: "#64748b", fontSize: 10, marginTop: 3 }}>{item.category}</Text></View>
              <Text style={{ color: "#23676A", fontWeight: "bold", fontSize: 12 }}>{item.quantity} {item.unit}</Text>
            </View>
            <Text style={{ marginTop: 6, color: "#64748b", fontSize: 10 }}>Availability: {String(item.availability).replaceAll("_"," ")}</Text>
            {choices.map((product: any) => <TouchableOpacity key={product.productId} disabled={!product.canFulfil} onPress={() => setSelectedProducts((old) => ({ ...old, [String(index)]: product.productId }))} style={{ marginTop: 7, padding: 8, borderWidth: 1, borderColor: selectedId === product.productId ? "#23676A" : "#dbe3e7", borderRadius: 9, backgroundColor: selectedId === product.productId ? "#E6F2EF" : "white", opacity: product.canFulfil ? 1 : 0.4 }}>
              <Text style={{ color: "#1f2937", fontSize: 10, fontWeight: "600" }}>{selectedId === product.productId ? "✓ " : ""}{product.name} · {product.orderQuantity} {product.unit}</Text>
              <Text style={{ color: "#64748b", fontSize: 9, marginTop: 2 }}>KES {product.price} · {product.stock} in stock{product.canFulfil ? "" : " · insufficient stock"}</Text>
            </TouchableOpacity>)}
            {!choices.length && <Text style={{ color: "#a16207", fontSize: 10, marginTop: 5 }}>No supported catalogue match; not added to your cart.</Text>}
          </View>;
        })}
        {!!shoppingMutation.data?.shoppingList?.length && <TouchableOpacity disabled={!selectedShoppingItems.length} onPress={async () => {try {const count = await addItems(selectedShoppingItems);setNotice(count + " selected grocery item(s) added to your cart.");}catch(error){setNotice((error as Error).message);}}} style={[button, { marginTop: 14, backgroundColor: "#FFDA63" }]}>
          <Text style={{ color: "#23676A", fontWeight: "bold" }}>Add selected groceries to cart</Text>
        </TouchableOpacity>}
        {!!shoppingMutation.data?.suggestedMeals?.length && <View style={{ marginTop: 12, backgroundColor: "#F5F5DC", padding: 11, borderRadius: 10 }}><Text style={{ color: "#23676A", fontWeight: "bold", fontSize: 12 }}>Suggested meals</Text><Text style={{ marginTop: 4, color: "#475569", fontSize: 11 }}>{shoppingMutation.data.suggestedMeals.join(" · ")}</Text></View>}
        {!!shoppingMutation.data?.budgetNote && <Text style={{ marginTop: 8, color: "#64748b", fontSize: 10 }}>{shoppingMutation.data.budgetNote}</Text>}
      </View>}

      {tab === "week" && <View style={card}>
        <Text style={{ fontSize: 18, fontWeight: "bold", color: "#111827" }}>Suggest my week</Text>
        <Text style={{ marginTop: 4, color: "#64748b", fontSize: 12, lineHeight: 18 }}>Use the preferences above to suggest local lunches and dinners. Change any meal before saving.</Text>
        <TouchableOpacity disabled={weekMutation.isPending} onPress={() => weekMutation.mutate()} style={[button, { marginTop: 14, opacity: weekMutation.isPending ? 0.5 : 1 }]}>
          {weekMutation.isPending ? <ActivityIndicator color="white"/> : <Text style={{ color: "white", fontWeight: "bold" }}>✨ Suggest seven days</Text>}
        </TouchableOpacity>
        {suggestedPlan && <>
          {DAYS.map((day) => <View key={day.id} style={{ marginTop: 12, padding: 11, borderRadius: 11, borderWidth: 1, borderColor: "#e5ece8" }}>
            <Text style={{ color: "#111827", fontWeight: "bold", fontSize: 13 }}>{day.label}</Text>
            {(["lunch", "dinner"] as const).map((slot) => {
              const recipe = recipes.find((item: any) => item.id === suggestedPlan[day.id]?.[slot]);
              return <TouchableOpacity key={slot} onPress={() => setEditing({ day: day.id, slot })} style={{ marginTop: 7, padding: 10, backgroundColor: "#fbfdfb", borderRadius: 9, borderWidth: 1, borderColor: "#dbe3e7" }}>
                <Text style={{ color: "#64748b", fontSize: 10, textTransform: "uppercase" }}>{slot}</Text>
                <Text style={{ marginTop: 3, color: recipe ? "#111827" : "#94a3b8", fontSize: 12, fontWeight: "600" }}>{recipe?.name || "Skip this meal"} · Tap to edit</Text>
              </TouchableOpacity>;
            })}
          </View>)}
          {!!weekNotes && <Text style={{ marginTop: 10, color: "#64748b", fontSize: 10 }}>{weekNotes}</Text>}
          <TouchableOpacity disabled={saveWeek.isPending} onPress={() => saveWeek.mutate()} style={[button, { marginTop: 14, backgroundColor: "#FFDA63" }]}>
            {saveWeek.isPending ? <ActivityIndicator color="#23676A"/> : <Text style={{ color: "#23676A", fontWeight: "bold" }}>Save edited week</Text>}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push("/meal-planner" as any)} style={{ marginTop: 12, alignItems: "center" }}><Text style={{ color: "#23676A", fontSize: 12, fontWeight: "bold" }}>Open meal planner & calculate groceries</Text></TouchableOpacity>
        </>}
      </View>}

      <Text style={{ marginTop: 6, color: "#64748b", fontSize: 10, lineHeight: 15 }}>AI quantities are estimates, not medical or allergen-free advice. Check ingredient labels. Beimma verifies product stock again when you add items to your cart.</Text>
    </ScrollView>

    <Modal visible={!!editing} animationType="slide" transparent onRequestClose={() => setEditing(null)}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.35)" }}>
        <View style={{ maxHeight: "75%", backgroundColor: "#F7FAF8", borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <View><Text style={{ color: "#111827", fontWeight: "bold", fontSize: 18 }}>Choose a meal</Text><Text style={{ marginTop: 3, color: "#64748b", fontSize: 11 }}>{editing ? DAYS.find((day) => day.id === editing.day)?.label + " · " + editing.slot : ""}</Text></View>
            <TouchableOpacity onPress={() => setEditing(null)}><X color="#64748b"/></TouchableOpacity>
          </View>
          <ScrollView>
            <TouchableOpacity onPress={() => updateSlot("")} style={card}><Text style={{ color: "#64748b", fontSize: 12 }}>Skip this meal</Text></TouchableOpacity>
            {recipes.map((recipe: any) => <TouchableOpacity key={recipe.id} onPress={() => updateSlot(recipe.id)} style={card}>
              <Text style={{ color: "#111827", fontSize: 13, fontWeight: "600" }}>{recipe.name}</Text>
              <Text style={{ color: "#64748b", fontSize: 10, marginTop: 3 }}>{recipe.category}</Text>
            </TouchableOpacity>)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}
