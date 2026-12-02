import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StatusBar } from "expo-status-bar";

const queryClient = new QueryClient();

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="light" backgroundColor="#38A3A5" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="auth" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="product/[id]" options={{ headerShown: true, title: "Product", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
          <Stack.Screen name="checkout" options={{ headerShown: true, title: "Checkout", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
          <Stack.Screen name="business-quote" options={{ headerShown: true, title: "Bulk quote request", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
          <Stack.Screen name="track/[id]" options={{ headerShown: true, title: "Track Order", headerStyle: { backgroundColor: "#38A3A5" }, headerTintColor: "white" }} />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
