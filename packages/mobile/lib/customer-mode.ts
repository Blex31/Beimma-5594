import { useEffect, useState } from "react";

export type CustomerMode = "retail" | "mama_mboga";
let currentMode: CustomerMode = "retail";
let registeredAccountType: CustomerMode | null = null;
const listeners = new Set<(mode: CustomerMode) => void>();

export function setCustomerAccountType(mode: CustomerMode | null) {
  registeredAccountType = mode;
  currentMode = mode || "retail";
  listeners.forEach((listener) => listener(currentMode));
}

export function setCustomerMode(mode: CustomerMode) {
  // Signed-in customers keep the account type selected at registration.
  currentMode = registeredAccountType || mode;
  listeners.forEach((listener) => listener(currentMode));
}

export function useCustomerMode() {
  const [mode, setMode] = useState<CustomerMode>(currentMode);
  useEffect(() => {
    const listener = (next: CustomerMode) => setMode(next);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  return { mode, setMode: setCustomerMode, isAccountTypeLocked: registeredAccountType !== null };
}
