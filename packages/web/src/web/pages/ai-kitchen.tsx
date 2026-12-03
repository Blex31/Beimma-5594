import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { ChefHat, ShoppingBasket, CalendarDays, Sparkles, Clock, AlertCircle } from "lucide-react";
import { api, getSessionId } from "../lib/api";
import { getStoredCustomer } from "../lib/customer-auth";
import { Layout } from "../components/Layout";

type Tab = "basket" | "list" | "week";
const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-[#38A3A5]";
const button = "inline-flex items-center justify-center gap-2 rounded-xl bg-[#23676A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#38A3A5] disabled:cursor-not-allowed disabled:opacity-50";

function mondayOfThisWeek() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function AiKitchenPage() {
  const customer = getStoredCustomer();
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("basket");
  const [preferences, setPreferences] = useState("Affordable, balanced Kenyan home meals with a mix of vegetables, legumes and proteins");
  const [dietary, setDietary] = useState("");
  const [allergies, setAllergies] = useState("");
  const [pantry, setPantry] = useState("");
  const [days, setDays] = useState(7);
  const [servings, setServings] = useState(4);
  const [budget, setBudget] = useState("");
  const [selectedProducts, setSelectedProducts] = useState<Record<string, number>>({});
  const [selectedRecipeProducts, setSelectedRecipeProducts] = useState<Record<string, number>>({});
  const [suggestedPlan, setSuggestedPlan] = useState<Record<string, { lunch: string | null; dinner: string | null }> | null>(null);
  const [weekNotes, setWeekNotes] = useState("");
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

  const recipesMutation = useMutation({
    mutationFn: async () => {
      const response = await api["ai-cooking"]["recipes-for-cart"].$post({ json: { cartItems, dietaryRestrictions: dietary || undefined, allergies: allergies || undefined } });
      const result = await response.json() as any;
      if (!response.ok) throw new Error(result.error || "Could not suggest recipes.");
      return result;
    },
    onError: (error) => setNotice((error as Error).message),
    onSuccess: () => setNotice("Recipe ideas are ready. Check which ingredients are already in your basket and which need adding."),
  });

  const shoppingMutation = useMutation({
    mutationFn: async () => {
      const response = await api["ai-cooking"]["smart-shopping-list"].$post({
        json: {
          mealPreferences: preferences,
          dietaryRestrictions: dietary || undefined,
          allergies: allergies || undefined,
          durationInDays: days,
          numberOfServings: servings,
          budgetKes: budget ? Number(budget) : undefined,
          pantryItems: pantry.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 40),
        },
      });
      const result = await response.json() as any;
      if (!response.ok) throw new Error(result.error || "Could not create your shopping list.");
      return result;
    },
    onError: (error) => setNotice((error as Error).message),
    onSuccess: (data) => {
      setSelectedProducts(Object.fromEntries((data.shoppingList || []).map((item: any, index: number) => [
        String(index), item.products?.find((product: any) => product.canFulfil)?.productId || 0,
      ])));
      setNotice("Your suggested list is ready. Review the product matches and quantities before adding anything.");
    },
  });

  const weekMutation = useMutation({
    mutationFn: async () => {
      const response = await api["ai-cooking"]["suggest-week"].$post({
        json: {
          mealPreferences: preferences,
          dietaryRestrictions: dietary || undefined,
          allergies: allergies || undefined,
          durationInDays: 7,
          numberOfServings: servings,
          budgetKes: budget ? Number(budget) : undefined,
          pantryItems: pantry.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 40),
        },
      });
      const result = await response.json() as any;
      if (!response.ok) throw new Error(result.error || "Could not suggest a weekly plan.");
      return result;
    },
    onError: (error) => setNotice((error as Error).message),
    onSuccess: (data) => {
      setSuggestedPlan(data.plan);
      setWeekNotes(data.notes || "");
      setNotice("Review and edit the suggested meals below. Nothing is saved until you choose Save this week.");
    },
  });

  const addItems = async (items: Array<{ productId: number; quantity: number }>) => {
    const combined = Array.from(items.reduce((map, item) => {
      map.set(item.productId, (map.get(item.productId) || 0) + item.quantity);
      return map;
    }, new Map<number, number>()).entries()).map(([productId, quantity]) => ({ productId, quantity }));
    if (!combined.length) throw new Error("There are no available catalogue products selected to add.");
    const response = await api["meal-planner"]["my-plan"]["add-to-cart"].$post({
      json: { sessionId, items: combined } as any,
    });
    const result = await response.json() as any;
    if (!response.ok) throw new Error(result.error || "Some products could not be added. Refresh your basket and try again.");
    await queryClient.invalidateQueries({ queryKey: ["cart", sessionId] });
    return combined.length;
  };

  const saveWeek = useMutation({
    mutationFn: async () => {
      if (!suggestedPlan) throw new Error("Generate a weekly plan first.");
      const response = await api["meal-planner"]["my-plan"].$put({
        json: { weekStart: mondayOfThisWeek(), servings, plan: suggestedPlan } as any,
      });
      const result = await response.json() as any;
      if (!response.ok) throw new Error(result.error || "Could not save the weekly plan.");
      return result;
    },
    onSuccess: () => setNotice("Your edited weekly meal plan has been saved in Beimma's meal planner."),
    onError: (error) => setNotice((error as Error).message),
  });

  const recipes = recipesQuery.data?.recipes || [];
  const selectedShoppingItems = (shoppingMutation.data?.shoppingList || []).flatMap((item: any, index: number) => {
    const productId = selectedProducts[String(index)];
    const product = (item.products || []).find((choice: any) => choice.productId === productId && choice.canFulfil);
    return product ? [{ productId: product.productId, quantity: product.orderQuantity }] : [];
  });

  const tabs: Array<{ id: Tab; title: string; description: string; icon: any }> = [
    { id: "basket", title: "Cook from my basket", description: "Use what you already bought", icon: ChefHat },
    { id: "list", title: "Smart grocery list", description: "Plan meals and shopping", icon: ShoppingBasket },
    { id: "week", title: "Suggest my week", description: "Lunch and dinner for seven days", icon: CalendarDays },
  ];

  return (
    <Layout>
      <div className="mb-6 rounded-3xl bg-gradient-to-br from-[#23676A] via-[#38A3A5] to-[#75C7BD] p-6 text-white md:p-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white"><Sparkles size={14}/> BEIMMA AI KITCHEN</div>
        <h1 className="text-2xl font-bold md:text-3xl">Make more of what's in your kitchen.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/90">Get Kenyan meal ideas from your basket, build a household grocery list, or plan lunch and dinner for the week. Beimma checks every suggested ingredient against the real catalogue.</p>
      </div>

      <div className="mb-6 grid gap-3 md:grid-cols-3">
        {tabs.map((item) => {
          const Icon = item.icon;
          return <button key={item.id} onClick={() => {setTab(item.id);setNotice("");}} className={"rounded-2xl border p-4 text-left transition " + (tab === item.id ? "border-[#38A3A5] bg-[#E6F2EF]" : "border-slate-200 bg-white hover:border-[#B5DDDA]")}>
            <Icon size={20} className="mb-2 text-[#23676A]"/>
            <div className="font-semibold text-slate-900">{item.title}</div>
            <div className="mt-1 text-xs text-slate-500">{item.description}</div>
          </button>;
        })}
      </div>

      {!customer && <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Sign in to use the AI Kitchen and save a weekly meal plan. <Link className="font-bold underline" to="/login">Sign in</Link></div>}
      {!!notice && <div className="mb-5 flex items-start gap-2 rounded-xl border border-[#B5DDDA] bg-[#E6F2EF] p-3 text-sm text-[#23676A]"><AlertCircle size={17} className="mt-0.5 shrink-0"/>{notice}</div>}

      {tab === "basket" && <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-lg font-bold text-slate-900">Recipes from your basket</h2><p className="mt-1 text-sm text-slate-500">{cartItems.length} catalogue products in your current basket</p></div>
          <button className={button} disabled={!customer || !cartItems.length || recipesMutation.isPending} onClick={() => recipesMutation.mutate()}>
            <Sparkles size={16}/>{recipesMutation.isPending ? "Thinking..." : "Suggest recipes"}
          </button>
        </div>
        {cartQuery.isLoading ? <p className="py-6 text-sm text-slate-500">Loading your basket…</p> : !cartItems.length ? <p className="rounded-xl bg-[#F5F5DC] p-4 text-sm text-slate-700">Your basket is empty. Add groceries first, then ask Beimma what you can cook.</p> :
          <div className="flex flex-wrap gap-2">{(cartQuery.data?.items || []).map((item: any) => <span key={item.id} className="rounded-full bg-[#E6F2EF] px-3 py-1.5 text-xs font-medium text-[#23676A]">{item.product?.name} · {item.quantity} {item.product?.unit}</span>)}</div>}
        <div className="mt-5 space-y-4">
          {(recipesMutation.data?.recipes || []).map((recipe: any, recipeIndex: number) => {
            const addOns = recipe.ingredients.flatMap((ingredient: any, ingredientIndex: number) => {
              if (ingredient.source === "in_basket") return [];
              const key = recipeIndex + ":" + ingredientIndex;
              const chosenId = selectedRecipeProducts[key];
              const selected = (ingredient.products || []).find((product: any) => product.productId === chosenId && product.canFulfil);
              return selected ? [{ productId: selected.productId, quantity: selected.orderQuantity }] : [];
            });
            return <article key={recipe.name + recipeIndex} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="text-lg font-bold text-slate-900">{recipe.name}</h3><p className="mt-1 text-sm text-slate-600">{recipe.summary}</p><p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><Clock size={13}/>{recipe.prepMinutes} min · {recipe.difficulty}</p></div>
                <button className="rounded-xl bg-[#FFDA63] px-3 py-2 text-xs font-bold text-[#23676A] disabled:opacity-40" disabled={!customer || !addOns.length} onClick={async () => {
                  try { const count = await addItems(addOns); setNotice(count + " selected product choice(s) added to your basket."); }
                  catch (error) { setNotice((error as Error).message); }
                }}>Add selected extras</button>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div><h4 className="mb-2 text-sm font-semibold text-slate-800">Ingredients</h4><ul className="space-y-2">{recipe.ingredients.map((ingredient: any, index: number) => <li key={index} className="rounded-lg bg-slate-50 p-2 text-sm">
                  <div className="flex justify-between gap-2"><span className="font-medium text-slate-800">{ingredient.name} · {ingredient.quantity} {ingredient.unit}</span><span className={"shrink-0 text-xs font-semibold " + (ingredient.source === "in_basket" ? "text-emerald-700" : "text-amber-700")}>{ingredient.source === "in_basket" ? "In your basket" : "Additional"}</span></div>
                  {ingredient.source !== "in_basket" && <>
                    <p className="mt-1 text-xs text-slate-500">{String(ingredient.availability).replaceAll("_"," ")}</p>
                    {ingredient.products?.length > 0 && <select className={field + " mt-2"} value={selectedRecipeProducts[recipeIndex + ":" + index] || 0} onChange={(event) => setSelectedRecipeProducts((old) => ({ ...old, [recipeIndex + ":" + index]: Number(event.target.value) }))}>
                      <option value={0}>Choose a product to add (optional)</option>
                      {ingredient.products.map((product: any) => <option key={product.productId} value={product.productId} disabled={!product.canFulfil}>{product.name} · {product.orderQuantity} {product.unit} · KES {product.price}{product.canFulfil ? "" : " · not enough stock"}</option>)}
                    </select>}
                    {!ingredient.products?.length && <p className="mt-1 text-xs text-amber-700">No supported catalogue match. This ingredient will not be added.</p>}
                  </>}
                </li>)}</ul></div>
                <div><h4 className="mb-2 text-sm font-semibold text-slate-800">How to cook</h4><ol className="list-inside list-decimal space-y-2 text-sm leading-5 text-slate-600">{recipe.instructions.map((step: string, index: number) => <li key={index}>{step}</li>)}</ol></div>
              </div>
            </article>;
          })}
        </div>
      </section>}

      {tab === "list" && <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-900">Build a smart shopping list</h2>
        <p className="mb-4 mt-1 text-sm text-slate-500">Tell Beimma what you like to eat, what's already in your pantry and how many people you are shopping for.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="md:col-span-2"><span className="mb-1 block text-xs font-semibold text-slate-700">Meal preferences</span><textarea className={field} rows={3} value={preferences} onChange={(event) => setPreferences(event.target.value)} /></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">Dietary preferences (optional)</span><input className={field} value={dietary} onChange={(event) => setDietary(event.target.value)} placeholder="e.g. vegetarian, no pork"/></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">Allergies / foods to avoid (optional)</span><input className={field} value={allergies} onChange={(event) => setAllergies(event.target.value)} placeholder="e.g. groundnuts"/></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">People</span><input className={field} type="number" min={1} max={30} value={servings} onChange={(event) => setServings(Math.max(1,Math.min(30,Number(event.target.value)||1)))}/></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">Days to plan</span><input className={field} type="number" min={1} max={30} value={days} onChange={(event) => setDays(Math.max(1,Math.min(30,Number(event.target.value)||1)))}/></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">Budget in KES (optional)</span><input className={field} type="number" min={1} value={budget} onChange={(event) => setBudget(event.target.value)} placeholder="e.g. 5000"/></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">Pantry items you already have</span><input className={field} value={pantry} onChange={(event) => setPantry(event.target.value)} placeholder="maize flour, cooking oil, salt"/></label>
        </div>
        <button className={button + " mt-4"} disabled={!customer || shoppingMutation.isPending || !preferences.trim()} onClick={() => shoppingMutation.mutate()}><Sparkles size={16}/>{shoppingMutation.isPending ? "Preparing your list…" : "Generate my grocery list"}</button>

        {!!shoppingMutation.data?.shoppingList?.length && <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-900">Your suggested groceries</h3><button className="rounded-xl bg-[#FFDA63] px-4 py-2.5 text-sm font-bold text-[#23676A] disabled:opacity-40" disabled={!selectedShoppingItems.length} onClick={async () => {try { const count = await addItems(selectedShoppingItems); setNotice(count + " selected grocery product(s) added to your basket."); } catch (error) { setNotice((error as Error).message); }}}>Add selected to basket</button></div>
          <div className="space-y-3">{shoppingMutation.data.shoppingList.map((item: any, index: number) => <div key={index} className="rounded-xl border border-slate-200 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><div className="font-semibold text-slate-900">{item.itemName}</div><div className="text-xs text-slate-500">{item.category}</div></div><div className="text-sm font-bold text-[#23676A]">{item.quantity} {item.unit}</div></div>
            <div className="mt-2 text-xs text-slate-600">Availability: {String(item.availability).replaceAll("_"," ")}</div>
            {item.products?.length ? <select className={field + " mt-2"} value={selectedProducts[String(index)] || 0} onChange={(event) => setSelectedProducts((old) => ({ ...old, [String(index)]: Number(event.target.value) }))}>
              <option value={0}>Do not add this item</option>
              {item.products.map((product: any) => <option key={product.productId} value={product.productId} disabled={!product.canFulfil}>{product.name} · {product.orderQuantity} {product.unit} · KES {product.price} · {product.stock} in stock{product.canFulfil ? "" : " (insufficient stock)"}</option>)}
            </select> : <p className="mt-2 text-xs text-amber-700">No supported catalogue match. This item is not added automatically.</p>}
          </div>)}</div>
          {!!shoppingMutation.data.suggestedMeals?.length && <div className="mt-4 rounded-xl bg-[#F5F5DC] p-3"><h4 className="font-semibold text-[#23676A]">Meal ideas</h4><p className="mt-1 text-sm text-slate-700">{shoppingMutation.data.suggestedMeals.join(" · ")}</p></div>}
          {!!shoppingMutation.data.budgetNote && <p className="mt-3 text-xs text-slate-500">{shoppingMutation.data.budgetNote}</p>}
          <p className="mt-2 text-xs text-slate-500">Quantities and budget are estimates. Product matches, sale units, stock and prices come from Beimma's catalogue.</p>
        </div>}
      </section>}

      {tab === "week" && <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold text-slate-900">Suggest my week</h2>
        <p className="mb-4 mt-1 text-sm text-slate-500">Get a Kenyan seven-day lunch and dinner draft. You can change every meal before saving it to your planner.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="md:col-span-2"><span className="mb-1 block text-xs font-semibold text-slate-700">Meal preferences</span><textarea className={field} rows={2} value={preferences} onChange={(event) => setPreferences(event.target.value)} /></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">People</span><input className={field} type="number" min={1} max={30} value={servings} onChange={(event) => setServings(Math.max(1,Math.min(30,Number(event.target.value)||1)))}/></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">Budget in KES (optional)</span><input className={field} type="number" min={1} value={budget} onChange={(event) => setBudget(event.target.value)}/></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">Dietary preferences</span><input className={field} value={dietary} onChange={(event) => setDietary(event.target.value)}/></label>
          <label><span className="mb-1 block text-xs font-semibold text-slate-700">Allergies / foods to avoid</span><input className={field} value={allergies} onChange={(event) => setAllergies(event.target.value)}/></label>
        </div>
        <button className={button + " mt-4"} disabled={!customer || weekMutation.isPending} onClick={() => weekMutation.mutate()}><Sparkles size={16}/>{weekMutation.isPending ? "Planning your week…" : "Suggest my week"}</button>
        {suggestedPlan && <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-900">Review your weekly plan</h3><button className="rounded-xl bg-[#FFDA63] px-4 py-2.5 text-sm font-bold text-[#23676A] disabled:opacity-40" disabled={saveWeek.isPending} onClick={() => saveWeek.mutate()}>{saveWeek.isPending ? "Saving…" : "Save this week"}</button></div>
          <div className="grid gap-3 md:grid-cols-2">{["monday","tuesday","wednesday","thursday","friday","saturday","sunday"].map((day) => <div key={day} className="rounded-xl border border-slate-200 p-3">
            <h4 className="mb-2 font-semibold capitalize text-slate-900">{day}</h4>
            {(["lunch","dinner"] as const).map((slot) => <label key={slot} className="mb-2 block"><span className="mb-1 block text-xs font-medium capitalize text-slate-600">{slot}</span><select className={field} value={suggestedPlan[day]?.[slot] || ""} onChange={(event) => setSuggestedPlan((old) => old ? ({ ...old, [day]: { ...old[day], [slot]: event.target.value || null } }) : old)}>
              <option value="">Skip this meal</option>
              {recipes.map((recipe: any) => <option key={recipe.id} value={recipe.id}>{recipe.name}</option>)}
            </select></label>)}
          </div>)}</div>
          {!!weekNotes && <p className="mt-3 text-xs text-slate-500">{weekNotes}</p>}
          <p className="mt-2 text-xs text-slate-500">The suggestion is a draft. Beimma saves only after you choose Save this week.</p>
        </div>}
      </section>}

      <div className="mt-6 rounded-xl bg-[#F5F5DC] p-4 text-xs leading-5 text-[#23676A]">AI-generated recipes and quantities are suggestions, not dietary or medical advice. Please check packaging and ingredient labels for allergens. Beimma only adds products you select and confirms current stock again when you add them.</div>
    </Layout>
  );
}
