import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { clearUser, fetchMe, setUser } from "../store/authSlice";
import { clearCart } from "../store/cartSlice";
import { clearTokens, getAccessToken } from "../utils/auth";
import type { User } from "../types";

export const useAuth = () => {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const user = useAppSelector((s) => s.auth.user);
  const status = useAppSelector((s) => s.auth.status);

  const logout = useCallback(() => {
    clearTokens();
    dispatch(clearUser());
    dispatch(clearCart());
    router.push("/login");
  }, [dispatch, router]);

  return {
    user,
    /** false until the first /auth/me check has finished */
    ready: status === "ready",
    isLoggedIn: !!user,
    hasToken: typeof window !== "undefined" && !!getAccessToken(),
    isAdmin: !!user?.is_staff,
    logout,
    setUser: (u: User | null) => dispatch(setUser(u)),
    refreshUser: () => dispatch(fetchMe()).unwrap(),
  };
};
