"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import { makeStore } from "./store";
import { fetchCart } from "./cartSlice";
import { clearUser, fetchMe } from "./authSlice";
import { AUTH_LOGOUT_EVENT } from "../utils/api";
import { hydrateWishlist } from "./wishlistSlice";

const WISHLIST_KEY = "wishlist_ids";

export default function StoreProvider({ children }: { children: ReactNode }) {
  // Create the store once per app instance
  const [store] = useState(makeStore);

  // Load the signed-in user and their cart on initial mount
  useEffect(() => {
    store.dispatch(fetchMe());
    store.dispatch(fetchCart());
  }, [store]);

  // The API client emits this when a session can no longer be refreshed
  useEffect(() => {
    const onLogout = () => store.dispatch(clearUser());
    window.addEventListener(AUTH_LOGOUT_EVENT, onLogout);
    return () => window.removeEventListener(AUTH_LOGOUT_EVENT, onLogout);
  }, [store]);

  // Restore the wishlist from localStorage, then keep it saved
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(WISHLIST_KEY) ?? "[]");
      if (Array.isArray(saved)) store.dispatch(hydrateWishlist(saved));
    } catch {
      // ignore unreadable storage
    }

    return store.subscribe(() => {
      try {
        localStorage.setItem(
          WISHLIST_KEY,
          JSON.stringify(store.getState().wishlist.ids),
        );
      } catch {
        // storage unavailable (private mode, quota) – wishlist stays in memory
      }
    });
  }, [store]);

  return <Provider store={store}>{children}</Provider>;
}
