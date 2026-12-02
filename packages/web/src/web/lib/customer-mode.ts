import { useEffect, useState } from "react";

export type CustomerMode = "retail" | "mama_mboga";
const STORAGE_KEY = "beimma_customer_mode";
let currentMode: CustomerMode = "retail";
const listeners = new Set<(mode: CustomerMode) => void>();

export function getCustomerMode(): CustomerMode {
  if (typeof window === "undefined") return currentMode;
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === "mama_mboga" || saved === "retail") currentMode = saved;
  return currentMode;
}

export function setCustomerMode(mode: CustomerMode) {
  currentMode = mode;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, mode);
  }
  listeners.forEach((listener) => listener(mode));
}

export function useCustomerMode() {
  const [mode, setMode] = useState<CustomerMode>(() => getCustomerMode());
  useEffect(() => {
    const listener = (next: CustomerMode) => setMode(next);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  return { mode, setMode: setCustomerMode };
}
