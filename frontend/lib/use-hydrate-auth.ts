"use client";

import { useEffect } from "react";
import { useAuthStore } from "./auth-store";
import { refreshAccessToken } from "./api";

// On a fresh page load the access token (memory only) is gone, so restore the
// session from the httpOnly refresh cookie. Skipped when we just logged in.
export function useHydrateAuth() {
  useEffect(() => {
    const { user, setHydrating, clearSession } = useAuthStore.getState();
    if (user) {
      setHydrating(false);
      return;
    }
    refreshAccessToken().then((token) => {
      if (!token) clearSession();
    });
  }, []);
}
