export type CustomerAccountType = "individual" | "organisation";

export interface CustomerProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  accountType: CustomerAccountType;
  businessName?: string | null;
  businessType?: string | null;
  businessLocation?: string | null;
  organisationType?: string | null;
  legalForm?: string | null;
  beimmaBusinessId?: string | null;
  wholesaleEnabled?: boolean;
  approvalStatus: "not_required" | "pending_review" | "approved" | "rejected" | "suspended";
}

const TOKEN_KEY = "beimma_customer_token";
const CUSTOMER_KEY = "beimma_customer";
const CHANGE_EVENT = "beimma:auth-change";

export function getCustomerToken() {
  return typeof window === "undefined" ? "" : window.localStorage.getItem(TOKEN_KEY) || "";
}

export function getStoredCustomer(): CustomerProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(CUSTOMER_KEY);
    if (!value) return null;
    const stored = JSON.parse(value) as Record<string, unknown>;
    const legacyType = stored?.accountType;
    const accountType = legacyType === "retail" ? "individual" :
      legacyType === "mama_mboga" ? "organisation" : legacyType;
    if (!stored || (accountType !== "individual" && accountType !== "organisation")) return null;
    return { ...stored, accountType } as CustomerProfile;
  } catch {
    return null;
  }
}

export function saveCustomerSession(token: string, customer: CustomerProfile) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(CUSTOMER_KEY, JSON.stringify(customer));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function clearCustomerSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(CUSTOMER_KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export async function signOutCustomer() {
  const token = getCustomerToken();
  try {
    if (token) {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } finally {
    clearCustomerSession();
  }
}

export function subscribeToCustomerChanges(listener: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}
