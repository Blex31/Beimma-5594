import { useEffect, useState } from "react";
import { AppState, Platform, type AppStateStatus } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { QueryClient, focusManager, onlineManager } from "@tanstack/react-query";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";

export const CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 7; // 7 days

// Sync React Query's onlineManager with React Native NetInfo
onlineManager.setEventListener((setOnline) => {
  return NetInfo.addEventListener((state: NetInfoState) => {
    setOnline(Boolean(state.isConnected && state.isInternetReachable !== false));
  });
});

// Sync React Query's focusManager with AppState on native platforms
export function setupAppFocusListener() {
  if (Platform.OS === "web") return () => {};
  const subscription = AppState.addEventListener("change", (status: AppStateStatus) => {
    focusManager.setFocused(status === "active");
  });
  return () => subscription.remove();
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: CACHE_MAX_AGE,
      staleTime: 1000 * 60 * 5, // 5 minutes
      networkMode: "offlineFirst",
      retry: 1,
      refetchOnReconnect: true,
    },
    mutations: {
      networkMode: "online",
      retry: 0,
    },
  },
});

export const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "BEIMMA_REACT_QUERY_CACHE_V1",
  throttleTime: 1000,
});

export function useIsOffline(): boolean {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    let mounted = true;
    NetInfo.fetch().then((state: NetInfoState) => {
      if (mounted && state.isConnected === false) {
        setIsOffline(true);
      }
    });

    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      if (mounted) {
        setIsOffline(state.isConnected === false);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  return isOffline;
}
