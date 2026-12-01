import { useEffect, useState } from "react";

export type CustomerMode = "retail" | "mama_mboga";
let currentMode: CustomerMode = "retail";
const listeners = new Set<(mode: CustomerMode) => void>();

export function setCustomerMode(mode: CustomerMode) {
  currentMode = mode;
  listeners.forEach((listener) => listener(mode));
}

export function useCustomerMode() {
  const [mode, setMode] = useState<CustomerMode>(currentMode);
  useEffect(() => {
    const listener = (next: CustomerMode) => setMode(next);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  return { mode, setMode: setCustomerMode };
}
