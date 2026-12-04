import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, View } from "react-native";
import { hydrateCustomerSession } from "../lib/customer-auth";
import { hydrateApiSession } from "../lib/api";
import {
  queryClient,
  asyncStoragePersister,
  CACHE_MAX_AGE,
  setupAppFocusListener,
} from "../lib/queryClient";
import { CompareProvider } from "../lib/compare";
import { CompareOverlay } from "../components/CompareOverlay";

export default function RootLayout() {
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([hydrateCustomerSession(), hydrateApiSession()]).finally(() => {
      if (active) setSessionReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => setupAppFocusListener(), []);

  if (!sessionReady) {
    return (
      <View style={{ flex: 1, backgroundColor: "#F7FAF8", alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color="#23676A" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister: asyncStoragePersister, maxAge: CACHE_MAX_AGE }}
      >
        <CompareProvider>
          <StatusBar style="light" backgroundColor="#38A3A5" />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="auth" />
            <Stack.Screen name="meal-planner" options={{ headerShown: true, title: "Weekly meal planner", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
            <Stack.Screen name="ai-kitchen" options={{ headerShown: true, title: "Beimma AI Kitchen", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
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
