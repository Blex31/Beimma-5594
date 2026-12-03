import { useEffect } from "react";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { StatusBar } from "expo-status-bar";
import {
  queryClient,
  asyncStoragePersister,
  CACHE_MAX_AGE,
  setupAppFocusListener,
} from "../lib/queryClient";
import { CompareProvider } from "../lib/compare";
import { CompareOverlay } from "../components/CompareOverlay";

export default function RootLayout() {
  useEffect(() => {
    return setupAppFocusListener();
  }, []);

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister: asyncStoragePersister,
          maxAge: CACHE_MAX_AGE,
        }}
      >
        <CompareProvider>
          <StatusBar style="light" backgroundColor="#38A3A5" />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="product/[id]" options={{ headerShown: true, title: "Product", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
            <Stack.Screen name="checkout" options={{ headerShown: true, title: "Checkout", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
            <Stack.Screen name="business-quote" options={{ headerShown: true, title: "Bulk quote request", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
            <Stack.Screen name="track/[id]" options={{ headerShown: true, title: "Track Order", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
          </Stack>
          <CompareOverlay />
        </CompareProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}
