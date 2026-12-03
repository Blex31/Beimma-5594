import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { CalendarDays, ShoppingBasket, Users, Sun, Moon, Save, RefreshCw, CheckCircle, AlertTriangle } from "lucide-react";
import { api, getSessionId } from "../lib/api";
import { getStoredCustomer } from "../lib/customer-auth";
import { Layout } from "../components/Layout";

const DAYS = [
  { id: "monday", label: "Monday" }, { id: "tuesday", label: "Tuesday" },
  { id: "wednesday", label: "Wednesday" }, { id: "thursday", label: "Thursday" },
  { id: "friday", label: "Friday" }, { id: "saturday", label: "Saturday" },
  { id: "sunday", label: "Sunday" },
];
const emptyPlan = () => Object.fromEntries(DAYS.map(day => [day.id, { lunch: "", dinner: "" }]));
const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 outline-none focus:border-[#38A3A5]";
const money = (n: number) => "KES " + Number(n || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 });

function currentMonday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

export default function MealPlannerPage() {
  const customer = getStoredCustomer();
  const queryClient = useQueryClient();
  const [weekStart, setWeekStart] = useState(currentMonday);
  const [servings, setServings] = useState(4);
  const [plan, setPlan] = useState<Record<string, { lunch: string; dinner: string }>>(emptyPlan);
  const [showGroceries, setShowGroceries] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<Record<string, number>>({});
  const [message, setMessage] = useState("");

  const recipesQuery = useQuery({
    queryKey: ["meal-planner-recipes"],
    queryFn: async () => (await api["meal-planner"].recipes.$get()).json(),
  });
  const planQuery = useQuery({
    queryKey: ["meal-plan", weekStart],
    queryFn: async () => (await api["meal-planner"]["my-plan"].$get({ query: { weekStart } })).json(),
    enabled: !!customer,
  });
  useEffect(() => {
    const saved = (planQuery.data as any)?.plan;
    if (saved?.plan) {
      setPlan(saved.plan);
      setServings(saved.servings || 4);
      setShowGroceries(false);
    } else {
      setPlan(emptyPlan());
      setServings(4);
      setShowGroceries(false);
    }
    setSelectedProducts({});
  }, [weekStart, planQuery.data]);

  const recipes = (recipesQuery.data as any)?.recipes || [];
  const mealCount = DAYS.reduce((count, day) => count + (plan[day.id]?.lunch ? 1 : 0) + (plan[day.id]?.dinner ? 1 : 0), 0);
  const groceriesQuery = useQuery({
    queryKey: ["meal-plan-groceries", weekStart],
    queryFn: async () => (await api["meal-planner"]["my-plan"].groceries.$get({ query: { weekStart } })).json(),
    enabled: showGroceries && !!planQuery.data?.plan,
  });

  const savePlan = useMutation({
    mutationFn: async () => {
      const response = await api["meal-planner"]["my-plan"].$put({ json: { weekStart, servings, plan } });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Could not save your meal plan.");
      }
      return response.json();
    },
    onSuccess: async () => {
      setMessage("Your weekly plan has been saved.");
      setShowGroceries(true);
      await queryClient.invalidateQueries({ queryKey: ["meal-plan", weekStart] });
      await queryClient.invalidateQueries({ queryKey: ["meal-plan-groceries", weekStart] });
    },
  });

  const productChoices = useMemo(() => {
    const items = (groceriesQuery.data as any)?.items || [];
    return Object.fromEntries(items.map((item: any) => {
      const choices = [
        ...(item.products || []),
        ...(item.substitutions || []).filter((product: any) => product.unit === item.unit),
      ];
      const deduped = Array.from(new Map(choices.map((p: any) => [p.productId ?? p.id, p])).values()) as any[];
      const existing = selectedProducts[item.ingredientId];
      const selected = deduped.find((p: any) => (p.id ?? p.productId) === existing)
        || deduped.find((p: any) => p.stock >= item.quantity && p.unit === item.unit)
        || deduped[0];
      return [item.ingredientId, selected ? (selected.id ?? selected.productId) : 0];
    }));
  }, [groceriesQuery.data, selectedProducts]);

  const addToCart = useMutation({
    mutationFn: async () => {
      const items = ((groceriesQuery.data as any)?.items || []).flatMap((item: any) => {
        const productId = selectedProducts[item.ingredientId] || productChoices[item.ingredientId];
        if (!productId) return [];
        const product = [...(item.products || []), ...(item.substitutions || [])].find((p: any) => (p.id ?? p.productId) === productId);
        if (!product || product.unit !== item.unit || product.stock < item.quantity) return [];
        return [{ productId, quantity: item.quantity }];
      });
      if (!items.length) throw new Error("Choose at least one available matching product before adding groceries.");
      const response = await api["meal-planner"]["my-plan"]["add-to-cart"].$post({ json: { sessionId: getSessionId(), items } });
      if (!response.ok) {
        const payload = await response.json() as any;
        throw new Error(payload.error || "Some grocery items could not be added.");
      }
      return response.json();
    },
    onSuccess: () => {
      setMessage("Available grocery items have been added to your cart.");
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });

  const updateMeal = (day: string, slot: "lunch" | "dinner", value: string) => {
    setPlan(old => ({ ...old, [day]: { ...old[day], [slot]: value } }));
    setMessage("");
    setShowGroceries(false);
  };
  const dateLabel = (value: string) => new Date(value + "T00:00:00").toLocaleDateString("en-KE", { day: "numeric", month: "short" });

  if (!customer) return <Layout>
    <div className="mx-auto max-w-xl rounded-2xl border border-[#B5DDDA] bg-white p-8 text-center">
      <CalendarDays className="mx-auto text-[#38A3A5]" size={38}/>
      <h1 className="mt-3 text-2xl font-bold">Plan your family's week</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Sign in to save your lunch and dinner plan and turn it into a grocery basket.</p>
      <Link to="/login" className="mt-5 inline-block rounded-xl bg-[#23676A] px-5 py-3 text-sm font-bold text-white">Sign in to continue</Link>
    </div>
  </Layout>;

  return <Layout>
    <div className="mb-6 overflow-hidden rounded-3xl bg-gradient-to-r from-[#23676A] to-[#38A3A5] p-6 text-white sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#FFDA63]">Beimma · Household planning</p>
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl">What's cooking this week?</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-teal-50">Plan lunch and dinner with familiar Kenyan meals. Beimma combines the ingredients and checks what is available in the local grocery catalogue.</p>
    </div>

    <div className="mb-6 grid gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-slate-100 bg-white p-4"><CalendarDays className="text-[#38A3A5]" size={20}/><p className="mt-2 text-2xl font-bold">{mealCount}/14</p><p className="text-xs text-slate-500">Meals planned</p></div>
      <div className="rounded-2xl border border-slate-100 bg-white p-4"><Users className="text-[#38A3A5]" size={20}/><p className="mt-2 text-2xl font-bold">{servings}</p><p className="text-xs text-slate-500">People eating</p></div>
      <div className="rounded-2xl border border-slate-100 bg-white p-4"><ShoppingBasket className="text-[#38A3A5]" size={20}/><p className="mt-2 text-2xl font-bold">{(groceriesQuery.data as any)?.items?.length || 0}</p><p className="text-xs text-slate-500">Combined grocery items</p></div>
    </div>

    <section className="mb-6 rounded-2xl border border-slate-100 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-bold text-slate-900">Household and week</h2><p className="mt-1 text-xs text-slate-500">Ingredient quantities scale with the number of people.</p></div>
        <label className="text-sm font-semibold text-slate-700">Week starting Monday<input type="date" value={weekStart} onChange={event=>setWeekStart(event.target.value)} className={field+" mt-1 block"}/></label>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr]">
        <label className="text-sm font-semibold text-slate-700">People eating<select value={servings} onChange={event=>{setServings(Number(event.target.value));setShowGroceries(false);}} className={field+" mt-1"}>{[1,2,3,4,5,6,7,8,10,12,15,20].map(value=><option key={value} value={value}>{value} people</option>)}</select></label>
        <div className="rounded-xl bg-[#F5F5DC] p-3 text-xs leading-5 text-[#23676A]">Plan only the meals you need. Leave lunch or dinner blank on days when your household is eating elsewhere or using food already at home.</div>
      </div>
    </section>

    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold text-slate-900">Seven-day meal calendar</h2><span className="text-xs text-slate-500">Local Kenyan meal ideas</span></div>
      {recipesQuery.isLoading ? <div className="rounded-xl bg-white p-6 text-sm text-slate-500">Loading meal ideas…</div> : DAYS.map(day=><div key={day.id} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <h3 className="mb-3 font-bold text-slate-900">{day.label}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700"><Sun size={15} className="mr-1 inline text-amber-500"/>Lunch<select value={plan[day.id]?.lunch || ""} onChange={event=>updateMeal(day.id,"lunch",event.target.value)} className={field+" mt-1"}><option value="">Skip lunch</option>{recipes.map((recipe:any)=><option key={recipe.id} value={recipe.id}>{recipe.name}</option>)}</select></label>
          <label className="text-sm font-semibold text-slate-700"><Moon size={15} className="mr-1 inline text-indigo-500"/>Dinner<select value={plan[day.id]?.dinner || ""} onChange={event=>updateMeal(day.id,"dinner",event.target.value)} className={field+" mt-1"}><option value="">Skip dinner</option>{recipes.map((recipe:any)=><option key={recipe.id} value={recipe.id}>{recipe.name}</option>)}</select></label>
        </div>
      </div>)}
    </section>

    <div className="sticky bottom-3 z-10 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B5DDDA] bg-white/95 p-4 shadow-lg backdrop-blur">
      <div><p className="font-bold text-slate-900">{mealCount} meals selected</p><p className="text-xs text-slate-500">Week of {dateLabel(weekStart)}</p></div>
      <button onClick={()=>{setMessage("");savePlan.mutate();}} disabled={!mealCount || savePlan.isPending} className="inline-flex items-center gap-2 rounded-xl bg-[#23676A] px-5 py-3 text-sm font-bold text-white disabled:opacity-50"><Save size={16}/>{savePlan.isPending ? "Saving…" : "Save plan & calculate groceries"}</button>
    </div>
    {(savePlan.isError || addToCart.isError) && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{(savePlan.error || addToCart.error) as Error ? ((savePlan.error || addToCart.error) as Error).message : "Something went wrong."}</p>}
    {message && <p className="mt-4 flex items-center gap-2 rounded-xl bg-[#E6F2EF] p-3 text-sm font-medium text-[#23676A]"><CheckCircle size={16}/>{message}</p>}

    {showGroceries && <section className="mt-8 rounded-3xl border border-slate-100 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-widest text-[#38A3A5]">Automatic calculation</p><h2 className="mt-1 text-2xl font-bold">Your weekly grocery list</h2><p className="mt-1 text-sm text-slate-500">Combined ingredients for {servings} people. Quantities are recipe estimates.</p></div><button onClick={()=>groceriesQuery.refetch()} className="rounded-lg border border-slate-200 p-2 text-slate-600" aria-label="Refresh availability"><RefreshCw size={16}/></button></div>
      {groceriesQuery.isLoading ? <p className="py-8 text-sm text-slate-500">Calculating ingredients and matching Beimma products…</p> : <div className="mt-5 space-y-3">
        {((groceriesQuery.data as any)?.items || []).map((item:any)=><div key={item.ingredientId} className="rounded-2xl border border-slate-100 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold text-slate-900">{item.name}</h3><p className="text-xs text-slate-500">Used in {item.usedInMeals} planned meals</p></div><div className="text-right"><p className="font-bold tabular-nums text-slate-900">{item.quantity} {item.unit}</p><span className={"text-xs font-semibold "+(item.availability==="in_stock"?"text-emerald-700":item.availability==="low_stock"?"text-amber-700":"text-red-700")}>{item.availability.replaceAll("_"," ")}</span></div></div>
          {(item.products?.length || item.substitutions?.length) ? <div className="mt-3"><label className="block text-xs font-semibold text-slate-600">Choose a matching product or available substitute<select value={selectedProducts[item.ingredientId] || productChoices[item.ingredientId] || ""} onChange={event=>setSelectedProducts(old=>({...old,[item.ingredientId]:Number(event.target.value)}))} className={field+" mt-1"}><option value="">Do not add this ingredient</option>{[...(item.products || []),...(item.substitutions || []).filter((p:any)=>p.unit===item.unit)].map((product:any)=><option key={product.id ?? product.productId} value={product.id ?? product.productId} disabled={product.unit!==item.unit || product.stock<item.quantity}>{product.name} · {product.stock} {product.unit} available{product.unit!==item.unit?" · unit differs":""}{product.stock<item.quantity?" · insufficient stock":""}</option>)}</select></label></div> : <p className="mt-3 flex items-center gap-2 text-xs text-amber-700"><AlertTriangle size={14}/> Not currently matched to a catalogue product. Add it manually or ask Beimma to list it.</p>}
        </div>)}
      </div>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-lg text-xs leading-5 text-slate-500">No substitute is selected silently. Unavailable ingredients stay in your list and can be left out of the cart.</p>
        <button onClick={()=>addToCart.mutate()} disabled={addToCart.isPending || !((groceriesQuery.data as any)?.items || []).length} className="inline-flex items-center gap-2 rounded-xl bg-[#23676A] px-5 py-3 text-sm font-bold text-white disabled:opacity-50"><ShoppingBasket size={16}/>{addToCart.isPending?"Adding…":"Add selected groceries to cart"}</button>
      </div>
      <div className="mt-4 flex justify-end"><Link to="/cart" className="text-sm font-bold text-[#23676A] underline underline-offset-4">Review shopping cart</Link></div>
    </section>}
  </Layout>;
}
