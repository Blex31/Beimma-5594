import { CompareProvider } from "../lib/compare";
import { CompareTrayAndModal } from "./CompareModal";

export function Provider({ children }: { children: React.ReactNode }) {
  return <CompareProvider>{children}<CompareTrayAndModal /></CompareProvider>;
}
