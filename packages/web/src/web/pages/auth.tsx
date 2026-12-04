import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Leaf, ShoppingBasket, Store, ArrowRight, ShieldCheck } from "lucide-react";
import { saveCustomerSession } from "../lib/customer-auth";
import { setCustomerMode } from "../lib/customer-mode";

const inputClass = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-[#38A3A5] focus:ring-2 focus:ring-[#38A3A5]/10";
type AccountType = "individual" | "organisation";

export default function AuthPage() {
  const [location, navigate] = useLocation();
  const isLogin = location === "/login";
  const [accountType, setAccountType] = useState<AccountType | null>(null);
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
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!isLogin && !accountType) {
      setError("Choose the type of Beimma account you are creating.");
      return;
    }
    if (!isLogin && password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";
      const body = isLogin
        ? { email, password }
        : { accountType, fullName, email, phone, password, businessName, organisationType: businessType, legalForm, identifierType, identifierValue, businessLocation };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({})) as any;
      if (!response.ok) throw new Error(result.error || "We could not complete your request.");
      saveCustomerSession(result.token, result.user);
      setCustomerMode(result.user.accountType === "organisation" ? "mama_mboga" : "retail");
      navigate("/");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7FAF8] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-5xl overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-xl shadow-slate-900/5">
        <div className="grid md:grid-cols-[0.9fr_1.1fr]">
          <aside className="relative overflow-hidden bg-[#23676A] p-7 text-white sm:p-10">
            <Link to="/" className="inline-flex items-center gap-2 text-xl font-bold">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><Leaf size={20}/></span>
              Beimma
            </Link>
            <div className="relative z-10 mt-16">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#FFDA63]">Fresh from the source</p>
              <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">{isLogin ? "Welcome back to Beimma." : "A better way to buy fresh produce."}</h1>
              <p className="mt-4 max-w-sm text-sm leading-7 text-teal-50">
                {isLogin
                  ? "Sign in to continue with the shopping experience linked to your account."
                  : "Whether you are shopping for your home or restocking your shop, choose the account that fits the way you buy."}
              </p>
              <div className="mt-9 space-y-4 text-sm text-teal-50">
                <p className="flex items-center gap-3"><ShieldCheck size={18} className="text-[#FFDA63]"/> Your account type stays linked to your profile.</p>
                <p className="flex items-center gap-3"><ShoppingBasket size={18} className="text-[#FFDA63]"/> Household retail shopping made simple.</p>
                <p className="flex items-center gap-3"><Store size={18} className="text-[#FFDA63]"/> Business restocking with review-based access.</p>
              </div>
            </div>
            <div className="pointer-events-none absolute -bottom-20 -right-16 h-64 w-64 rounded-full border-[36px] border-white/5"/>
            <div className="pointer-events-none absolute -bottom-4 -right-4 text-8xl opacity-15">🥬</div>
          </aside>

          <section className="p-6 sm:p-10">
            <div className="mb-7">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#38A3A5]">{isLogin ? "Customer sign in" : "Create your account"}</p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">{isLogin ? "Sign in" : "How will you shop with us?"}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">{isLogin ? "Use the email and password you registered with." : "Select your account type first. This helps Beimma provide the right shopping journey."}</p>
            </div>

            {!isLogin && (
              <div className="mb-6 grid gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => setAccountType("individual")} className={`rounded-2xl border p-4 text-left transition ${accountType === "individual" ? "border-[#38A3A5] bg-[#E6F2EF] ring-2 ring-[#38A3A5]/10" : "border-slate-200 hover:border-[#B5DDDA]"}`}>
                  <span className="text-2xl">🏡</span>
                  <span className="mt-2 block font-bold text-slate-900">Individual / Household</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-600">I am buying groceries for my home or family.</span>
                  <span className="mt-3 block text-xs font-bold text-[#23676A]">{accountType === "individual" ? "SELECTED" : "Choose retail"}</span>
                </button>
                <button type="button" onClick={() => setAccountType("organisation")} className={`rounded-2xl border p-4 text-left transition ${accountType === "organisation" ? "border-[#38A3A5] bg-[#E6F2EF] ring-2 ring-[#38A3A5]/10" : "border-slate-200 hover:border-[#B5DDDA]"}`}>
                  <span className="text-2xl">🥬</span>
                  <span className="mt-2 block font-bold text-slate-900">Business / Organisation</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-600">I am buying for a shop, hotel, restaurant, school, hospital or other organisation.</span>
                  <span className="mt-3 block text-xs font-bold text-[#23676A]">{accountType === "organisation" ? "SELECTED" : "Choose business"}</span>
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {!isLogin && (
                <>
                  <label className="block text-sm font-semibold text-slate-700">Full name<input autoComplete="name" required value={fullName} onChange={e=>setFullName(e.target.value)} className={inputClass} placeholder="Your full name"/></label>
                </>
              )}
              <label className="block text-sm font-semibold text-slate-700">Email address<input autoComplete="email" required type="email" value={email} onChange={e=>setEmail(e.target.value)} className={inputClass} placeholder="you@example.com"/></label>
              {!isLogin && <label className="block text-sm font-semibold text-slate-700">Phone number<input autoComplete="tel" required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} className={inputClass} placeholder="+254 7XX XXX XXX"/></label>}

              {!isLogin && accountType === "organisation" && (
                <div className="space-y-4 rounded-2xl border border-[#B5DDDA] bg-[#F7FBF9] p-4">
                  <div><p className="font-bold text-slate-900">Organisation details</p><p className="mt-1 text-xs leading-5 text-slate-500">This covers informal traders, registered businesses and institutions. Beimma creates a permanent Business ID for your organisation.</p></div>
                  <label className="block text-sm font-semibold text-slate-700">Organisation / trading name<input required maxLength={120} value={businessName} onChange={e=>setBusinessName(e.target.value)} className={inputClass} placeholder="e.g. Wendo Fresh Veg or Acacia Hotel"/></label>
                  <label className="block text-sm font-semibold text-slate-700">Organisation category<select value={businessType} onChange={e=>setBusinessType(e.target.value)} className={inputClass}><option value="market_trader">Market trader / Mama Mboga</option><option value="grocery_shop">Grocery shop / kiosk</option><option value="retail_shop">Retail shop / supermarket</option><option value="hotel">Hotel / lodge</option><option value="restaurant">Restaurant / café</option><option value="school">School / college / university</option><option value="hospital">Hospital / healthcare facility</option><option value="caterer">Caterer / food vendor</option><option value="ngo_office">NGO / office / institution</option><option value="other">Other organisation</option></select></label>
                  <label className="block text-sm font-semibold text-slate-700">Legal form<select value={legalForm} onChange={e=>setLegalForm(e.target.value)} className={inputClass}><option value="sole_proprietor">Sole proprietor</option><option value="registered_business_name">Registered business name</option><option value="partnership">Partnership</option><option value="limited_company">Limited company</option><option value="institution">Institution / public body</option><option value="informal">Informal / not registered</option><option value="not_stated">Not sure</option></select></label>
                  <label className="block text-sm font-semibold text-slate-700">County / town / operating area<input required maxLength={160} value={businessLocation} onChange={e=>setBusinessLocation(e.target.value)} className={inputClass} placeholder="e.g. Kitengela, Kajiado County"/></label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm font-semibold text-slate-700">Registration / licence type (optional)<select value={identifierType} onChange={e=>setIdentifierType(e.target.value)} className={inputClass}><option value="">Not available / verify manually</option><option value="brs_business_name">BRS business registration</option><option value="brs_company">BRS company number</option><option value="kra_pin">KRA PIN</option><option value="tra_licence">TRA tourism licence</option><option value="institutional_registration">Institutional registration / licence</option><option value="county_permit">County business permit</option><option value="other">Other official identifier</option></select></label>
                    <label className="block text-sm font-semibold text-slate-700">Identifier number<input maxLength={100} value={identifierValue} onChange={e=>setIdentifierValue(e.target.value)} className={inputClass} placeholder="Enter number if available"/></label>
                  </div>
                  <p className="text-xs leading-5 text-[#23676A]">An external registration number is not mandatory for every trader. If you do not have one, Beimma can review your account manually. Wholesale prices are only enabled after approval.</p>
                </div>
              )}

              <label className="block text-sm font-semibold text-slate-700">Password<input autoComplete={isLogin ? "current-password" : "new-password"} required type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} className={inputClass} placeholder="At least 8 characters"/></label>
              {!isLogin && <label className="block text-sm font-semibold text-slate-700">Confirm password<input autoComplete="new-password" required type="password" minLength={8} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} className={inputClass} placeholder="Enter your password again"/></label>}

              {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
              <button disabled={submitting || (!isLogin && !accountType)} type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#23676A] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#18585B] disabled:cursor-not-allowed disabled:opacity-50">
                {submitting ? "Please wait…" : isLogin ? "Sign in to Beimma" : "Create my Beimma account"} <ArrowRight size={17}/>
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">
              {isLogin ? "New to Beimma?" : "Already have an account?"}{" "}
              <button type="button" onClick={()=>{setError("");navigate(isLogin?"/signup":"/login");}} className="font-bold text-[#23676A] hover:underline">{isLogin ? "Create an account" : "Sign in"}</button>
            </p>
            <Link to="/" className="mt-4 block text-center text-xs font-medium text-slate-400 hover:text-slate-600">Continue browsing Beimma</Link>
          </section>
        </div>
      </div>
    </main>
  );
}
