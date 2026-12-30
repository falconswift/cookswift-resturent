"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { useShop } from "@/context/ShopContext";
import type { RegisterSessionRow } from "@/lib/restaurant-register-shift";
import { apiFetch } from "@/lib/auth/api-fetch";

type RestaurantShiftContextValue = {
  session: RegisterSessionRow | null;
  sessionId: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
};

const RestaurantShiftContext = createContext<RestaurantShiftContextValue>({
  session: null,
  sessionId: null,
  loading: true,
  refresh: async () => {},
});

export function RestaurantShiftProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { shopId } = useShop();
  const supabase = useMemo(() => createClient(), []);
  const [session, setSession] = useState<RegisterSessionRow | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!shopId) {
      setSession(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch("/api/restaurant/shift", {
        cache: "no-store",
      });
      if (!res.ok) {
        setSession(null);
        if (res.status === 401) {
          console.warn("[restaurant-shift] API unauthorized — log out and log in again");
        }
        return;
      }
      const json = (await res.json()) as { session?: RegisterSessionRow | null };
      setSession(json.session ?? null);
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, [shopId, supabase]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!shopId) return;
    const channel = supabase
      .channel(`restaurant_register_sessions_${shopId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "register_sessions",
          filter: `shop_id=eq.${shopId}`,
        },
        () => {
          void refresh();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [shopId, supabase, refresh]);

  const value = useMemo(
    () => ({
      session,
      sessionId: session?.id ?? null,
      loading,
      refresh,
    }),
    [session, loading, refresh]
  );

  return (
    <RestaurantShiftContext.Provider value={value}>
      {children}
    </RestaurantShiftContext.Provider>
  );
}

export function useRestaurantShift() {
  return useContext(RestaurantShiftContext);
}