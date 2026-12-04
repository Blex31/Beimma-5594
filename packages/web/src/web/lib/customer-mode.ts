import { useEffect, useState } from "react";

export type CustomerMode = "retail" | "mama_mboga";
const STORAGE_KEY = "beimma_customer_mode";
const CUSTOMER_KEY = "beimma_customer";
let currentMode: CustomerMode = "retail";
const listeners = new Set<(mode: CustomerMode) => void>();

function getRegisteredAccountType(): CustomerMode | null {
  if (typeof window === "undefined") return null;
  try {
    const account = JSON.parse(window.localStorage.getItem(CUSTOMER_KEY) || "null");
    return account?.accountType === "organisation" || account?.accountType === "mama_mboga" ? "mama_mboga" :
      account?.accountType === "individual" || account?.accountType === "retail" ? "retail" : null;
  } catch {
    return null;
  }
}

export function getCustomerMode(): CustomerMode {
  const registeredType = getRegisteredAccountType();
  if (registeredType) {
    currentMode = registeredType;
    return currentMode;
  }
  if (typeof window === "undefined") return currentMode;
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === "mama_mboga" || saved === "retail") currentMode = saved;
  return currentMode;
}

export function setCustomerMode(mode: CustomerMode) {
  // A signed-in account cannot switch into another account type through a UI toggle.
  currentMode = getRegisteredAccountType() || mode;
  if (typeof window !== "undefined" && !getRegisteredAccountType()) {
    window.localStorage.setItem(STORAGE_KEY, currentMode);
  }
  listeners.forEach((listener) => listener(currentMode));
}

export function useCustomerMode() {
  const [mode, setMode] = useState<CustomerMode>(() => getCustomerMode());
  useEffect(() => {
    const listener = (next: CustomerMode) => setMode(next);
    const refresh = () => setMode(getCustomerMode());
    listeners.add(listener);
    window.addEventListener("beimma:auth-change", refresh);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("beimma:auth-change", refresh);
    };
  }, []);
  return { mode, setMode: setCustomerMode };
}
