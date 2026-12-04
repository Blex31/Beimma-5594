import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { CustomerMode } from "./customer-mode";

export interface MobileCustomerProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  accountType: CustomerMode;
  businessName?: string | null;
  businessType?: string | null;
  organisationType?: string | null;
  legalForm?: string | null;
  businessLocation?: string | null;
  beimmaBusinessId?: string | null;
  wholesaleEnabled?: boolean;
  approvalStatus: "not_required" | "pending_review" | "approved" | "rejected" | "suspended";
}

const TOKEN_KEY = "beimma_customer_token";
const CUSTOMER_KEY = "beimma_customer";
let sessionToken: string | null = null;
let customerProfile: MobileCustomerProfile | null = null;
let hydrationPromise: Promise<void> | null = null;

export async function hydrateCustomerSession(): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") {
      sessionToken = localStorage.getItem(TOKEN_KEY);
      try {
        const saved = localStorage.getItem(CUSTOMER_KEY);
        customerProfile = saved ? JSON.parse(saved) as MobileCustomerProfile : null;
      } catch {
        customerProfile = null;
      }
    }
    return;
  }
  if (!hydrationPromise) {
    hydrationPromise = (async () => {
      try {
        const [token, saved] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          SecureStore.getItemAsync(CUSTOMER_KEY),
        ]);
        sessionToken = token;
        customerProfile = saved ? JSON.parse(saved) as MobileCustomerProfile : null;
        if (!token) customerProfile = null;
      } catch {
        sessionToken = null;
        customerProfile = null;
      }
    })();
  }
  await hydrationPromise;
}

export function saveCustomerSession(token: string, customer: MobileCustomerProfile): void {
  sessionToken = token;
  customerProfile = customer;
  hydrationPromise = Promise.resolve();
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(CUSTOMER_KEY, JSON.stringify(customer));
    return;
  }
  void Promise.all([
    SecureStore.setItemAsync(TOKEN_KEY, token),
    SecureStore.setItemAsync(CUSTOMER_KEY, JSON.stringify(customer)),
  ]).catch(() => {
    // Keep the in-memory session for this run; sign-in remains available if secure storage fails.
  });
}

export function getCustomerToken(): string {
  return sessionToken || "";
}

export function getCustomerProfile(): MobileCustomerProfile | null {
  return customerProfile;
}

export function clearCustomerSession(): void {
  sessionToken = null;
  customerProfile = null;
  hydrationPromise = Promise.resolve();
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(CUSTOMER_KEY);
    return;
  }
  void Promise.all([
    SecureStore.deleteItemAsync(TOKEN_KEY),
    SecureStore.deleteItemAsync(CUSTOMER_KEY),
  ]).catch(() => undefined);
}
