import { Platform } from "react-native";
import type { CustomerAccountType } from "./customer-mode";

export interface MobileCustomerProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  accountType: CustomerAccountType;
  businessName?: string | null;
  businessType?: string | null;
  businessLocation?: string | null;
  approvalStatus: "not_required" | "pending_review" | "approved" | "rejected";
}

const TOKEN_KEY = "beimma_customer_token";
const CUSTOMER_KEY = "beimma_customer";
let sessionToken: string | null = null;
let customerProfile: MobileCustomerProfile | null = null;

export function saveCustomerSession(token: string, customer: MobileCustomerProfile) {
  sessionToken = token;
  customerProfile = customer;
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(CUSTOMER_KEY, JSON.stringify(customer));
  }
}

export function getCustomerToken() {
  if (sessionToken) return sessionToken;
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    return localStorage.getItem(TOKEN_KEY) || "";
  }
  // Native token persistence is not yet configured; users can sign in again after restarting the app.
  return "";
}

export function getCustomerProfile(): MobileCustomerProfile | null {
  if (customerProfile) return customerProfile;
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    try {
      const saved = localStorage.getItem(CUSTOMER_KEY);
      if (saved) customerProfile = JSON.parse(saved) as MobileCustomerProfile;
    } catch {
      customerProfile = null;
    }
  }
  return customerProfile;
}

export function clearCustomerSession() {
  sessionToken = null;
  customerProfile = null;
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(CUSTOMER_KEY);
  }
}
